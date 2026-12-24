// The hardest real situations: patios, decks, yards, balconies, bad light, poor cameras, floors covered in clothes,
// people and pets walking through, mirrors. Built on bench2.mjs; effects change both the grey video used for movement
// tracking and the labels. The label mix-ups are guesses at what a small ADE20K model does, not measurements of it.
// Usage: node tests/hard.mjs <out.jsonl> <seeds: 1,2,3> [scenario numbers: 0,1]   then: node tests/hard.mjs report <file...>
import fs from 'node:fs';
import { person, segOf, random, _int, setTilt } from './bench2.mjs';
import { genRoom } from './gen.mjs';
import { score, SCORE } from './score.mjs';
const A = await import('../js/scan.js'), C = await import('../js/path.js'), E = await import('../js/engine.js'), Rm = await import('../js/rooms.js'), Ca = await import('../js/catalog.js');
const P0 = await import('../js/place.js').catch(() => null);
const pick = (a, r) => a[Math.floor(r() * a.length)];
const h3 = (x, y, z) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };

// ---------- outdoor world ----------
// sides: 0 top (y = 0), 1 right, 2 bottom, 3 left. kinds: house, fence, rail, hedge, open (other ground beyond), drop.
const TALL = { house: 130, fence: 72, rail: 42, hedge: 50 };
function outCast(R, S, o, dx, dy, dz) {
  let t = 1e9, l = 0, id = 0;
  for (let n = 0; n < S.length; n++) { const b = S[n]; let a = 0, e = 1e9; for (let k = 0; k < 3; k++) { const d = k === 0 ? dx : k === 1 ? dy : dz, i = 1 / (d || 1e-9); let p = (b[k] - o[k]) * i, q = (b[k + 3] - o[k]) * i; if (p > q) { const z = p; p = q; q = z; } if (p > a) a = p; if (q < e) e = q; } if (a < e && a > 1 && a < t) { t = a; l = 0; id = 10 + b[7]; } }
  const w = [dy < 0 ? -o[1] / dy : 1e9, dx > 0 ? (R.W - o[0]) / dx : 1e9, dy > 0 ? (R.L - o[1]) / dy : 1e9, dx < 0 ? -o[0] / dx : 1e9];
  for (let k = 0; k < 4; k++) { // the first edge structure the ray meets
    const u = w[k], kind = R.sides[k]; if (!(u < t) || !TALL[kind]) continue; const z = o[2] + u * dz, a = k % 2 ? o[1] + u * dy : o[0] + u * dx, len = k % 2 ? R.L : R.W; if (z < 0 || z > TALL[kind] || a < -1 || a > len + 1) continue;
    if (kind === 'rail' && !(z > TALL.rail - 5 || z < 4 || ((a % 6) + 6) % 6 < 1.6)) continue; // see between the balusters
    t = u; id = 3 + k; l = { house: 1, fence: 10, rail: 11, hedge: 12 }[kind];
    if (kind === 'house') { for (const D of R.doors) if (D.wall === k && Math.abs(a - D.pos) < D.width / 2 && z < 80) { l = 5; id = 50; } for (const D of R.windows) if (D.wall === k && Math.abs(a - D.pos) < D.width / 2 && z > 36 && z < 78) { l = 4; id = 51; } }
  }
  if (dz < 0) {
    const g = -o[2] / dz; if (g < t) { const x = o[0] + g * dx, y = o[1] + g * dy; if (x >= 0 && y >= 0 && x <= R.W && y <= R.L) { t = g; l = 2; id = 1; } else { const side = y < 0 ? 0 : x > R.W ? 1 : y > R.L ? 2 : 3; const low = R.sides[side] === 'drop' || R.sides[side] === 'rail' ? 110 : 0, g2 = -(o[2] + low) / dz; if (g2 < t) { t = g2; l = 7; id = 60; } } }
  }
  if (t > 700) { const h = Math.hypot(dx, dy) || 1e-9, u = 700 / h, z = o[2] + u * dz, az = Math.atan2(dx, dy), crown = 90 + 90 * h3(Math.floor(az * 9), 1, R.seed); t = u; if (z < crown) { l = 9; id = 61; } else { l = 8; id = 62; } }
  return [l, t, id];
}
function outShade(R, id, x, y, z) {
  if (id === 1) return R.grass ? 90 + h3(x / 2, y / 2, 4) * 60 + h3(x / 9, y / 9, 8) * 30 : 150 + ((h3(Math.floor(x / 6), Math.floor(y / 40), 9) - .5) * 40) + (((x % 6) + 6) % 6 < 1 ? -45 : 0) + h3(x / 2, y / 2, 3) * 18;
  if (id === 60) return 80 + h3(x / 3, y / 3, 5) * 70 + h3(x / 14, y / 14, 6) * 30;
  if (id === 61) return 60 + h3(x / 12, y / 12, z / 12) * 80;
  if (id === 62) return 215 + h3(x / 260, y / 260, z / 120) * 25;
  if (id >= 3 && id <= 6) { const u = id % 2 ? x : y, kind = R.sides[id - 3]; if (kind === 'house') return undefined; if (kind === 'hedge') return 55 + h3(u / 3, z / 3, id) * 90; if (kind === 'rail') return 60 + (z > 37 ? 30 : 0); return 130 + (((u % 6) + 6) % 6 < 1 ? -50 : 0) + (h3(Math.floor(u / 6), id, 2) - .5) * 40 + h3(u / 2, z / 4, 8) * 20; }
  return undefined;
}
function outAde(R) {
  return (l, id, z, rnd) => {
    if (id >= 10 && id < 50) { const it = R.items[id - 10]; return it?.ade ? it.adeNow : undefined; }
    const u = rnd();
    if (l === 2) return u < .03 ? pick([11, 13, 3, 52], rnd) : R.pave;
    if (l === 7) return R.sides.includes('drop') || R.sides.includes('rail') ? (u < .5 ? 13 : u < .8 ? 4 : 9) : u < .88 ? R.beyond : pick([13, 29, 17], rnd);
    if (l === 8) return 2; if (l === 9) return u < .9 ? 4 : 17;
    if (l === 10) return u < .75 ? 32 : u < .87 ? 38 : 0; if (l === 11) return u < .7 ? 38 : u < .9 ? 32 : 95; if (l === 12) return R.hedgeAde === 4 ? (u < .85 ? 4 : 17) : (u < .85 ? 17 : 4);
    if (l === 1) return u < .7 ? 0 : u < .9 ? 1 : 25;
    return undefined;
  };
}
const item = (type, x, y, r, o) => Ca.make(type, { x, y, r, ...o });
function outdoor(seed, { W, L, sides, grass, pave, things = 4, hedge = 17, toys = 2 }) {
  const rnd = random(seed * 977 + W), house = sides.map((k, i) => k === 'house' ? i : -1).filter(i => i >= 0);
  const doors = house.length ? [{ wall: house[0], pos: (house[0] % 2 ? L : W) * (.3 + rnd() * .4), width: 34 }] : [], windows = house.length ? [{ wall: house.at(-1), pos: (house.at(-1) % 2 ? L : W) * (house.length > 1 ? .5 : doors[0].pos > (house[0] % 2 ? L : W) / 2 ? .16 : .84), width: 40 }] : [];
  const KINDS = [['other', { w: 50, d: 24, h: 45, ade: [71, 118, 10], name: 'grill' }], ['dining', { w: 48, d: 36, h: 29, ade: [15, 15, 33], name: 'patio table' }], ['chair', { w: 24, d: 26, h: 34, ade: [19, 30, 31] }], ['other', { w: 28, d: 76, h: 16, ade: [69, 23, 7], name: 'lounger' }], ['plant', { w: 18, d: 18, h: 30, ade: [17, 125, 17], name: 'planter' }], ['couch', { w: 72, d: 32, h: 30, ade: [23, 30, 69], name: 'outdoor sofa' }], ['other', { w: 36, d: 36, h: 18, ade: [49, 132, 41], name: 'fire pit' }]];
  const items = [], used = [], s = { x: W * .5, y: L * .55 };
  for (let t = 0; t < 200 && items.length < things; t++) {
    const [type, o] = KINDS[(items.length + Math.floor(rnd() * (t > 60 ? 7 : 1.5))) % KINDS.length]; if (o.w > W * .7 || o.d > L * .7) continue;
    const r = Math.floor(rnd() * 4), hw = (r % 2 ? o.d : o.w) / 2, hd = (r % 2 ? o.w : o.d) / 2; let x = hw + 2 + rnd() * (W - 2 * hw - 4), y = hd + 2 + rnd() * (L - 2 * hd - 4); if (rnd() < .7) { if (r === 0) y = hd + 2; if (r === 2) y = L - hd - 2; if (r === 1) x = W - hw - 2; if (r === 3) x = hw + 2; }
    const q = { x0: x - hw, y0: y - hd, x1: x + hw, y1: y + hd }; if (used.some(u => q.x0 < u.x1 + 6 && q.x1 > u.x0 - 6 && q.y0 < u.y1 + 6 && q.y1 > u.y0 - 6) || (s.x > q.x0 - 22 && s.x < q.x1 + 22 && s.y > q.y0 - 22 && s.y < q.y1 + 22)) continue;
    used.push(q); const it = item(type, x, y, r, o); it.adeNow = rnd() < .7 ? o.ade[0] : pick(o.ade, rnd); items.push(it);
  }
  const clutter = []; for (let t = 0; t < 80 && clutter.length < toys; t++) { const w = 12 + rnd() * 16, d = 10 + rnd() * 14, x = 4 + rnd() * (W - w - 8), y = 4 + rnd() * (L - d - 8); if (used.some(u => x < u.x1 + 4 && x + w > u.x0 - 4 && y < u.y1 + 4 && y + d > u.y0 - 4) || (s.x > x - 24 && s.x < x + w + 24 && s.y > y - 24 && s.y < y + d + 24)) continue; used.push({ x0: x, y0: y, x1: x + w, y1: y + d }); clutter.push([x, y, x + w, y + d, 3 + rnd() * 9]); }
  const R = { W, L, H: 96, cuts: [], doors, windows, items, clutter, s, sides, grass, pave, beyond: 9, hedgeAde: hedge, seed, outdoor: true, cast: outCast };
  R.shade = (id, x, y, z) => outShade(R, id, x, y, z); R.ade = outAde(R); return R;
}

