// Builds a piece of furniture from the photos taken while scanning: its shape, and its real colors and patterns.
// Pure maths, no browser parts, so the tests can run it. Everything is in inches in the piece's own frame:
// x along its width, y up, z from its back (negative) to its front (positive), with the middle of its footprint at 0.
//
// Shape: a block of small cells starts from what is usual for that kind of piece (a couch has a seat, a back and arms).
// Every photo then argues with it: where floor or wall shows, the piece cannot be; where the piece shows, it can.
// Color: each spot of the surface takes its color from the photo that saw it best and most squarely.
import { CODE, OBJ, C } from './classes.js';

const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, logit = p => Math.log(p / (1 - p));
/* ---------- what is usual for each kind (chance that a spot is solid) ---------- */
// u: -.5..5 along the width, v: -.5 back .. .5 front, y: inches up; w, d, h: the size
const legs = (u, v, w, d, q = 4) => (.5 - Math.abs(u)) * w < q && (.5 - Math.abs(v)) * d < q;
const P = {
  solid: (u, v, y, w, d, h) => y < Math.min(8, h * .16) ? (legs(u, v, w, d) ? .75 : .52) : .93,
  table: (u, v, y, w, d, h) => y > h - 3 ? .93 : legs(u, v, w, d) ? .55 : Math.hypot(u * w, v * d) < 4 ? .3 : .16,
  chair: (u, v, y, w, d, h) => { const t = y / h; return t > .4 && t < .54 ? .92 : v < -.32 && t >= .54 ? .82 : t <= .4 ? (legs(u, v, w, d, 3.2) ? .7 : .16) : Math.abs(u) > .4 && t < .74 ? .2 : .07; },
  sofa: (u, v, y, w, d, h) => { const t = y / h, a = Math.min(9, w * .16) / w; return y < 4 ? (legs(u, v, w, d, 6) ? .75 : .38) : t < .5 ? .94 : v < -.5 + Math.min(.34, 11 / d) ? .9 : Math.abs(u) > .5 - a && t < .74 ? .72 : v < -.1 && t < .75 ? .3 : .06; },
  bed: (u, v, y, w, d, h) => { const top = Math.min(h, 25); return y < Math.min(6, h * .25) ? (legs(u, v, w, d, 5) ? .75 : .5) : y < top - 1 ? .94 : (v + .5) * d < 4.5 ? .9 : (v + .5) * d < 22 && y < top + 7 ? .4 : (.5 - v) * d < 3.5 ? .14 : .06; },
  toilet: (u, v, y, w, d, h) => { const t = y / h; return t < .52 ? (Math.hypot(u * 1.2, (v - .05) * 1.05) < .5 ? .85 : .25) : v < -.2 ? .85 : .12; },
  tv: (u, v, y, w, d, h) => y < h * .42 ? .85 : Math.abs(v) < .2 ? .8 : .12,
  pedestal: (u, v, y, w, d, h) => { const q = Math.hypot(u, v); return y > h - 3 ? (q < .5 ? .93 : .1) : Math.hypot(u * w, v * d) < 3.2 ? .8 : y < 2.5 && q < .33 ? .7 : .08; },
  round: (u, v) => Math.hypot(u, v) < .5 ? .62 : .2,
};
const PRIOR = { bed: 'bed', couch: 'sofa', armchair: 'sofa', chair: 'chair', stool: 'table', bench: 'table', desk: 'table', dining: 'table', coffee: 'table', side: 'table', cart: 'table', toilet: 'toilet', tv: 'tv', plant: 'round', lamp: 'round', bin: 'round', other: 'solid', bike: 'round', treadmill: 'round' };
export const priorsOf = type => { const k = PRIOR[type] || 'solid'; return k === 'table' ? [P.table, P.pedestal] : [P[k]]; };

/* ---------- photos ---------- */
// view: { eye: [X, Y, Z] on the plan (Z up), fwd, right, up in the same axes, f (share of the long side), pic: { px, w, h }, cls, gw, gh }
// Turned into the piece's own frame once, so the loops below stay simple.
function frameOf(it) { const a = -(it.spin ?? it.r ?? 0) * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); return { at: (X, Y, Z) => { const x = X - it.x, z = Y - it.y; return [x * c - z * s, Z, x * s + z * c]; }, dir: d => [d[0] * c - d[1] * s, d[2], d[0] * s + d[1] * c] }; }
function camOf(it, v) { const F = frameOf(it), L = v.f * Math.max(v.pic.w, v.pic.h); return { e: F.at(...v.eye), r: F.dir(v.right), u: F.dir(v.up), n: F.dir(v.fwd), L, cx: v.pic.w / 2, cy: v.pic.h / 2, sx: 0, sy: 0, k: 1 }; }
// spot -> picture. out: [px, py, depth]
function see(c, x, y, z, o) { const a = x - c.e[0], b = y - c.e[1], g = z - c.e[2], d = a * c.n[0] + b * c.n[1] + g * c.n[2]; o[2] = d; if (d < 4) return false; const m = c.L * c.k / d; o[0] = c.cx + (a * c.r[0] + b * c.r[1] + g * c.r[2]) * m + c.sx; o[1] = c.cy - (a * c.u[0] + b * c.u[1] + g * c.u[2]) * m + c.sy; return true; }

