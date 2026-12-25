// How names reach the things in a room (main thread). Keeps small pictures while scanning, cuts out at most three of
// each found thing once the camera is off, has recognise.js name them, puts the names on the room, asks when unsure and
// remembers the answers. The pictures live only in memory and are dropped as soon as they have been used.
import { keepBest, chosen, whereIn } from './crops.js';
import { make, CATALOG } from './catalog.js';
import { keepIn } from './engine.js';
import { esc } from './plan.js';
import { lookup } from './vocab.js';

export const MAX_SHOTS = 120, MAX_BYTES = 12e6, CROP = 224;
// What the segmenter's own clutter kinds count as, for when there is no naming model.
export const SEG_STORE = { clothes: 'clothing', bag: 'bags', toys: 'toys', blanket: 'bedding', towel: 'bedding', books: 'books', bottle: 'dishes', cushion: 'bedding', basket: 'other', food: 'dishes', box: 'boxes', other: 'other' };

// One small JPEG per measured view. When full, every second one is let go, so the whole scan stays covered.
export class Shots {
  constructor(max = MAX_SHOTS, bytes = MAX_BYTES) { this.max = max; this.cap = bytes; this.map = new Map(); this.size = 0; this.wait = []; this.step = 1; this.n = 0; }
  add(id, canvas) { if (this.n++ % this.step) return; this.wait.push(new Promise(ok => canvas.toBlob(b => { if (b && this.map) this.put(id, b); ok(); }, 'image/jpeg', .8))); }
  put(id, blob) {
    this.map.set(id, blob); this.size += blob.size;
    while (this.map.size > this.max || this.size > this.cap) { let i = 0; for (const [k, b] of this.map) if (i++ % 2) { this.map.delete(k); this.size -= b.size; } this.step *= 2; if (this.map.size < 2) break; }
  }
  drop() { this.map = null; this.wait = []; this.size = 0; }
}
// Sharpness: how much neighbouring spots differ (variance of the Laplacian of the grey picture).
export function sharpness(px, w, h) {
  const g = new Float32Array(w * h); for (let i = 0; i < g.length; i++) g[i] = .3 * px[i * 4] + .59 * px[i * 4 + 1] + .11 * px[i * 4 + 2];
  let s = 0, s2 = 0, n = 0; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, v = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]; s += v; s2 += v * v; n++; }
  return n ? s2 / n - (s / n) ** 2 : 0;
}
// The square of a W x H picture around a box given in fractions, with a little room round it.
export function square([x0, y0, x1, y1], W, H) {
  const side = Math.max((x1 - x0) * W, (y1 - y0) * H, 32) * 1.12, at = (mid, len) => side >= len ? (len - side) / 2 : Math.max(0, Math.min(len - side, mid - side / 2));
  return { sx: at((x0 + x1) / 2 * W, W), sy: at((y0 + y1) / 2 * H, H), side };
}
// decode(blob) -> picture with width and height; draw(picture, square) -> 224 x 224 RGBA. One picture is open at a time.
export async function cutCrops(targets, shots, decode = createImageBitmap, draw = canvasCrop) {
  await Promise.all(shots.wait); const by = new Map(), slots = targets.map(() => ({}));
  targets.forEach((t, i) => { for (const v of t.views) if (shots.map.has(v.id)) by.set(v.id, [...by.get(v.id) || [], [i, v]]); });
  for (const [id, uses] of by) {
    if (!shots.map) return []; // stopped
    let pic; try { pic = await decode(shots.map.get(id)); } catch { continue; }
    for (const [i, v] of uses) { const px = draw(pic, square(v.box, pic.width, pic.height)); keepBest(slots[i], { px, dist: v.dist, whole: v.whole, sharp: sharpness(px, CROP, CROP), area: (v.box[2] - v.box[0]) * (v.box[3] - v.box[1]) }); }
    pic.close?.(); shots.map?.delete(id);
  }
  return targets.map(({ views, ...t }, i) => ({ ...t, crops: chosen(slots[i]).map(c => ({ px: c.px, w: CROP, h: CROP })) })).filter(t => t.crops.length);
}
let canvas;
function canvasCrop(pic, { sx, sy, side }) {
  canvas ||= Object.assign(document.createElement('canvas'), { width: CROP, height: CROP });
  const g = canvas.getContext('2d', { willReadFrequently: true }), k = CROP / side; g.fillStyle = '#777'; g.fillRect(0, 0, CROP, CROP); g.drawImage(pic, -sx * k, -sy * k, pic.width * k, pic.height * k);
  return g.getImageData(0, 0, CROP, CROP).data;
}