// ---------- indoor rooms ----------
function indoor(seed, type, { filter = 'normal', size } = {}) {
  process.env.FILTER = filter; delete process.env.MESSY;
  for (let t = 0; t < 40; t++) {
    const R = genRoom(random(seed * 131 + t * 7 + 5), Rm.ROOM[type]); if (size && (Math.min(R.W, R.L) < size[0] || Math.max(R.W, R.L) > size[1])) continue;
    if (R.items.length < 2) continue; R.seed = seed; return R;
  }
  throw new Error('no room');
}
// Clothes, toys and books until they cover the given share of the floor that furniture leaves free.
function mess(R, seed, share) {
  const rnd = random(seed * 53 + 9), used = R.items.map(E.rect), sp = R.s; let free = R.W * R.L - used.reduce((s, r) => s + (r.x1 - r.x0) * (r.y1 - r.y0), 0), got = 0; R.clutter = [];
  for (let t = 0; t < 4000 && got < free * share; t++) {
    const w = 10 + rnd() * 26, d = 8 + rnd() * 20, x = 1 + rnd() * (R.W - w - 2), y = 1 + rnd() * (R.L - d - 2), q = { x0: x, y0: y, x1: x + w, y1: y + d };
    if (used.some(u => q.x0 < u.x1 + 1 && q.x1 > u.x0 - 1 && q.y0 < u.y1 + 1 && q.y1 > u.y0 - 1) || R.cuts.some(c => q.x0 < c.x1 && q.x1 > c.x0 && q.y0 < c.y1 && q.y1 > c.y0) || Math.hypot(Math.max(0, q.x0 - sp.x, sp.x - q.x1), Math.max(0, q.y0 - sp.y, sp.y - q.y1)) < 20) continue;
    used.push(q); got += w * d; R.clutter.push([x, y, x + w, y + d, 1.5 + rnd() ** 2 * 9]);
  }
  R.share = got / free;
}
// A mirror or glass door: the model sees floor, wall or furniture "in" it.
function mirror(R, seed) {
  const rnd = random(seed * 29 + 3), wall = Math.floor(rnd() * 4), len = wall % 2 ? R.L : R.W, pos = len * (.3 + rnd() * .4), width = Math.min(48, len * .4);
  const old = R.ade; R.ade = (l, id, z, r) => { if (l === 1 && id === 3 + wall) { const a = R.hitAlong; if (a !== undefined && Math.abs(a - pos) < width / 2 && z < 74) return h3(a / 9, z / 11, seed) < .55 ? 27 : h3(a / 9, z / 11, seed + 1) < .5 ? 3 : pick([10, 7, 147], r); } return old?.(l, id, z, r); };
  const cast = R.cast; R.cast = (Q, S, o, dx, dy, dz) => { const keep = Q.cast; Q.cast = cast; const out = _int.cast(Q, S, o, dx, dy, dz); Q.cast = keep; if (out[0] === 1) Q.hitAlong = wall % 2 ? o[1] + out[1] * dy : o[0] + out[1] * dx; return out; };
}
// People and pets crossing the room while it is filmed.
function movers(R, seed) {
  const rnd = random(seed * 91 + 1), M = [{ w: 18, h: 66, lab: 12, ph: rnd() * 7, sp: .28 + rnd() * .2 }, { w: 22, h: 17, lab: 126, ph: rnd() * 7, sp: .6 + rnd() * .3 }, { w: 18, h: 50, lab: 12, ph: rnd() * 7, sp: .2 }];
  const cast = R.cast, ade = R.ade, shade = R.shade;
  R.cast = (Q, S, o, dx, dy, dz) => {
    const t = Q.now || 0, extra = M.map((m, i) => { const x = R.W * (.5 + .4 * Math.sin(t * m.sp + m.ph)), y = R.L * (.5 + .4 * Math.sin(t * m.sp * 1.7 + m.ph * 2)); return Math.hypot(x - o[0], y - o[1]) < 34 ? null : [x - m.w / 2, y - m.w / 2, 0, x + m.w / 2, y + m.w / 2, m.h, 0, 3000 + i]; }).filter(Boolean);
    const keep = Q.cast; Q.cast = cast; const out = _int.cast(Q, S.concat(extra), o, dx, dy, dz); Q.cast = keep; return out;
  };
  R.ade = (l, id, z, r) => id >= 3010 ? M[id - 3010].lab : ade?.(l, id, z, r);
  R.shade = (id, x, y, z, fp) => id >= 3010 ? 40 + h3(x / 4, y / 4, z / 4) * 90 : shade?.(id, x, y, z, fp);
}