// Which part of the picture is the piece. The model's labels are coarse (one per few pixels), so along every border the
// colors decide: a pixel goes to whichever side nearby has colors most like its own.
// Returns { x0, y0, w, h, q (picture pixels per mask pixel), m: 1 piece, -1 floor, wall or ceiling, 0 something else, sd: distance to the piece's border }
// how far along a line of sight a box begins (0: missed)
const enters = (c, b, d) => { let t0 = 0, t1 = 1e9; for (let k = 0; k < 3; k++) { if (Math.abs(d[k]) < 1e-9) { if (c.e[k] < b[k * 2] || c.e[k] > b[k * 2 + 1]) return 0; continue; } const p = (b[k * 2] - c.e[k]) / d[k], q = (b[k * 2 + 1] - c.e[k]) / d[k]; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); } return t1 > t0 ? t0 || 1e-6 : 0; };
// Which labels are this piece's own: those that fill its middle in all the photos together, counting only lines of sight
// that nothing else stands in.
function ownLabels(it, V, others) {
  const cnt = new Map(), o = [0, 0, 0], grp = OBJ_GROUP[it.type]; let all = 0;
  for (const v of V) { const { cam: c, pic, cls, gw, gh } = v, seen = new Map(); let n = 0; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (const t of [.15, .4, .65, .9]) { const x = i / 7.5 * it.w, y = t * it.h, z = j / 7.5 * it.d; if (!see(c, x, y, z, o) || o[0] < 0 || o[1] < 0 || o[0] >= pic.w || o[1] >= pic.h) continue; const d = [x - c.e[0], y - c.e[1], z - c.e[2]]; if (others.some(b => { const q = enters(c, b.tight, d); return q && q < 1; })) continue; const k = cls[Math.min(gh - 1, Math.floor(o[1] / pic.h * gh)) * gw + Math.min(gw - 1, Math.floor(o[0] / pic.w * gw))]; n++; if (CODE[k] === C.other) seen.set(k, (seen.get(k) || 0) + 1); } if (n > 5) { all++; const w = Math.min(1, n / 40); for (const [k, m] of seen) cnt.set(k, (cnt.get(k) || 0) + m / n * w); } }
  for (const k of [...cnt.keys()]) { const g = OBJ[k]?.group; if (g !== grp && others.some(b => b.grp === g)) cnt.delete(k); } // that label is a neighbor's
  if (!all) return new Set(); const top = Math.max(0, ...cnt.values()); return new Set([...cnt].filter(([k, m]) => m > top * .45 || (OBJ[k]?.group === grp && m > top * .1)).map(([k]) => k));
}
function maskOf(it, v, c, others, mine) {
  const { pic, cls, gw, gh } = v, o = [0, 0, 0]; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, n = 0;
  for (const x of [-.5, 0, .5]) for (const z of [-.5, 0, .5]) for (const y of [0, .5, 1]) if (see(c, x * it.w, y * it.h, z * it.d, o)) { n++; x0 = Math.min(x0, o[0]); x1 = Math.max(x1, o[0]); y0 = Math.min(y0, o[1]); y1 = Math.max(y1, o[1]); }
  if (n < 18) return null; const box = [x0, y0, x1, y1], pad = Math.max(12, .1 * Math.max(x1 - x0, y1 - y0)); x0 = Math.floor(clamp(x0 - pad, 0, pic.w)); x1 = Math.ceil(clamp(x1 + pad, 0, pic.w)); y0 = Math.floor(clamp(y0 - pad, 0, pic.h)); y1 = Math.ceil(clamp(y1 + pad, 0, pic.h));
  if (x1 - x0 < 24 || y1 - y0 < 24) return null; const q = Math.max(1, Math.max(x1 - x0, y1 - y0) / 220), w = Math.floor((x1 - x0) / q), h = Math.floor((y1 - y0) / q), N = w * h;
  const cellOf = (px, py) => Math.min(gh - 1, Math.floor(py / pic.h * gh)) * gw + Math.min(gw - 1, Math.floor(px / pic.w * gw)), grp = OBJ_GROUP[it.type];
  const lab = new Int8Array(N), own = [-it.w / 2 - 1, it.w / 2 + 1, -1, it.h + 2, -it.d / 2 - 1, it.d / 2 + 1];
  // another thing in the picture: standing in front (0: it hides this piece), behind (-1: this piece is not there), or lying on it (1)
  const enter = (b, d) => enters(c, b, d);
  const twins = others.filter(b => b.grp === grp), hides = (px, py, list) => { const u = (px - c.cx) / c.L, w2 = (c.cy - py) / c.L, d = [0, 1, 2].map(a => c.n[a] + u * c.r[a] + w2 * c.u[a]), t = enter(own, d) || 1e9; return list.some(b => { const q = enter(b.tight, d); return q && q < t; }); };
  const rest = (k, px, py) => { const u = (px - c.cx) / c.L, w2 = (c.cy - py) / c.L, d = [0, 1, 2].map(a => c.n[a] + u * c.r[a] + w2 * c.u[a]), t = enter(own, d); if (!t) return -1; if (others.some(b => { const q = enter(b, d); return q && q < t + 3; })) return 0; return CODE[k] === C.skip || !others.length ? 0 : OBJ[k]?.group === 'clutter' || OBJ[k]?.group === 'lamp' ? 1 : -1; };
  const side = (k, px, py) => mine.has(k) ? (twins.length && hides(px, py, twins) ? 0 : 1) : CODE[k] === C.other || CODE[k] === C.skip ? rest(k, px, py) : -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) lab[y * w + x] = side(cls[cellOf(x0 + (x + .5) * q, y0 + (y + .5) * q)], x0 + (x + .5) * q, y0 + (y + .5) * q);
  const rgb = new Uint8Array(N * 3); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = (Math.floor(y0 + (y + .5) * q) * pic.w + Math.floor(x0 + (x + .5) * q)) * 4, i = (y * w + x) * 3; rgb[i] = pic.px[p]; rgb[i + 1] = pic.px[p + 1]; rgb[i + 2] = pic.px[p + 2]; }
  const cell = pic.w / gw / q, R = Math.max(2, Math.round(cell * 1.3)), S = Math.round(R * 2.4), step = Math.max(1, Math.round(S / 5)), m = new Int8Array(lab), pure = new Uint8Array(N);
  const I = [1, 0, -1].map(k => { const a = new Int32Array((w + 1) * (h + 1)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[(y + 1) * (w + 1) + x + 1] = (lab[y * w + x] === k) + a[y * (w + 1) + x + 1] + a[(y + 1) * (w + 1) + x] - a[y * (w + 1) + x]; return a; });
  const sum = (a, x, y, r) => { const xa = Math.max(0, x - r), xb = Math.min(w, x + r + 1), ya = Math.max(0, y - r), yb = Math.min(h, y + r + 1); return a[yb * (w + 1) + xb] - a[ya * (w + 1) + xb] - a[yb * (w + 1) + xa] + a[ya * (w + 1) + xa]; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const l = lab[y * w + x], a = I[l === 1 ? 0 : l === 0 ? 1 : 2], ar = (Math.min(w, x + R + 1) - Math.max(0, x - R)) * (Math.min(h, y + R + 1) - Math.max(0, y - R)); pure[y * w + x] = sum(a, x, y, R) === ar ? 1 : 0; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (pure[i]) continue; const s = [1e-6, 1e-6, 1e-6], r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
    for (let dy = -S; dy <= S; dy += step) for (let dx = -S; dx <= S; dx += step) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (!pure[j]) continue; const e = (rgb[j * 3] - r) ** 2 + (rgb[j * 3 + 1] - g) ** 2 + (rgb[j * 3 + 2] - b) ** 2; s[lab[j] + 1] += Math.exp(-e / 500 - (dx * dx + dy * dy) / (2 * S * S)); }
    if (s[lab[i] + 1] < .02) continue; s[lab[i] + 1] = s[lab[i] + 1] * 1.4 + .02; m[i] = s[2] >= s[0] && s[2] >= s[1] ? 1 : s[0] >= s[1] ? -1 : 0;
  }
  // distance to the nearest border between piece and background, in mask pixels, positive inside
  const far = 1e4, D = new Float32Array(N), T = (to) => { const d = new Float32Array(N); for (let i = 0; i < N; i++) d[i] = to(m[i]) ? 0 : far; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (x) d[i] = Math.min(d[i], d[i - 1] + 1); if (y) { d[i] = Math.min(d[i], d[i - w] + 1); if (x) d[i] = Math.min(d[i], d[i - w - 1] + 1.41); if (x < w - 1) d[i] = Math.min(d[i], d[i - w + 1] + 1.41); } } for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (x < w - 1) d[i] = Math.min(d[i], d[i + 1] + 1); if (y < h - 1) { d[i] = Math.min(d[i], d[i + w] + 1); if (x < w - 1) d[i] = Math.min(d[i], d[i + w + 1] + 1.41); if (x) d[i] = Math.min(d[i], d[i + w - 1] + 1.41); } } return d; };
  const toBg = T(k => k === -1), toFg = T(k => k === 1); let fg = 0; for (let i = 0; i < N; i++) { D[i] = m[i] === 1 ? toBg[i] : m[i] === -1 ? -toFg[i] : 0; fg += m[i] === 1; }
  const wide = clamp(box[2], 0, pic.w) - clamp(box[0], 0, pic.w), high = clamp(box[3], 0, pic.h) - clamp(box[1], 0, pic.h);
  return { x0, y0, w, h, q, m, sd: D, in: T(k => k !== 1), occ: T(k => k === 0), fg: fg / Math.max(1, wide * high / q / q), whole: Math.max(0, wide * high) / Math.max(1, (box[2] - box[0]) * (box[3] - box[1])), area: Math.max(0, wide * high) };
}
const OBJ_GROUP = {}; for (const k in OBJ) OBJ_GROUP[OBJ[k].type] ||= OBJ[k].group;
Object.assign(OBJ_GROUP, { nightstand: 'storage', side: 'table', coffee: 'table', cart: 'counter', armchair: 'sofa' });

