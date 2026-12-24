// Background worker that names what the scan found, after the camera is off and the scanner's model has been let go.
// An open-vocabulary image-text model (TinyCLIP ViT-39M/16, MIT licence, one 85 MB file, run with the same plain
// WebAssembly build of ONNX Runtime as the scanner) compares small crops of each thing with every word in vocab.js.
// Each word's numbers are worked out once, on the phone, and kept. Pictures never leave the phone.
import { WORDS, lookup } from './vocab.js';

const HF = 'https://huggingface.co/onnx-community/';
const repo = (name, bytes, o) => ({ id: name, url: `${HF}${name}/resolve/main/onnx/model_uint8.onnx`, vocab: `${HF}${name}/resolve/main/vocab.json`, merges: `${HF}${name}/resolve/main/merges.txt`, bytes, ...o });
// main: the normal one. small: for phones that could not hold it; much weaker, so it only ever asks.
export const MODELS = {
  main: repo('TinyCLIP-ViT-39M-16-Text-19M-YFCC15M-ONNX', 84.7e6, { askOnly: false }),
  small: repo('TinyCLIP-ViT-8M-16-Text-3M-YFCC15M-ONNX', 24.3e6, { askOnly: true }),
};
export const SIDE = 224, MEAN = [.48145466, .4578275, .40821073], STD = [.26862954, .26130258, .27577711];
export const RULES = { sure: .55, lead: 2.5, ask: .15, floorSim: .18, sureSim: .2, mine: .92, scale: 100 };
export const CORE = 700, BATCH = 48, QUESTIONS = 5;
export const prompt = name => `a photo of a ${name}.`;

/* ---------- picture -> numbers ---------- */
// Bicubic weights for shrinking or growing one line, smoothing over all the pixels that fall in one spot (as PIL does).
function weights(n, m) {
  const scale = n / m, s = Math.max(1, scale), k = x => { x = Math.abs(x); return x < 1 ? (1.5 * x - 2.5) * x * x + 1 : x < 2 ? ((-.5 * x + 2.5) * x - 4) * x + 2 : 0; };
  return Array.from({ length: m }, (_, i) => {
    const mid = (i + .5) * scale, a = Math.max(0, Math.floor(mid - 2 * s)), b = Math.min(n, Math.ceil(mid + 2 * s)), w = [];
    for (let j = a; j < b; j++) w.push(k((j + .5 - mid) / s)); const t = w.reduce((p, q) => p + q, 0); return { a, w: w.map(v => v / t) };
  });
}
// RGBA w x h -> [3, side, side]: shortest edge to `side`, middle cut out, scaled to 0..1, then CLIP's mean and spread.
export function preprocess(px, w, h, side = SIDE) {
  const k = side / Math.min(w, h), W = Math.max(side, Math.round(w * k)), H = Math.max(side, Math.round(h * k)), ox = (W - side) >> 1, oy = (H - side) >> 1;
  const wx = weights(w, W).slice(ox, ox + side), wy = weights(h, H).slice(oy, oy + side), mid = new Float32Array(side * h * 3), out = new Float32Array(3 * side * side);
  for (let y = 0; y < h; y++) for (let x = 0; x < side; x++) { const { a, w: ww } = wx[x]; for (let c = 0; c < 3; c++) { let v = 0; for (let j = 0; j < ww.length; j++) v += ww[j] * px[(y * w + a + j) * 4 + c]; mid[(y * side + x) * 3 + c] = v; } }
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) { const { a, w: ww } = wy[y]; for (let c = 0; c < 3; c++) { let v = 0; for (let j = 0; j < ww.length; j++) v += ww[j] * mid[((a + j) * side + x) * 3 + c]; out[c * side * side + y * side + x] = (Math.max(0, Math.min(255, v)) / 255 - MEAN[c]) / STD[c]; } }
  return out;
}
export function unit(v) { let s = 0; for (const x of v) s += x * x; s = Math.sqrt(s) || 1; return Float32Array.from(v, x => x / s); }
export const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
export function softmax(v, scale = 1) { let m = -Infinity; for (const x of v) if (x > m) m = x; const out = new Float32Array(v.length); let s = 0; for (let i = 0; i < v.length; i++) s += out[i] = Math.exp(scale * (v[i] - m)); for (let i = 0; i < v.length; i++) out[i] /= s; return out; }