/* ---------- names on the room ---------- */
const itemOf = (r, ref) => ref.t === 'item' ? r.items.find(i => i.id === ref.id) : null;
const pileOf = (r, ref) => ref.t === 'clutter' ? (r.clutter || []).find(q => q.x0 === ref.x0 && q.y0 === ref.y0) : null;
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
export const article = s => /^[aeiou]/i.test(s) ? 'an' : 'a';
// Give one thing its name. c: { name, base, store, fixed, h }. The measured size stays; the catalog type only changes
// when the name is a different kind of furniture from what the scan had.
export function setName(r, q, c) {
  const label = cap(c.name).slice(0, 28), base = CATALOG[c.base] ? c.base : '';
  if (q.ref.t === 'clutter') { const p = pileOf(r, q.ref); if (!p) return false; p.name = c.name; p.thing = label; p.store = c.store || ''; return true; }
  let it = itemOf(r, q.ref);
  if (q.ref.t === 'seen') {
    if (it = r.items.find(i => i.seen === `${q.ref.x},${q.ref.y}`)) r.items.splice(r.items.indexOf(it), 1);
    it = make(base || 'other', { x: q.ref.x, y: q.ref.y, w: q.w, d: q.d, h: q.h, r: 0 }); it.seen = `${q.ref.x},${q.ref.y}`; r.items.push(it); keepIn(r, it);
  }
  if (!it) return false;
  if (base ? base !== it.type : it.type !== 'other') { const own = !!it.locked !== !!CATALOG[it.type]?.fixed; it.type = base || 'other'; delete it.kind; if (!own) it.locked = !!CATALOG[it.type].fixed; }
  if (c.fixed) it.locked = true;
  const n = r.items.filter(i => i !== it && i.thing === label).length;
  it.thing = label; it.name = n ? `${label} ${n + 1}` : label; it.store = c.store || ''; return true;
}
// The name the scan gave: used to leave alone anything the person has renamed in the meantime.
export const namesOf = (r, targets) => new Map(targets.filter(t => t.ref.t === 'item').map(t => [t.ref.id, itemOf(r, t.ref)?.name]));
export function applyResults(r, targets, results, was = new Map()) {
  const ask = [];
  const done = new Set(r.answered || []);
  results.forEach(res => {
    const t = targets.find(t => t.ref === res.ref || JSON.stringify(t.ref) === JSON.stringify(res.ref)); if (!t || done.has(JSON.stringify(t.ref))) return;
    if (t.ref.t === 'item') { const it = itemOf(r, t.ref); if (!it || it.user || (was.has(it.id) && was.get(it.id) !== it.name)) return; }
    const q = { ref: t.ref, w: t.w, d: t.d, h: t.h, where: t.where, vec: res.vec };
    if (res.level === 'sure') setName(r, q, res);
    else if ((res.level === 'ask' && res.choices.length) || res.level === 'unknown') ask.push({ ...q, level: res.level, choices: res.choices.map(({ p, ...c }) => c), p: res.choices[0]?.p || 0, key: ask.length });
  });
  // the likeliest few only: nobody wants a long quiz
  r.asks = ask.sort((a, b) => (b.level === 'ask') - (a.level === 'ask') || b.p - a.p).slice(0, 5).map((q, key) => ({ ...q, key }));
  r.stuff = stuffOf(r);
}
// Names can arrive twice (common words first, then all of them). Between the two, what the first round changed is put
// back, except where the person has since had a say.
export function rounds(r, targets) {
  const fields = ['name', 'type', 'kind', 'locked', 'thing', 'store'], copy = o => Object.fromEntries(fields.map(f => [f, o[f]]));
  const find = ref => itemOf(r, ref) || pileOf(r, ref) || (ref.t === 'seen' ? r.items.find(i => i.seen === `${ref.x},${ref.y}`) : null);
  const before = new Map(), left = new Map(), kept = new Set(); for (const t of targets) { const o = find(t.ref); if (o && t.ref.t !== 'seen') before.set(t.ref, copy(o)); }
  return (results, was) => {
    for (const t of targets) {
      const o = find(t.ref), mine = left.get(t.ref); if (!o || mine === undefined) continue;
      if (o.user || fields.some(f => o[f] !== mine[f])) { kept.add(t.ref); continue; } // changed or answered since
      if (t.ref.t === 'seen') r.items.splice(r.items.indexOf(o), 1);
      else { for (const [f, v] of Object.entries(before.get(t.ref))) if (v === undefined) delete o[f]; else o[f] = v; }
    }
    // things the person changed themselves are left alone from here on
    const touched = targets.filter(t => kept.has(t.ref) || left.has(t.ref) && (o => o && (o.user || o.name !== (before.get(t.ref)?.name)))(find(t.ref))).map(t => JSON.stringify(t.ref));
    applyResults(r, targets, results.filter(x => !touched.includes(JSON.stringify(x.ref))), was);
    for (const t of targets) { const o = find(t.ref); left.set(t.ref, o ? copy(o) : undefined); }
  };
}
// Counts by kind of storage, for the ideas: piles on the floor and named things that need a home. count is the number of
// piles or things seen, not the number of objects in a pile.
export function stuffOf(r) {
  const out = new Map(), add = (kind, where) => { const k = kind + '|' + where, s = out.get(k) || out.set(k, { kind, count: 0, where }).get(k); s.count++; };
  for (const q of r.clutter || []) add(q.store || SEG_STORE[q.kind] || 'other', whereIn(r, q));
  for (const i of r.items) if (i.store && !['', 'decor', 'garage', 'outdoor', 'fixture', 'appliances', 'electronics'].includes(i.store) && !['shelf', 'dresser', 'wardrobe'].includes(i.type)) add(i.store, whereIn(r, { x0: i.x - i.w / 2, x1: i.x + i.w / 2, y0: i.y - i.d / 2, y1: i.y + i.d / 2 }));
  return [...out.values()].sort((a, b) => b.count - a.count);
}
// The person's answer. name may be one of the choices, any text of their own, or '' for "skip".
export function answer(db, r, key, name) {
  const q = (r.asks || []).find(q => q.key === key); if (!q) return false; r.asks = r.asks.filter(x => x !== q); r.answered = [...(r.answered || []), JSON.stringify(q.ref)]; name = String(name || '').trim().slice(0, 28); if (!name) return false;
  const w = lookup(name), c = q.choices.find(c => c.name.toLowerCase() === name.toLowerCase()) || w || { name, base: '', store: '' };
  if (!setName(r, q, c)) return false; const it = itemOf(r, q.ref); if (it) it.user = true;
  const pile = pileOf(r, q.ref); if (pile) pile.user = true;
  r.stuff = stuffOf(r); if (q.vec) db.learned = [...(db.learned || []).filter(m => m.v !== q.vec), { name: c.name, v: q.vec }].slice(-200);
  return true;
}
// Existing classes only: the look is for the user to approve.
export function askBlock(r, pictures) {
  const q = (r.asks || []).find(q => q.ref.t !== 'item' || r.items.some(i => i.id === q.ref.id)); if (!q) return '';
  const top = q.choices[0], pic = pictures?.get(JSON.stringify(q.ref)), title = q.level === 'ask' && top ? `Is this ${article(top.name)} ${esc(top.name)}?` : 'What is this?';
  return `<div class="note" role="status">${pic ? `<img alt="" width="96" height="96" src="${pic}">` : ''}<h3>${title}</h3><p class="sm">About ${Math.round(q.w)} × ${Math.round(q.d)} in, ${Math.round(q.h)} in high, ${esc(q.where)}.</p>
    <div class="chips">${q.choices.map((c, i) => `<button class="chip" data-say="${q.key}" data-name="${esc(c.name)}">${i || q.level !== 'ask' ? esc(cap(c.name)) : 'Yes'}</button>`).join('')}<button class="chip" data-other="${q.key}">Something else</button><button class="chip" data-say="${q.key}" data-name="">Skip</button></div></div>`;
}