/* ---------- the shape ---------- */
function carve(it, V, prior) {
  const big = Math.max(it.w, it.d, it.h), s = clamp(big / 50, .55, 2.4), nx = Math.max(3, Math.round(it.w / s)), ny = Math.max(3, Math.round(it.h / s)), nz = Math.max(3, Math.round(it.d / s)), cx = it.w / nx, cy = it.h / ny, cz = it.d / nz;
  const N = nx * ny * nz, pr = new Float32Array(N), f = new Float32Array(N), o = [0, 0, 0];
  for (let k = 0, i = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let a = 0; a < nx; a++, i++) pr[i] = logit(clamp(prior((a + .5) / nx - .5, (k + .5) / nz - .5, (j + .5) * cy, it.w, it.d, it.h), .02, .98));
  f.set(pr);
  // line a photo up with the shape so far: the phone's position is good to an inch or two, the outline does the rest
  const line = v => {
    const { mask: M, cam: c } = v, R = Math.ceil(clamp(5 * c.L / Math.max(30, Math.hypot(...c.e)) / M.q, 4, 26)); let best = null; const base = [c.sx, c.sy, c.k];
    for (const k of [.96, .98, 1, 1.02, 1.04]) {
      c.k = base[2] * k; const S = new Uint8Array(M.w * M.h); let n = 0; const r = Math.max(1, Math.ceil(s * c.L * c.k / Math.max(20, Math.hypot(...c.e) - big * .4) / M.q * .55));
      for (let kz = 0, i = 0; kz < nz; kz++) for (let j = 0; j < ny; j++) for (let a = 0; a < nx; a++, i++) { if (f[i] <= 0) continue; if (a && j && kz && a < nx - 1 && j < ny - 1 && kz < nz - 1 && f[i - 1] > 0 && f[i + 1] > 0 && f[i - nx] > 0 && f[i + nx] > 0 && f[i - nx * ny] > 0 && f[i + nx * ny] > 0) continue;
        if (!see(c, (a + .5) * cx - it.w / 2, (j + .5) * cy, (kz + .5) * cz - it.d / 2, o)) continue; const X = Math.round((o[0] - M.x0) / M.q), Y = Math.round((o[1] - M.y0) / M.q); for (let y = Math.max(0, Y - r); y <= Math.min(M.h - 1, Y + r); y++) for (let x = Math.max(0, X - r); x <= Math.min(M.w - 1, X + r); x++) if (!S[y * M.w + x]) { S[y * M.w + x] = 1; n++; } }
      if (n < 40) continue;
      const cost = (dx, dy) => { let e = 0; for (let y = 0; y < M.h; y += 2) for (let x = 0; x < M.w; x += 2) { const m = M.m[y * M.w + x]; if (!m) continue; const X = x - dx, Y = y - dy, q = X >= 0 && Y >= 0 && X < M.w && Y < M.h ? S[Y * M.w + X] : 0; if (q ? m < 0 : m > 0) e++; } return e; };
      let b = null; for (let dy = -R; dy <= R; dy += 3) for (let dx = -R; dx <= R; dx += 3) { const e = cost(dx, dy) * (1 + .12 * Math.hypot(dx, dy) / R); if (!b || e < b.e) b = { e, dx, dy }; } const [bx, by] = [b.dx, b.dy]; for (let dy = by - 2; dy <= by + 2; dy++) for (let dx = bx - 2; dx <= bx + 2; dx++) { const e = cost(dx, dy) * (1 + .12 * Math.hypot(dx, dy) / R); if (e < b.e) b = { e, dx, dy }; }
      b.e *= 1 + Math.abs(k - 1) * 1.5; if (!best || b.e < best.e) best = { ...b, k, n };
    }
    c.k = base[2]; if (best) { c.k *= best.k; c.sx += best.dx * M.q; c.sy += best.dy * M.q; v.off = best.e * 4 / best.n; }
  };
  for (let pass = 0; pass < 3; pass++) {
    for (const v of V) line(v); const g = new Float32Array(N), tol = 1.4;
    for (const v of V) { if (v.off > .5) continue; const { mask: M, cam: c } = v, w = 1 / (1 + 3 * (v.off || 0));
      for (let kz = 0, i = 0; kz < nz; kz++) for (let j = 0; j < ny; j++) for (let a = 0; a < nx; a++, i++) { if (!see(c, (a + .5) * cx - it.w / 2, (j + .5) * cy, (kz + .5) * cz - it.d / 2, o)) continue; const X = Math.floor((o[0] - M.x0) / M.q), Y = Math.floor((o[1] - M.y0) / M.q); if (X < 0 || Y < 0 || X >= M.w || Y >= M.h) continue; const t = Y * M.w + X; if (!M.m[t]) continue;
        const e = clamp(M.sd[t] * M.q * o[2] / c.L / tol, -1, 1); g[i] += w * (e > 0 ? e * .4 : e * 1.9); } }
    // most furniture is the same left and right, so each side borrows a little of what was seen of the other
    for (let i = 0; i < N; i++) { const a = i % nx, j = i - a + nx - 1 - a; if (j > i) { const p = g[i], q = g[j]; g[i] = p * .72 + q * .28; g[j] = q * .72 + p * .28; } }
    for (let i = 0; i < N; i++) f[i] = pr[i] + clamp(g[i], -6, 2.2);
  }
  // smooth a little, so the shape has no steps
  const B = (src, st, len, stride) => { const d = new Float32Array(N); for (let i = 0; i < N; i++) { const p = Math.floor(i / st) % len, a = p ? src[i - st] : src[i], b = p < len - 1 ? src[i + st] : src[i]; d[i] = src[i] * .5 + (a + b) * .25; } return d; };
  let F = f.map(v => clamp(v, -2.5, 2.5)); for (let r = 0; r < 2; r++) { F = B(F, 1, nx); F = B(F, nx, ny); F = B(F, nx * ny, nz); }
  // drop bits that float free
  const id = new Int32Array(N), size = [0]; for (let i = 0; i < N; i++) { if (F[i] <= 0 || id[i]) continue; const n = size.length, st = [i]; id[i] = n; let c = 0; while (st.length) { const p = st.pop(); c++; const a = p % nx, j = Math.floor(p / nx) % ny, k = Math.floor(p / nx / ny); for (const [t, ok] of [[p - 1, a], [p + 1, a < nx - 1], [p - nx, j], [p + nx, j < ny - 1], [p - nx * ny, k], [p + nx * ny, k < nz - 1]]) if (ok && F[t] > 0 && !id[t]) { id[t] = n; st.push(t); } } size.push(c); }
  const most = size.indexOf(Math.max(...size)); let solid = 0; for (let i = 0; i < N; i++) { if (id[i] && id[i] !== most) F[i] = -1; else if (id[i]) solid++; }
  return { F, nx, ny, nz, cx, cy, cz, solid: solid / N };
}
// The surface where the block turns from solid to empty (one point per mixed cell, joined up).
function skin(it, G) {
  const { F, nx, ny, nz, cx, cy, cz } = G, mx = nx + 1, my = ny + 1, mz = nz + 1, at = (a, j, k) => a < 0 || j < 0 || k < 0 || a >= nx || j >= ny || k >= nz ? -1.2 : F[(k * ny + j) * nx + a], id = new Int32Array(mx * my * mz).fill(-1), P = [], I = [];
  for (let k = 0; k < mz; k++) for (let j = 0; j < my; j++) for (let a = 0; a < mx; a++) {
    const v = []; let s = 0; for (let q = 0; q < 8; q++) { const e = at(a - 1 + (q & 1), j - 1 + (q >> 1 & 1), k - 1 + (q >> 2)); v.push(e); if (e > 0) s++; } if (!s || s === 8) continue; let x = 0, y = 0, z = 0, n = 0;
    for (let q = 0; q < 8; q++) for (const b of [1, 2, 4]) { if (q & b) continue; const e = v[q], g = v[q | b]; if (e > 0 === g > 0) continue; const t = e / (e - g); x += (q & 1) + (b === 1 ? t : 0); y += (q >> 1 & 1) + (b === 2 ? t : 0); z += (q >> 2) + (b === 4 ? t : 0); n++; }
    id[(k * my + j) * mx + a] = P.length / 3; P.push(clamp((a - .5 + x / n) * cx, 0, it.w) - it.w / 2, clamp((j - .5 + y / n) * cy, 0, it.h), clamp((k - .5 + z / n) * cz, 0, it.d) - it.d / 2);
  }
  const V = (a, j, k) => id[(k * my + j) * mx + a], quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? I.push(a, c, b, a, d, c) : I.push(a, b, c, a, c, d); };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let a = 0; a <= nx; a++) { const e = at(a - 1, j, k) > 0, g = at(a, j, k) > 0; if (e !== g) quad(V(a, j, k), V(a, j + 1, k), V(a, j + 1, k + 1), V(a, j, k + 1), !e); }
  for (let k = 0; k < nz; k++) for (let j = 0; j <= ny; j++) for (let a = 0; a < nx; a++) { const e = at(a, j - 1, k) > 0, g = at(a, j, k) > 0; if (e !== g) quad(V(a, j, k), V(a, j, k + 1), V(a + 1, j, k + 1), V(a + 1, j, k), !e); }
  for (let k = 0; k <= nz; k++) for (let j = 0; j < ny; j++) for (let a = 0; a < nx; a++) { const e = at(a, j, k - 1) > 0, g = at(a, j, k) > 0; if (e !== g) quad(V(a, j, k), V(a + 1, j, k), V(a + 1, j + 1, k), V(a, j + 1, k), !e); }
  const p = new Float32Array(P), i = new Uint32Array(I);
  // even out the surface without shrinking it
  const n = p.length / 3, nb = new Float32Array(n), sum = new Float32Array(n * 3); for (const w of [.5, -.52, .5, -.52]) { nb.fill(0); sum.fill(0); for (let t = 0; t < i.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const A = i[t + a], B = i[t + b]; nb[A]++; for (let c = 0; c < 3; c++) sum[A * 3 + c] += p[B * 3 + c]; } for (let v = 0; v < n; v++) if (nb[v]) for (let c = 0; c < 3; c++) p[v * 3 + c] += (sum[v * 3 + c] / nb[v] - p[v * 3 + c]) * w; }
  return { p, i };
}
function normals(p, i) { const n = new Float32Array(p.length); for (let t = 0; t < i.length; t += 3) { const [a, b, c] = [i[t] * 3, i[t + 1] * 3, i[t + 2] * 3], ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [a, b, c]) { n[q] += x; n[q + 1] += y; n[q + 2] += z; } } for (let q = 0; q < n.length; q += 3) { const l = Math.hypot(n[q], n[q + 1], n[q + 2]) || 1; n[q] /= l; n[q + 1] /= l; n[q + 2] /= l; } return n; }