/* ---------- words -> numbers (CLIP's byte-pair tokenizer) ---------- */
export function tokenizer(vocab, merges) {
  const bytes = []; for (let i = 33; i <= 126; i++) bytes.push(i); for (let i = 161; i <= 172; i++) bytes.push(i); for (let i = 174; i <= 255; i++) bytes.push(i);
  const chr = {}; let n = 0; for (let b = 0; b < 256; b++) chr[b] = String.fromCharCode(bytes.includes(b) ? b : 256 + n++);
  const rank = new Map(merges.split('\n').filter(l => l && !l.startsWith('#')).map((l, i) => [l.trim(), i])), enc = new TextEncoder(), cache = new Map();
  const bpe = word => {
    let parts = [...word]; parts[parts.length - 1] += '</w>';
    for (;;) {
      let best = Infinity, at = -1; for (let i = 0; i < parts.length - 1; i++) { const r = rank.get(parts[i] + ' ' + parts[i + 1]); if (r !== undefined && r < best) { best = r; at = i; } }
      if (at < 0) return parts; const a = parts[at], b = parts[at + 1], next = []; for (let i = 0; i < parts.length; i++) if (i < parts.length - 1 && parts[i] === a && parts[i + 1] === b) { next.push(a + b); i++; } else next.push(parts[i]); parts = next;
    }
  };
  const BOS = vocab['<|startoftext|>'], EOS = vocab['<|endoftext|>'];
  return {
    BOS, EOS,
    ids(text) {
      const out = [BOS]; for (const t of text.toLowerCase().replace(/\s+/g, ' ').trim().match(/'s|'t|'re|'ve|'m|'ll|'d|\p{L}+|\p{N}|[^\s\p{L}\p{N}]+/gu) || []) {
        let ids = cache.get(t); if (!ids) cache.set(t, ids = bpe([...enc.encode(t)].map(b => chr[b]).join('')).map(p => vocab[p] ?? EOS)); out.push(...ids);
      }
      out.push(EOS); return out.length > 77 ? [...out.slice(0, 76), EOS] : out;
    },
  };
}

/* ---------- the model ---------- */
// session: { run(feeds) }, Tensor: onnxruntime's. The export is one graph with both halves, so each run feeds both: a
// throwaway two-token text when looking at a picture, a throwaway blank picture when reading words.
export class Namer {
  constructor(session, Tensor, tok) { this.s = session; this.T = Tensor; this.tok = tok; this.scale = RULES.scale; this.blank = null; }
  async run(pixels, seqs) {
    const n = seqs.length, L = Math.max(...seqs.map(s => s.length)), ids = new BigInt64Array(n * L).fill(BigInt(this.tok.EOS)), mask = new BigInt64Array(n * L);
    seqs.forEach((s, i) => s.forEach((v, j) => { ids[i * L + j] = BigInt(v); mask[i * L + j] = 1n; }));
    const feeds = { input_ids: new this.T('int64', ids, [n, L]), pixel_values: new this.T('float32', pixels, [1, 3, SIDE, SIDE]), attention_mask: new this.T('int64', mask, [n, L]) };
    if (this.s.inputNames && !this.s.inputNames.includes('attention_mask')) delete feeds.attention_mask;
    return this.s.run(feeds);
  }
  async image(px, w, h) {
    const out = await this.run(preprocess(px, w, h), [[this.tok.BOS, this.tok.EOS]]), v = unit(out.image_embeds.data);
    if (out.logits_per_image) { const c = dot(v, unit(out.text_embeds.data)), s = out.logits_per_image.data[0] / c; if (Math.abs(c) > .05 && s > 1 && s < 200) this.scale = s; }
    return v;
  }
  async words(names) {
    this.blank ||= new Float32Array(3 * SIDE * SIDE); const out = await this.run(this.blank, names.map(n => this.tok.ids(prompt(n)))), d = out.text_embeds.data, D = d.length / names.length;
    return names.map((_, i) => unit(d.subarray(i * D, (i + 1) * D)));
  }
}
// Fill vecs (word name -> numbers) in the order of the list, taking kept ones from the store. Stops early if the model
// fails part way, as long as the common words are in.
export async function embed(namer, words, store, vecs, onProgress = () => {}) {
  const kept = await store.getAll().catch(() => new Map()), todo = [];
  for (const w of words) { const v = kept.get(w.name); if (v) vecs.set(w.name, v); else todo.push(w.name); }
  for (let i = 0; i < todo.length; i += BATCH) {
    const names = todo.slice(i, i + BATCH); let v; try { v = await namer.words(names); } catch (e) { if (vecs.size >= Math.min(CORE, words.length)) return false; throw e; }
    names.forEach((n, j) => vecs.set(n, v[j])); await store.put(names.map((n, j) => [n, v[j]])).catch(() => {}); onProgress(Math.min(1, (i + BATCH) / todo.length));
  }
  return true;
}

/* ---------- choosing ---------- */
// Does the word fit what was measured? 1 = yes. Measured heights are rough, so only a big mismatch counts: a 7 ft
// "nightstand" scores a few percent, and a thing as wide as a bed is not a mug.
export function sizeFit(word, t) {
  if (word.background || !t) return 1; let f = 1;
  if (word.h && t.h) {
    if (t.type === 'clutter') { if (word.h > 3 * Math.max(8, t.h)) f = .2; }
    else { const r = Math.max(0, Math.abs(Math.log(t.h / word.h)) - .25); f = Math.max(.02, Math.exp(-.5 * (r / .4) ** 2)); }
  }
  if (word.h && Math.max(t.w || 0, t.d || 0) > Math.max(40, 6 * word.h)) f *= .2;
  if (word.outdoor && !t.outdoors) f *= .4;
  return f;
}
// Crop vectors against all words: the chance of each, averaged over the crops, weighed by size. Best first.
export function score(crops, words, vecs, t, scale = RULES.scale, top = 3) {
  const list = words.filter(w => vecs.has(w.name)), p = new Float32Array(list.length), sim = new Float32Array(list.length);
  for (const c of crops) { const s = Float32Array.from(list, w => dot(c, vecs.get(w.name))), q = softmax(s, scale); for (let i = 0; i < list.length; i++) { p[i] += q[i] / crops.length; sim[i] = Math.max(sim[i], s[i]); } }
  let sum = 0; for (let i = 0; i < list.length; i++) sum += p[i] *= sizeFit(list[i], t);
  return list.map((w, i) => ({ word: w, p: p[i] / (sum || 1), sim: sim[i] })).sort((a, b) => b.p - a.p).slice(0, top);
}
// 'sure': rename. 'ask': "Is this a ...?". 'unknown': "What is this?". 'keep': leave it as the scan had it.
export function decide(best, t, askOnly = false) {
  const [a, b] = best; if (!a || a.word.background) return 'keep';
  const known = t.type !== 'other' && t.type !== 'seen' && t.type !== 'clutter', same = known && a.word.base === t.type;
  const sure = !askOnly && a.p >= RULES.sure && a.p >= RULES.lead * (b?.p || 0) && a.sim >= RULES.sureSim && sizeFit(a.word, t) > .2;
  if (sure) return 'sure';
  if (t.type === 'clutter' || same) return 'keep';
  if (a.p >= RULES.ask && a.sim >= RULES.floorSim) return 'ask';
  return known ? 'keep' : 'unknown';
}
// Something the person has named before looks almost the same from here.
export function remembered(crops, learned, t) {
  let best = null, s = RULES.mine;
  for (const m of learned || []) { const v = unpack(m.v); for (const c of crops) { const d = dot(c, v); if (d > s && sizeFit(lookup(m.name) || {}, t) > .1) { s = d; best = m.name; } } }
  return best;
}
// A unit vector as small text, to keep in the browser's storage: one byte a number, scaled by the largest.
export const pack = v => { const m = Math.max(...Array.from(v, Math.abs)) || 1; return btoa(String.fromCharCode(...Array.from(v, x => Math.round(x / m * 127) & 255))); };
export const unpack = s => unit(Array.from(atob(s), c => c.charCodeAt(0) << 24 >> 24));
export function resultFor(t, crops, words, vecs, learned, scale, askOnly, top) {
  const best = score(crops, words, vecs, t, scale, top), mine = remembered(crops, learned, t), mean = unit(crops[0].map((_, i) => crops.reduce((s, c) => s + c[i], 0)));
  const info = w => ({ name: w.name, base: w.base, store: w.store, fixed: w.fixed, holiday: w.holiday, h: w.h });
  const level = mine ? 'sure' : decide(best, t, askOnly), pick = mine ? lookup(mine) || { name: mine, base: '', store: '', h: 0 } : best[0]?.word;
  return { ref: t.ref, level, mine: !!mine, ...(pick ? info(pick) : {}), choices: best.filter(c => !c.word.background).map(c => ({ ...info(c.word), p: Math.round(c.p * 1000) / 1000 })), vec: pack(mean) };
}
// targets: [{ ref, type, w, d, h, crops: [{ px, w, h }] }]. Pictures are turned into numbers first and let go.
export async function nameAll(namer, targets, { words = WORDS, store, learned = [], extra = [], askOnly = false, top = 3, post = () => {} }) {
  const seen = [];
  for (const [i, t] of targets.entries()) {
    const v = []; for (const c of t.crops) v.push(await namer.image(c.px, c.w, c.h)); t.crops = null; if (v.length) seen.push({ t, v }); post({ type: 'progress', stage: 'looking', p: (i + 1) / targets.length });
  }
  if (!seen.length) return [];
  const own = extra.filter(n => !lookup(n)).map(name => ({ name, base: '', store: '', h: 0 })), all = [...own, ...words], vecs = new Map();
  await embed(namer, all, store, vecs, p => post({ type: 'progress', stage: 'words', p }));
  return seen.map(({ t, v }) => resultFor(t, v, all, vecs, learned, namer.scale, askOnly, top));
}

/* ---------- the worker itself ---------- */
export async function download(url, total, onProgress = () => {}) {
  let box = null; try { box = await caches.open('roomshift-models'); } catch { /* no cache storage: download every time */ }
  const hit = box && await box.match(url); if (hit) return new Uint8Array(await hit.arrayBuffer());
  const r = await fetch(url, { mode: 'cors' }); if (!r.ok) throw new Error('download failed (' + r.status + ')');
  let all = new Uint8Array(+r.headers.get('content-length') || Math.ceil(total * 1.05) || 1 << 20), at = 0; const rd = r.body.getReader();
  for (;;) {
    const { done, value } = await rd.read(); if (done) break;
    if (at + value.length > all.length) { const more = new Uint8Array(Math.max(at + value.length, Math.ceil(all.length * 1.2))); more.set(all.subarray(0, at)); all = more; }
    all.set(value, at); at += value.length; if (total) onProgress(Math.min(1, at / total));
  }
  const bytes = all.subarray(0, at); try { await box?.put(url, new Response(bytes)); } catch { /* storage full: fine */ }
  return bytes;
}
// Words' numbers, kept per model. Without IndexedDB they are only kept while the worker lives.
export function wordStore(model) {
  const ask = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const open = () => { const r = indexedDB.open('roomshift-names', 1); r.onupgradeneeded = () => r.result.createObjectStore('vec'); return ask(r); };
  const range = () => IDBKeyRange.bound(model + '|', model + '|\uffff');
  return {
    async getAll() { const s = (await open()).transaction('vec').objectStore('vec'), [k, v] = await Promise.all([ask(s.getAllKeys(range())), ask(s.getAll(range()))]); return new Map(k.map((key, i) => [key.slice(model.length + 1), v[i]])); },
    async put(rows) { const tx = (await open()).transaction('vec', 'readwrite'); for (const [n, v] of rows) tx.objectStore('vec').put(v, model + '|' + n); await new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(tx.error); }); },
  };
}
export async function load(tier, threads, post = () => {}) {
  const M = MODELS[tier] || MODELS.main, ort = await import('../vendor/ort/ort.wasm.min.mjs');
  ort.env.wasm.wasmPaths = new URL('../vendor/ort/', import.meta.url).href; ort.env.wasm.numThreads = Math.max(1, threads | 0); ort.env.wasm.proxy = false; ort.env.logLevel = 'error';
  const text = async url => new TextDecoder().decode(await download(url, 0)), [vocab, merges] = [await text(M.vocab), await text(M.merges)];
  let model = await download(M.url, M.bytes, p => post({ type: 'progress', stage: 'download', p }));
  const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'], graphOptimizationLevel: 'all', enableCpuMemArena: false, enableMemPattern: false }); model = null;
  return { namer: new Namer(session, ort.Tensor, tokenizer(JSON.parse(vocab), merges)), M };
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  // ask for less shared memory than the runtime's 4 GB, as seg.js does
  const Mem = WebAssembly.Memory;
  WebAssembly.Memory = function (o) { if (o && o.shared && o.maximum > 16384) { for (const max of [16384, 8192]) { try { return new Mem({ ...o, maximum: max }); } catch { /* try smaller */ } } } return new Mem(o); };
  WebAssembly.Memory.prototype = Mem.prototype;
  const post = m => self.postMessage(m);
  let kept = null; // the lab page asks more than once; the app's worker is closed after one job
  self.onmessage = async ({ data: d }) => {
    if (d.type !== 'start') return;
    try {
      const t0 = performance.now();
      // if the normal model will not start here (not a download problem), try the small one
      if (kept?.tier !== d.tier) kept = { tier: d.tier, ...await load(d.tier, d.threads, post).catch(e => { if (d.tier === 'small' || /download|fetch|network|load failed/i.test(String(e?.message))) throw e; return load('small', d.threads, post); }) }; const { namer, M } = kept, loaded = performance.now() - t0;
      const results = await nameAll(namer, d.targets, { store: wordStore(M.id), learned: d.learned, extra: d.extra, askOnly: M.askOnly, top: d.top, post });
      post({ type: 'result', results, loadMs: Math.round(loaded), ms: Math.round(performance.now() - t0) });
    } catch (e) { post({ type: 'fail', text: String(e?.message || e) }); }
  };
}