// ---------- the camera and the model seeing through it ----------
function effects(fx, P, R, seg0, rnd) {
  let gain = 1;
  const gray = (t, w, h) => {
    R.now = t; let g;
    if (process.env.CLEAN === 'grey') return P.gray(t, w, h);
    if (fx.lowres) { const sw = w * fx.lowres | 0, sh = h * fx.lowres | 0, s = P.gray(t, sw, sh); g = new Uint8ClampedArray(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = Math.max(0, Math.min(sw - 1.001, (x + .5) / w * sw - .5)), v = Math.max(0, Math.min(sh - 1.001, (y + .5) / h * sh - .5)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * sw + i; g[y * w + x] = (s[k] * (1 - a) + s[k + 1] * a) * (1 - b) + (s[k + sw] * (1 - a) + s[k + sw + 1] * a) * b; } }
    else g = P.gray(t, w, h);
    if (fx.blur) { const n = fx.blur, o = g.slice(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let i = -n; i <= n; i++) s += o[y * w + Math.max(0, Math.min(w - 1, x + i))]; g[y * w + x] = s / (2 * n + 1); } }
    gain = 1; if (fx.dark) gain = fx.dark; if (fx.flicker) gain *= 1 + .4 * Math.sin(t * 29) * Math.sin(t * 7.3);
    if (gain !== 1 || fx.noise || fx.backlight) for (let i = 0; i < g.length; i++) { let v = g[i]; if (fx.backlight) v = v > 180 ? 255 : v * .45; v *= gain; if (fx.noise) v += (rnd() + rnd() - 1) * fx.noise; g[i] = v; }
    return g;
  };
  // a poor picture makes a poor labelling: coarser shapes, patches of wrong kinds, whole views now and then lost
  const bad = Math.min(.9, (fx.dark ? .5 : 0) + (fx.flicker ? .12 : 0) + (fx.backlight ? .15 : 0) + (fx.blur ? .15 : 0) + (fx.noise ? .1 : 0) + (fx.lowres ? .2 : 0) + (fx.dim ? .2 : 0));
  const seg = (t, gw, gh) => {
    R.now = t; const coarse = fx.lowres || fx.blur ? 2 : 1, g0 = seg0(t, gw / coarse, gh / coarse); let g = g0;
    if (coarse > 1) { g = { gw, gh, cls: new Uint8Array(gw * gh), fm: new Float32Array(gw * gh), cm: new Float32Array(gw * gh) }; for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const j = (y >> 1) * g0.gw + (x >> 1), i = y * gw + x; g.cls[i] = g0.cls[j]; g.fm[i] = g0.fm[j]; g.cm[i] = g0.cm[j]; } }
    if (!bad) return g;
    const patches = Math.floor(rnd() * bad * 22); for (let p = 0; p < patches; p++) { const x0 = rnd() * gw | 0, y0 = rnd() * gh | 0, w = 2 + rnd() * 9 * bad | 0, h = 2 + rnd() * 9 * bad | 0, k = pick([0, 0, 3, 10, 7, 15, 41, 92, 23, 131, 18, 8], rnd); for (let y = y0; y < Math.min(gh, y0 + h); y++) for (let x = x0; x < Math.min(gw, x0 + w); x++) g.cls[y * gw + x] = k; }
    if (rnd() < bad * .18) for (let i = 0; i < g.cls.length; i++) if (rnd() < .6) g.cls[i] = rnd() * 150 | 0;
    return g;
  };
  return { gray, seg };
}

