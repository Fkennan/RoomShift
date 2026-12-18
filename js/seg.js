// Background worker: one small model labels every spot of a video frame (wall, floor, bed, clothes...). That is all the
// scanner needs: where the floor ends, the phone's tilt says exactly how far away that spot is, so distances, sizes and
// clutter come from geometry, not from more models. Frames never leave the phone.
//   SegFormer B0 trained on ADE20K (150 kinds of things), 4.4 MB, run with the plain WebAssembly build of ONNX Runtime.
// The build that ships with transformers.js (JSEP) is known to run away with memory on iOS 26.2 and later, so it is not used.

// The runtime asks for a 4 GB block of shared memory up front. iPhones may refuse that or count it against the tab, so
// ask for less: the model needs well under 300 MB.
const Mem = WebAssembly.Memory;
WebAssembly.Memory = function (o) {
  if (o && o.shared && o.maximum > 16384) { for (const max of [16384, 8192, 4096]) { try { return new Mem({ ...o, maximum: max }); } catch (e) { /* try smaller */ } } }
  return new Mem(o);
};
WebAssembly.Memory.prototype = Mem.prototype;
const lib = import('../vendor/ort/ort.wasm.min.mjs'); // messages are handled from the start; the runtime is awaited when needed
let ort;

const SRC = 'https://huggingface.co/Xenova/segformer-b0-finetuned-ade-512-512/resolve/main/onnx/model_quantized.onnx', BYTES = 4418863;
const MEAN = [.485, .456, .406], STD = [.229, .224, .225], FLOOR = [3, 28], CEIL = 5;
let run = null, buf = null;

async function download() {
  let box = null; try { box = await caches.open('roomshift-models'); } catch { /* no cache storage: download every time */ }
  const hit = box && await box.match(SRC); if (hit) return new Uint8Array(await hit.arrayBuffer());
  const r = await fetch(SRC, { mode: 'cors' }); if (!r.ok) throw new Error('model download failed (' + r.status + ')');
  const all = new Uint8Array(+r.headers.get('content-length') || BYTES), rd = r.body.getReader(); let at = 0, parts = null;
  for (;;) {
    const { done, value } = await rd.read(); if (done) break;
    if (!parts && at + value.length <= all.length) all.set(value, at); else { parts ||= [all.subarray(0, at)]; parts.push(value); }
    at += value.length; postMessage({ type: 'progress', p: Math.min(1, at / BYTES) });
  }
  const bytes = parts ? new Uint8Array(await new Blob(parts).arrayBuffer()) : all.subarray(0, at);
  try { await box?.put(SRC, new Response(bytes.slice())); } catch { /* storage full: fine */ }
  return bytes;
}

async function load(threads) {
  ort = await lib;
  ort.env.wasm.wasmPaths = new URL('../vendor/ort/', import.meta.url).href;
  ort.env.wasm.numThreads = Math.max(1, threads | 0); ort.env.wasm.proxy = false; ort.env.logLevel = 'error';
  const model = await download();
  run = await ort.InferenceSession.create(model, { executionProviders: ['wasm'], graphOptimizationLevel: 'all', enableCpuMemArena: false, enableMemPattern: false });
}

// px: RGBA pixels w x h. Returns, for each spot of a grid a quarter of the picture's size, the most likely of the 150 kinds,
// and how strongly floor and ceiling beat everything else there (to place their edges between spots).
async function label(px, w, h) {
  const n = w * h; if (!buf || buf.length !== n * 3) buf = new Float32Array(n * 3);
  for (let c = 0; c < 3; c++) { const m = MEAN[c] * 255, s = 1 / (STD[c] * 255), o = c * n; for (let i = 0, j = c; i < n; i++, j += 4) buf[o + i] = (px[j] - m) * s; }
  const out = await run.run({ pixel_values: new ort.Tensor('float32', buf, [1, 3, h, w]) }), lg = out.logits, [, C, gh, gw] = lg.dims, L = lg.data, m = gw * gh;
  const cls = new Uint8Array(m), fm = new Float32Array(m), cm = new Float32Array(m);
  for (let i = 0; i < m; i++) {
    let a = -1e9, k = 0, b = -1e9; for (let c = 0; c < C; c++) { const v = L[c * m + i]; if (v > a) { b = a; a = v; k = c; } else if (v > b) b = v; }
    cls[i] = k; const f = Math.max(L[FLOOR[0] * m + i], L[FLOOR[1] * m + i]), ce = L[CEIL * m + i];
    fm[i] = k === FLOOR[0] || k === FLOOR[1] ? f - b : f - a; cm[i] = k === CEIL ? a - b : ce - a; // > 0 where floor (ceiling) wins
  }
  lg.dispose?.();
  return { gw, gh, cls, fm, cm };
}

onmessage = async ({ data: d }) => {
  try {
    const t = performance.now();
    if (d.type === 'load') { await load(d.threads); const S = d.size || [192, 256]; await label(new Uint8ClampedArray(S[0] * S[1] * 4), S[0], S[1]); postMessage({ type: 'ready', ms: performance.now() - t }); }
    if (d.type === 'measure') { const g = await label(new Uint8ClampedArray(d.px), d.w, d.h); postMessage({ type: 'measured', id: d.id, grid: g, ms: performance.now() - t }, [g.cls.buffer, g.fm.buffer, g.cm.buffer]); }
  } catch (e) { postMessage({ type: 'error', id: d.id, text: String(e?.message || e) }); }
};