/* ---------- running the worker ---------- */
const MARK = 'roomshift.naming';
// If the page died while naming, use the smaller model next time, and after that none.
export function tierFor(db, storage) {
  try { const t = storage.getItem(MARK); if (t) { db.nameTier = t === 'main' ? 'small' : 'off'; storage.removeItem(MARK); } } catch { /* private mode */ }
  return db.nameTier || 'main';
}
let job = null;
export function stopNaming() { job?.stop(); }
// hooks: { db, save, render, toast, log, pictures (Map), worker() }. Never throws: on any failure the room stays as it was.
export async function nameRoom(r, targets, shots, hooks) {
  stopNaming(); const { db, save, render, toast, log, pictures } = hooks; r.stuff = stuffOf(r); save();
  const tier = tierFor(db, localStorage), me = job = { stopped: false, stop() { this.stopped = true; this.end?.(); shots?.drop(); if (job === this) job = null; } };
  try {
    if (tier === 'off' || !targets?.length || !shots?.map) return;
    if (hooks.allow && !(await new Promise(ok => { me.end = () => ok(false); hooks.allow(tier).then(ok, () => ok(false)); }))) return;
    me.end = null; if (me.stopped) return;
    const was = namesOf(r, targets), crops = await cutCrops(targets, shots); shots.drop(); if (me.stopped || !crops.length) return;
    pictures?.clear(); for (const t of crops) pictures?.set(JSON.stringify(t.ref), thumb(t.crops[t.crops.length - 1]));
    const out = t => ({ ...t, outdoors: /patio|yard|garden|deck|porch|balcony|garage|shed/.test(r.kind || '') });
    const mark = on => { try { on ? localStorage.setItem(MARK, tier) : localStorage.removeItem(MARK); } catch { /* private mode */ } };
    // leaving or hiding the app is not a crash
    const seen = () => mark(typeof document === 'undefined' || !document.hidden), gone = () => mark(false);
    mark(true); globalThis.addEventListener?.('pagehide', gone); globalThis.document?.addEventListener('visibilitychange', seen);
    let told = false, shown = 0; const apply = rounds(r, targets);
    const use = d => { if (me.stopped || !db.rooms.includes(r)) return; apply(d.results, was); shown++; save(); render(); };
    const d = await new Promise(done => {
      const w = hooks.worker(); let dog; const end = v => { clearTimeout(dog); w.terminate(); done(v); }, pet = () => { clearTimeout(dog); dog = setTimeout(() => end({ type: 'fail', text: 'no answer' }), 180000); };
      me.end = () => end({ type: 'stopped' });
      w.onerror = e => end({ type: 'fail', text: e.message || 'worker failed' });
      w.onmessage = ({ data }) => { if (data.type === 'result' && !data.final) { pet(); return use(data); } if (data.type !== 'progress') return end(data); pet(); if (data.stage === 'download' && data.p < 1 && !told) { told = true; toast('Getting the naming model, one time only. About 85 MB.'); } };
      pet(); const list = crops.map(out);
      w.postMessage({ type: 'start', tier, threads: 1, targets: list, learned: db.learned || [], extra: (db.learned || []).map(m => m.name) }, list.flatMap(t => t.crops.map(c => c.px.buffer)));
    });
    mark(false); globalThis.removeEventListener?.('pagehide', gone); globalThis.document?.removeEventListener('visibilitychange', seen);
    if (d.type === 'fail') { log('naming: ' + d.text); return; }
    if (d.type !== 'result' || me.stopped || !db.rooms.includes(r)) return;
    use(d); log(`named ${d.results.filter(x => x.level === 'sure').length} of ${d.results.length} things, ${r.asks.length} to ask about, ${Math.round(d.firstMs / 1000)} s${shown > 1 ? `, all words after ${Math.round(d.ms / 1000)} s` : ''}`);
  } catch (e) { log('naming: ' + (e?.message || e)); } finally { shots?.drop(); if (job === me) job = null; }
}
function thumb(c) { const k = Object.assign(document.createElement('canvas'), { width: c.w, height: c.h }); k.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(c.px), c.w, c.h), 0, 0); return k.toDataURL('image/jpeg', .7); }