// ---------- scenarios ----------
const SC = [
  ['patio, house one side', s => outdoor(s, { W: 168, L: 144, sides: ['house', 'open', 'open', 'open'], pave: 11 }), {}],
  ['patio, house + fence', s => outdoor(s, { W: 180, L: 156, sides: ['house', 'fence', 'fence', 'house'], pave: 3 }), {}],
  ['deck with railing', s => outdoor(s, { W: 192, L: 132, sides: ['house', 'rail', 'rail', 'rail'], pave: 3 }), {}],
  ['fenced yard (grass)', s => outdoor(s, { W: 264, L: 228, sides: ['house', 'fence', 'fence', 'fence'], grass: true, pave: 9, things: 5 }), {}],
  ['balcony', s => outdoor(s, { W: 132, L: 66, sides: ['house', 'rail', 'rail', 'rail'], pave: 3, things: 2, toys: 0 }), {}],
  ['patio with hedge', s => outdoor(s, { W: 156, L: 156, sides: ['house', 'hedge', 'open', 'hedge'], pave: 11 }), {}],
  ['near-dark bedroom', s => indoor(s, 'bedroom'), { dark: .14, noise: 8 }],
  ['flicker + backlight', s => indoor(s, 'living-room'), { flicker: 1, backlight: 1 }],
  ['motion blur + noise', s => indoor(s, 'bedroom'), { blur: 3, noise: 18 }],
  ['low-resolution camera', s => indoor(s, 'living-room'), { lowres: .34 }],
  ['floor 40-70% clutter', s => { const R = indoor(s, 'bedroom'); mess(R, s, .4 + random(s)() * .3); return R; }, {}],
  ['people and pets', s => { const R = indoor(s, 'living-room'); movers(R, s); return R; }, {}],
  ['mirrors and glass', s => { const R = indoor(s, 'bedroom'); mirror(R, s); return R; }, {}],
  ['big room', s => indoor(s, 'great-room', { filter: 'big', size: [260, 480] }), {}],
  ['dark + messy + cheap camera', s => { const R = indoor(s, 'bedroom'); mess(R, s, .45); return R; }, { dark: .25, lowres: .5, noise: 8 }],
  ['patio at dusk + people', s => { const R = outdoor(s, { W: 180, L: 156, sides: ['house', 'fence', 'open', 'fence'], pave: 11 }); movers(R, s); return R; }, { dim: 1, dark: .4, noise: 7 }],
];