/* ---------- unfolding the surface onto a flat picture ---------- */
// Every patch that faces one of six ways is laid flat from that side; the patches are then packed together.
function unfold({ p, i }, nrm, S) {
  const T = i.length / 3, ax = new Uint8Array(T), face = new Float32Array(T * 3);
  for (let t = 0; t < T; t++) { let x = 0, y = 0, z = 0; for (let q = 0; q < 3; q++) { const v = i[t * 3 + q] * 3; x += nrm[v]; y += nrm[v + 1]; z += nrm[v + 2]; } const a = [Math.abs(x), Math.abs(y), Math.abs(z)], m = a[0] >= a[1] && a[0] >= a[2] ? 0 : a[1] >= a[2] ? 1 : 2; ax[t] = m * 2 + ([x, y, z][m] < 0 ? 1 : 0); }
  const E = new Map(), nb = Array.from({ length: T }, () => []); for (let t = 0; t < T; t++) for (let q = 0; q < 3; q++) { const a = i[t * 3 + q], b = i[t * 3 + (q + 1) % 3], k = a < b ? a * 1048576 + b : b * 1048576 + a, o = E.get(k); if (o === undefined) E.set(k, t); else { nb[t].push(o); nb[o].push(t); } }
  const flood = () => { const id = new Int32Array(T).fill(-1), L = []; for (let t = 0; t < T; t++) { if (id[t] >= 0) continue; const l = [t]; id[t] = L.length; for (let h = 0; h < l.length; h++) for (const o of nb[l[h]]) if (id[o] < 0 && ax[o] === ax[t]) { id[o] = L.length; l.push(o); } L.push(l); } return [id, L]; };
  for (let r = 0; r < 4; r++) { const [, L] = flood(); let ch = 0; for (const l of L) if (l.length < 24) { const c = new Int32Array(6); for (const t of l) for (const o of nb[t]) if (ax[o] !== ax[t]) c[ax[o]]++; const b = c.indexOf(Math.max(...c)); if (c[b] && b !== (ax[l[0]] ^ 1)) { for (const t of l) ax[t] = b; ch++; } } if (!ch) break; }
  const [, L] = flood(), UV = [[2, 1], [2, 1], [0, 2], [0, 2], [0, 1], [0, 1]], charts = L.map(l => { const [a, b] = UV[ax[l[0]]]; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const t of l) for (let q = 0; q < 3; q++) { const v = i[t * 3 + q] * 3; x0 = Math.min(x0, p[v + a]); x1 = Math.max(x1, p[v + a]); y0 = Math.min(y0, p[v + b]); y1 = Math.max(y1, p[v + b]); } return { l, a, b, x0, y0, w: x1 - x0, h: y1 - y0 }; }).sort((a, b) => b.h - a.h);
  const pack = z => { let x = 2, y = 2, row = 0; for (const c of charts) { const w = Math.ceil(c.w * z) + 5, h = Math.ceil(c.h * z) + 5; if (w > S - 4) return false; if (x + w > S - 2) { x = 2; y += row; row = 0; } if (y + h > S - 2) return false; c.px = x + 2; c.py = y + 2; x += w; row = Math.max(row, h); } return true; };
  let lo = .2, hi = 40; for (let r = 0; r < 24; r++) { const m = (lo + hi) / 2; pack(m) ? lo = m : hi = m; } if (!pack(lo)) return null;
  const pos = [], nor = [], uv = [], idx = new Uint32Array(i.length), src = []; for (const c of charts) { const map = new Map(); for (const t of c.l) for (let q = 0; q < 3; q++) { const v = i[t * 3 + q]; let n = map.get(v); if (n === undefined) { n = src.length; map.set(v, n); src.push(v); pos.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]); nor.push(nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]); uv.push((c.px + (p[v * 3 + c.a] - c.x0) * lo + .5) / S, (c.py + (p[v * 3 + c.b] - c.y0) * lo + .5) / S); } idx[t * 3 + q] = n; } }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), idx, src, z: lo };
}