function run(n, seed) {
  const [name, make, fx0] = SC[n], fx = process.env.CLEAN === 'all' ? {} : fx0, R = make(seed + n * 100), mode = ['walk', 'still', 'drift'][(seed + n) % 3], rnd = random(seed * 733 + n * 17 + 1);
  const o = { n, name, seed, mode, W: R.W, L: R.L, outdoor: !!R.outdoor, nItems: R.items.length, nClut: R.clutter.length };
  try {
    const P = person(R, mode, seed + n * 100), seg0 = segOf(P, R, random(seed * 7 + n)), fxd = effects(fx, P, R, seg0, rnd);
    C.cam.f = .76; const s = new A.Scan({ height: { h: P.camH * (1 + (rnd() - .5) * .14), sd: .05 } }); let tilt = 0, tt = 0; setTilt(() => tilt); let job = null, done = 0; const DT = .2 + rnd() * .4;
    for (let t = 0; t < P.T; t += .1) { const want = s.dark > 1 ? -.42 : s.dark === 0 ? (tt += .1, tt > 3 ? 0 : tilt) : tilt; if (s.dark > 1) tt = 0; tilt += Math.max(-.04, Math.min(.04, want - tilt)); s.see(fxd.gray(t, 240, 320), 240, 320, P.sensed(t)); if (job && t >= done) { s.measured(job, job.r, 960, 1280); job = null; } if (!job) { job = s.take(); if (job) { job.r = fxd.seg(t, 48, 64); done = t + DT; } } }
    const f = s.finish(), Q = P0?.report?.(s) || {};
    o.place = Q.outdoor; o.sure = Q.confidence; o.ask = (Q.questions || []).map(q => q.id); o.edges = (Q.edges || []).map(e => e.kind);
    if (R.sides) o.trueEdges = R.sides;
    if (!f) { o.noroom = 1; return o; }
    const out = s.things.result(), op = s.fit.openings();
    o.err = Math.min(Math.max(Math.abs(f.W / R.W - 1), Math.abs(f.L / R.L - 1)), Math.max(Math.abs(f.W / R.L - 1), Math.abs(f.L / R.W - 1))); o.fw = f.W; o.fl = f.L;
    for (const k in SCORE) SCORE[k] = 0; score(R, f, P.camH / f.camH, out, E); o.sc = { ...SCORE };
    if (process.env.DBG3) { const V = s.place.views, sh = (k, t) => (V.filter(v => v[k] > t).length / V.length).toFixed(2); console.log('sky', sh('sky', .03), 'ground', sh('ground', .25), 'green', sh('green', .06), 'ceil', sh('ceil', .05), 'pane', sh('pane', .25), 'inside', sh('inside', .1), JSON.stringify(Q.edges)); console.log('items', out.items.map(i => `${i.type} ${i.w}x${i.d}x${i.h}@${i.x|0},${i.y|0}`).join(' | '), '\ntrue', R.items.map(i => `${i.type}@${i.x|0},${i.y|0}`).join(' '), R.W, R.L, f.W, f.L); }
    if (process.env.DBG2) { const sn = Math.sin(f.th), cs = Math.cos(f.th); s.fit.frames.forEach((r, i) => { const far = r.pts.map(p => { const x = r.pos[0] + p.x * (p.base ? 1 : r.s), y = r.pos[1] + p.y * (p.base ? 1 : r.s), P = x * sn + y * cs, Q = x * cs - y * sn; return [P, Q, -P, -Q].map((v, k) => v > 2.2 ? k : -1).filter(k => k >= 0)[0]; }).filter(k => k !== undefined); console.log(i, "pos", r.pos.map(v => v.toFixed(1)).join(), "pts", r.pts.length, "far", far.length, far.slice(0,3).join(""), "base", r.base.length, "top", r.ceil.length, "ch", r.changes.toFixed(0), r.ok ? "" : "nofloor"); }); }
    if (process.env.DBG) console.log('d', f.d.map(v => v.toFixed(1)).join(' '), 'camH', f.camH.toFixed(0), P.camH.toFixed(0), 'guessed', f.guessed, 'views', s.fit.frames.length, 'ok', s.fit.frames.filter(r => r.ok).length, 'noisy', s.fit.frames.filter(r => r.noisy).length, 'changes', s.fit.frames.map(r => r.changes.toFixed(0)).join(' '), 'poly', !!f.poly, 'true', R.W, R.L);
    o.items = out.items.length; o.types = out.items.map(i => i.outdoor || i.type); o.doors = R.doors.length; o.fdoors = op.doors.length;
  } catch (e) { o.crash = String(e.stack || e).split('\n').slice(0, 3).join(' | '); }
  return o;
}

function report(files) {
  const rows = files.flatMap(f => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)));
  const med = a => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN, pc = v => Number.isFinite(v) ? (v * 100).toFixed(0) + '%' : '-';
  const line = (name, a) => {
    const S = a.reduce((s, r) => { for (const k in r.sc || {}) s[k] = (s[k] || 0) + r.sc[k]; return s; }, {}), e = a.filter(r => r.err !== undefined).map(r => r.err), of = (x, y) => y ? `${x}/${y}` : '-';
    console.log(`| ${name} | ${a.length} | ${pc(med(e))} | ${pc(e.length ? Math.max(...e) : NaN)} | ${a.filter(r => r.noroom).length} | ${a.filter(r => r.crash).length} | ${of(S.fCov || 0, S.ft || 0)} | ${S.fGhost || 0} | ${of(S.cCov || 0, S.ct || 0)} | ${of(a.reduce((s, r) => s + Math.min(r.fdoors || 0, r.doors || 0), 0), a.reduce((s, r) => s + (r.doors || 0), 0))} | ${a.some(r => r.place !== undefined) ? of(a.filter(r => r.place === r.outdoor).length, a.length) : '-'} |`);
  };
  console.log('| scenario | n | size err median | worst | no result | crash | furniture found | phantom | clutter found | doors | indoor/outdoor right |\n|---|---|---|---|---|---|---|---|---|---|---|');
  for (let n = 0; n < SC.length; n++) { const a = rows.filter(r => r.n === n); if (a.length) line(SC[n][0], a); }
  line('ALL', rows); line('indoor', rows.filter(r => !r.outdoor)); line('outdoor', rows.filter(r => r.outdoor));
  for (const r of rows.filter(r => r.crash)) console.log(r.name, r.seed, r.crash);
}

if (process.argv[2] === 'report') report(process.argv.slice(3));
else {
  const out = process.argv[2], seeds = (process.argv[3] || '1,2,3').split(',').map(Number), which = process.argv[4] ? process.argv[4].split(',').map(Number) : SC.map((_, i) => i);
  for (const seed of seeds) for (const n of which) { const t = Date.now(), r = run(n, seed); r.secs = Math.round((Date.now() - t) / 1000); fs.appendFileSync(out, JSON.stringify(r) + '\n'); console.log(n, r.name, seed, r.crash ? 'CRASH ' + r.crash : r.noroom ? 'no room' : (r.err * 100).toFixed(1) + '% items ' + r.items + '/' + r.nItems, r.secs + 's'); }
}