/* ---------- color ---------- */
function depthMap(m, c, M) { // how far away the nearest surface is, for every spot of the picture's mask
  const { p, i } = m, w = M.w >> 1, h = M.h >> 1, D = new Float32Array(w * h).fill(1e9), n = p.length / 3, q = new Float32Array(n * 3), o = [0, 0, 0]; for (let v = 0; v < n; v++) { const ok = see(c, p[v * 3], p[v * 3 + 1], p[v * 3 + 2], o); q[v * 3] = (o[0] - M.x0) / M.q / 2; q[v * 3 + 1] = (o[1] - M.y0) / M.q / 2; q[v * 3 + 2] = ok ? o[2] : 0; }
  for (let t = 0; t < i.length; t += 3) { const a = i[t] * 3, b = i[t + 1] * 3, e = i[t + 2] * 3; if (!q[a + 2] || !q[b + 2] || !q[e + 2]) continue; const x0 = Math.max(0, Math.floor(Math.min(q[a], q[b], q[e]))), x1 = Math.min(w - 1, Math.ceil(Math.max(q[a], q[b], q[e]))), y0 = Math.max(0, Math.floor(Math.min(q[a + 1], q[b + 1], q[e + 1]))), y1 = Math.min(h - 1, Math.ceil(Math.max(q[a + 1], q[b + 1], q[e + 1]))), A = (q[b] - q[a]) * (q[e + 1] - q[a + 1]) - (q[e] - q[a]) * (q[b + 1] - q[a + 1]); if (Math.abs(A) < 1e-6) continue;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const u = ((q[b] - x - .5) * (q[e + 1] - y - .5) - (q[e] - x - .5) * (q[b + 1] - y - .5)) / A, v = ((q[e] - x - .5) * (q[a + 1] - y - .5) - (q[a] - x - .5) * (q[e + 1] - y - .5)) / A, s = 1 - u - v; if (u < -.05 || v < -.05 || s < -.05) continue; const d = u * q[a + 2] + v * q[b + 2] + s * q[e + 2]; if (d < D[y * w + x]) D[y * w + x] = d; } }
  return { D, w, h };
}
// Slides each photo a little so that its pattern falls on the pattern of the photos before it: drawers meet drawers.
function match(m, nrm, V, ask, out) {
  const n = m.p.length / 3, st = Math.max(1, Math.floor(n / 3200)), pts = [], o = [0, 0, 0]; for (let q = 0; q < n; q += st) pts.push(q * 3); const ref = new Map(), lum = (r, g, b) => r * .3 + g * .59 + b * .11;
  const Q = [...V].sort((a, b) => b.mask.whole * Math.sqrt(b.mask.area) - a.mask.whole * Math.sqrt(a.mask.area));
  Q.forEach((v, j) => {
    const mine = []; for (const q of pts) { const w = ask(v, m.p[q], m.p[q + 1], m.p[q + 2], nrm[q], nrm[q + 1], nrm[q + 2]); if (w) mine.push([q, w]); }
    const c = v.cam, px = v.pic.px, W = v.pic.w, H = v.pic.h; if (j) {
      const both = mine.filter(([q]) => ref.has(q)).map(([q]) => { see(c, m.p[q], m.p[q + 1], m.p[q + 2], o); return [o[0], o[1], ...ref.get(q)]; });
      if (both.length > 90) { const cost = (dx, dy) => { const s = [0, 0, 0, 0, 0, 0], a = []; for (const b of both) { const x = Math.round(b[0] + dx), y = Math.round(b[1] + dy); if (x < 0 || y < 0 || x >= W || y >= H) continue; const i = (y * W + x) * 4; a.push(px[i], px[i + 1], px[i + 2], b[2], b[3], b[4]); } const k = a.length / 6; if (k < both.length * .7) return 1e9; for (let i = 0; i < a.length; i++) s[i % 6] += a[i] / k; const g = [0, 1, 2].map(t => clamp(s[t + 3] / Math.max(6, s[t]), .4, 2.5)); let e = 0; for (let i = 0; i < a.length; i += 6) e += Math.min(150, Math.abs(a[i] * g[0] - a[i + 3]) + Math.abs(a[i + 1] * g[1] - a[i + 4]) + Math.abs(a[i + 2] * g[2] - a[i + 5])); return e / k; };
        const R = clamp(5 * c.L / Math.max(30, Math.hypot(...c.e)), 6, 48), e0 = cost(0, 0); let b = [e0, 0, 0]; for (let step = Math.max(2, R / 5), span = R, r = 0; r < 4; r++, span = step, step /= 2.5) { const [, bx, by] = b; for (let dy = -span; dy <= span + .01; dy += step) for (let dx = -span; dx <= span + .01; dx += step) { const e = cost(bx + dx, by + dy) * (1 + .1 * Math.hypot(bx + dx, by + dy) / R); if (e < b[0]) b = [e, bx + dx, by + dy]; } } if (b[0] < e0 * .93) { c.sx += b[1]; c.sy += b[2]; } v.mis = Math.min(b[0], e0); }
    }
    for (const [q] of mine) { const w = ask(v, m.p[q], m.p[q + 1], m.p[q + 2], nrm[q], nrm[q + 1], nrm[q + 2]); if (w && (!ref.has(q) || ref.get(q)[3] < w)) ref.set(q, [out[0], out[1], out[2], w]); }
  });
}
function color(it, m, nrm, U, V, S, slack) {
  for (const v of V) v.depth = depthMap(m, v.cam, v.mask);
  const o = [0, 0, 0], out = [0, 0, 0, 0], rim = ['table', 'chair', 'round'].includes(PRIOR[it.type]) ? 1.1 : 2.4; // how close to its outline a photo is still trusted
  // what one photo says about one spot: color and how much to trust it (0 = cannot see it)
  const ask = (v, x, y, z, a, b, c, grade) => {
    const k = v.cam, dx = k.e[0] - x, dy = k.e[1] - y, dz = k.e[2] - z, l = Math.hypot(dx, dy, dz), f = (a * dx + b * dy + c * dz) / l; if (f < .14 || !see(k, x, y, z, o)) return 0; const M = v.mask, X = (o[0] - M.x0) / M.q, Y = (o[1] - M.y0) / M.q; if (X < 1 || Y < 1 || X >= M.w - 1 || Y >= M.h - 1 || o[0] < 1 || o[1] < 1 || o[0] >= v.pic.w - 2 || o[1] >= v.pic.h - 2) return 0;
    const G = v.depth, near = G.D[Math.min(G.h - 1, Y >> 1) * G.w + Math.min(G.w - 1, X >> 1)]; if (o[2] > near + slack) return 0; const t = (Y | 0) * M.w + (X | 0), s = M.m[t]; if (s !== 1) return 0; const edge = clamp(Math.min(M.sd[t], M.in[t]) * M.q * o[2] / k.L / rim, 0, 1); if (edge < .5 || M.occ[t] * M.q * o[2] / k.L < 1.7) return 0;
    const px = v.pic.px, W = v.pic.w, ix = o[0] | 0, iy = o[1] | 0, fx = o[0] - ix, fy = o[1] - iy, q = (iy * W + ix) * 4; for (let ch = 0; ch < 3; ch++) { const e = (px[q + ch] * (1 - fx) + px[q + 4 + ch] * fx) * (1 - fy) + (px[q + W * 4 + ch] * (1 - fx) + px[q + W * 4 + 4 + ch] * fx) * fy; out[ch] = grade ? e * v.gain[ch] : e; }
    return f * f * edge * (k.L / o[2]) * (v.sharp || 1) / (1 + 4 * (v.off || 0)) / (1 + ((v.mis || 0) / 26) ** 2);
  };
  match(m, nrm, V, ask, out);
  // photos differ in brightness: match them where they see the same spots
  const n = m.p.length / 3, st = Math.max(1, Math.floor(n / 900)), seen = []; for (let q = 0; q < n; q += st) { const r = []; V.forEach((v, j) => { const w = ask(v, m.p[q * 3], m.p[q * 3 + 1], m.p[q * 3 + 2], nrm[q * 3], nrm[q * 3 + 1], nrm[q * 3 + 2]); if (w > 0 && out[0] + out[1] + out[2] > 24) r.push([j, w, ...out.map(e => Math.log(Math.max(4, e)))]); }); if (r.length > 1) seen.push(r); }
  const g = V.map(() => [0, 0, 0]); for (let r = 0; r < 12; r++) { const s = V.map(() => [0, 0, 0, 1]); for (const l of seen) for (let c = 0; c < 3; c++) { const a = l.reduce((t, e) => t + e[2 + c] + g[e[0]][c], 0) / l.length; for (const e of l) { s[e[0]][c] += a - e[2 + c] - g[e[0]][c]; if (!c) s[e[0]][3]++; } } g.forEach((e, j) => { for (let c = 0; c < 3; c++) e[c] = clamp(e[c] + s[j][c] / s[j][3], -.7, .7); }); }
  V.forEach((v, j) => { v.gain = g[j].map((e, c) => Math.exp(e) * (v.light?.[c] ?? 1)); });
  let least = 0, mid = 0; const to = [0, 0, 0]; const blend = (x, y, z, a, b, c, to) => { let W = 0, r = 0, h = 0, l = 0, best = 0; for (const v of V) { const w = ask(v, x, y, z, a, b, c, true); if (!w) continue; const e = w ** 5; best = Math.max(best, w); W += e; r += out[0] * e; h += out[1] * e; l += out[2] * e; } if (!W || best < least) return 0; to[0] = r / W; to[1] = h / W; to[2] = l / W; return best; };
  // a color for every corner of the mesh first; corners nobody saw take it from their neighbours. The far side often looks like the near side mirrored.
  { const l = [], t = [0, 0, 0]; for (let q = 0; q < n; q += 5) { const w = blend(m.p[q * 3], m.p[q * 3 + 1], m.p[q * 3 + 2], nrm[q * 3], nrm[q * 3 + 1], nrm[q * 3 + 2], t); if (w) l.push(w); } l.sort((a, b) => a - b); mid = l[l.length >> 1] || 0; least = mid * .1; } // a view far worse than usual for this piece is no better than a guess
  // the spot itself (> 0), or its mirror image when that was seen far better (< 0)
  const alt = [0, 0, 0], both = (x, y, z, a, b, c) => { const w = blend(x, y, z, a, b, c, to); if (w > mid * .4) return w; const u = blend(-x, y, z, -a, b, c, alt); if (u > w * 3) { to[0] = alt[0]; to[1] = alt[1]; to[2] = alt[2]; return -u; } return w; };
  const vc = new Float32Array(n * 3), has = new Uint8Array(n); let direct = 0; for (let q = 0; q < n; q++) { const a = q * 3; const w = both(m.p[a], m.p[a + 1], m.p[a + 2], nrm[a], nrm[a + 1], nrm[a + 2]); if (w > 0) direct++; if (w) { has[q] = 1; vc[a] = to[0]; vc[a + 1] = to[1]; vc[a + 2] = to[2]; } }
  if (direct < n * .2) return null; const known = has.slice(); for (let r = 0; r < 200; r++) { let left = 0; const s = new Float32Array(n * 4); for (let t = 0; t < m.i.length; t++) { const a = m.i[t], b = m.i[t % 3 === 2 ? t - 2 : t + 1]; for (const [x, y] of [[a, b], [b, a]]) if (!has[x] && has[y]) { s[x * 4 + 3]++; for (let c = 0; c < 3; c++) s[x * 4 + c] += vc[y * 3 + c]; } } for (let q = 0; q < n; q++) if (!has[q]) { if (s[q * 4 + 3]) { has[q] = 1; for (let c = 0; c < 3; c++) vc[q * 3 + c] = s[q * 4 + c] / s[q * 4 + 3] * .985; } else left++; } if (!left) break; }
  // spots nobody saw look like the nearest seen spots that face the same way
  const way = q => { const a = [nrm[q * 3], nrm[q * 3 + 1], nrm[q * 3 + 2]], b = a.map(Math.abs), k = b[0] >= b[1] && b[0] >= b[2] ? 0 : b[1] >= b[2] ? 1 : 2; return k * 2 + (a[k] < 0 ? 1 : 0); }, same = [[], [], [], [], [], []]; for (let q = 0; q < n; q++) if (known[q]) same[way(q)].push(q);
  for (const l of same) { const st = Math.ceil(l.length / 260); if (st > 1) l.splice(0, l.length, ...l.filter((_, i) => i % st === 0)); } for (let q = 0; q < n; q++) { if (known[q]) continue; const l = same[way(q)]; if (l.length < 25) continue; let W = 0; const c = [0, 0, 0]; for (const p of l) { const d = (m.p[q * 3] - m.p[p * 3]) ** 2 + (m.p[q * 3 + 1] - m.p[p * 3 + 1]) ** 2 + (m.p[q * 3 + 2] - m.p[p * 3 + 2]) ** 2, w = 1 / (d + 6) ** 2; W += w; for (let k = 0; k < 3; k++) c[k] += vc[p * 3 + k] * w; } for (let k = 0; k < 3; k++) vc[q * 3 + k] = c[k] / W; known[q] = 1; }
  for (let r = 0; r < 40; r++) { const s = new Float32Array(n * 4); for (let t = 0; t < m.i.length; t++) { const a = m.i[t], b = m.i[t % 3 === 2 ? t - 2 : t + 1]; for (const [x, y] of [[a, b], [b, a]]) if (!known[x]) { s[x * 4 + 3]++; for (let c = 0; c < 3; c++) s[x * 4 + c] += vc[y * 3 + c]; } } for (let q = 0; q < n; q++) if (s[q * 4 + 3]) for (let c = 0; c < 3; c++) vc[q * 3 + c] = s[q * 4 + c] / s[q * 4 + 3]; } // sides nobody saw: even them out
  const px = new Uint8ClampedArray(S * S * 4), { pos, nor, uv, idx, src } = U; let filled = 0;
  for (let t = 0; t < idx.length; t += 3) { const a = idx[t], b = idx[t + 1], e = idx[t + 2], ax = uv[a * 2] * S, ay = uv[a * 2 + 1] * S, bx = uv[b * 2] * S, by = uv[b * 2 + 1] * S, cx = uv[e * 2] * S, cy = uv[e * 2 + 1] * S, A = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(A) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 1)), x1 = Math.min(S - 1, Math.ceil(Math.max(ax, bx, cx) + 1)), y0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - 1)), y1 = Math.min(S - 1, Math.ceil(Math.max(ay, by, cy) + 1)), pad = 1.2 / Math.max(1, Math.sqrt(Math.abs(A)));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const X = x + .5, Y = y + .5; let u = ((bx - X) * (cy - Y) - (cx - X) * (by - Y)) / A, v = ((cx - X) * (ay - Y) - (ax - X) * (cy - Y)) / A, s = 1 - u - v; const inn = u >= 0 && v >= 0 && s >= 0, q = (y * S + x) * 4; if (!inn && (u < -pad || v < -pad || s < -pad || px[q + 3])) continue; if (inn && px[q + 3] === 255) continue;
      const L = (r, k) => r[a * 3 + k] * u + r[b * 3 + k] * v + r[e * 3 + k] * s; const P0 = L(pos, 0), P1 = L(pos, 1), P2 = L(pos, 2), N0 = L(nor, 0), N1 = L(nor, 1), N2 = L(nor, 2); const w = both(P0, P1, P2, N0, N1, N2);
      if (!w) for (let c = 0; c < 3; c++) to[c] = vc[src[a] * 3 + c] * u + vc[src[b] * 3 + c] * v + vc[src[e] * 3 + c] * s; px[q] = to[0]; px[q + 1] = to[1]; px[q + 2] = to[2]; px[q + 3] = inn ? 255 : 254; filled++; } }
  // the gaps between patches take the color beside them, so no seams show when the picture is shrunk
  for (let r = 0; r < 6; r++) { const add = []; for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) { const q = (y * S + x) * 4; if (px[q + 3]) continue; for (const d of [-4, 4, -S * 4, S * 4]) if (px[q + d + 3]) { add.push(q, q + d); break; } } for (let k = 0; k < add.length; k += 2) { for (let c = 0; c < 3; c++) px[add[k] + c] = px[add[k + 1] + c]; } for (let k = 0; k < add.length; k += 2) px[add[k] + 3] = 253; }
  const mean = [0, 0, 0]; for (let q = 0; q < n; q++) for (let c = 0; c < 3; c++) mean[c] += vc[q * 3 + c] / n; for (let q = 0; q < px.length; q += 4) { if (!px[q + 3]) { px[q] = mean[0]; px[q + 1] = mean[1]; px[q + 2] = mean[2]; } px[q + 3] = 255; }
  return { px, w: S, h: S, seen: direct / n, mean };
}
// How bright a photo is: its lightest parts should come out nearly white.
export function lightOf(pic) { const H = new Uint32Array(256), s = [0, 0, 0]; let n = 0; for (let i = 0; i < pic.px.length; i += 4 * 37) { const a = pic.px[i], b = pic.px[i + 1], c = pic.px[i + 2]; H[(a * 77 + b * 150 + c * 29) >> 8]++; s[0] += a; s[1] += b; s[2] += c; n++; } let c = 0, t = 255; while (t > 40 && (c += H[t]) < n * .06) t--; const g = clamp(232 / t, .85, 2.1), m = (s[0] + s[1] + s[2]) / 3; return s.map(v => g * clamp(m / Math.max(1, v), .85, 1.18) ** .5); }

// item: { type, x, y, w, d, h, r, spin }. Returns { pos, nor, uv, idx, tex, seen, solid, views } or { why } when the photos are not good enough.
// others: the pieces around it, { x0, y0, x1, y1, h } on the plan, so what stands in front is told apart from what stands behind.
export function build(it, views, { size = 0, others = [] } = {}) {
  it = { ...it, w: Math.max(4, it.w), d: Math.max(4, it.d), h: Math.max(3, it.h || 30) }; let V = []; const thin = ['table', 'chair', 'round'].includes(PRIOR[it.type]), F = frameOf(it), near = others.map(b => { const P = [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]].map(p => F.at(...p, 0)); const box = (e, up) => [Math.min(...P.map(p => p[0])) - e, Math.max(...P.map(p => p[0])) + e, 0, (b.h || 30) + up, Math.min(...P.map(p => p[2])) - e, Math.max(...P.map(p => p[2])) + e]; return Object.assign(box(2.5, b.h < 36 ? 12 : 2), { tight: box(0, 0), grp: OBJ_GROUP[b.type] }); });
  const all = views.map(v => ({ ...v, cam: camOf(it, v) })), mine = ownLabels(it, all, near); if (!mine.size) return { why: 'not recognized in the photos' };
  for (const v of all) { const { cam } = v, mask = maskOf(it, v, cam, near, mine); if (!mask || mask.fg < (thin ? .1 : .2) || mask.whole < .28) continue; V.push({ ...v, cam, mask, light: v.light || lightOf(v.pic) }); }
  if (V.length < 2) return { why: 'too few clear photos' };
  // keep the best, but from different sides
  const turn = v => Math.atan2(v.cam.e[0], v.cam.e[2]), good = v => v.mask.whole * Math.min(1, v.mask.fg * 1.4) * Math.sqrt(v.mask.area); V.sort((a, b) => good(b) - good(a)); const pick = []; for (const v of V) if (pick.length < 9 && pick.filter(o => Math.abs(Math.atan2(Math.sin(turn(o) - turn(v)), Math.cos(turn(o) - turn(v)))) < .12).length < 3) pick.push(v); V = pick; if (V.length < 2) return { why: 'too few clear photos' };
  // where a kind comes in two builds (a table on legs or on one foot), the build that agrees best with the photos wins
  const at0 = V.map(v => [v.cam.sx, v.cam.sy, v.cam.k]); let G = null; for (const p of priorsOf(it.type)) { V.forEach((v, i) => { [v.cam.sx, v.cam.sy, v.cam.k] = at0[i]; v.off = 0; }); const g = carve(it, V, p); g.cost = V.reduce((s, v) => s + Math.min(1, v.off || 0), 0) / V.length; g.cams = V.map(v => [v.cam.sx, v.cam.sy, v.cam.k, v.off]); if (!G || g.cost < G.cost) G = g; } V.forEach((v, i) => { [v.cam.sx, v.cam.sy, v.cam.k, v.off] = G.cams[i]; }); V = V.filter(v => !(v.off > (thin ? .8 : .45))); if (V.length < 2) return { why: 'the photos do not agree' }; if (G.solid < .03) return { why: 'nothing solid left' };
  const m = skin(it, G); if (m.i.length < 60) return { why: 'no surface' }; const nrm = normals(m.p, m.i), S = size || (Math.max(it.w, it.d, it.h) > 44 ? 1024 : 768), U = unfold(m, nrm, S); if (!U) return { why: 'could not unfold' };
  const tex = color(it, m, nrm, U, V, S, Math.max(G.cx, G.cy, G.cz) * 1.6); if (!tex) return { why: 'too little of it was seen' };
  return { pos: U.pos, nor: U.nor, uv: U.uv, idx: U.idx, tex, seen: tex.seen, solid: G.solid, views: V.length, off: V.reduce((s, v) => s + (v.off || 0), 0) / V.length, w: it.w, d: it.d, h: it.h };
}
