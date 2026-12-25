// Follows the phone's own movement from the video. The gyroscope already knows how the phone turned, so any shift of
// fixed points that turning does not explain must come from moving, and nearby points shift more than far ones.
// Distances are in multiples of the phone's height, like the rest of the scanner. The same sums also reveal the lens.
export const cam = { f: .76 }; // focal length as a share of the picture's long side. Refined during every scan.
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// What is known about a hand-held phone before looking at the picture, in phone heights, radians and video frames (.1 s).
export const PRIOR = { still: .02, pace: .025, arm: .2, rot: .004, px: 1, dep: .12, cut: 1.2, trust: 1.5 };
const DOUBT = .03, N = 5, R = 8; // patch half-size and search reach, in pixels
export function ray(pose, x, y, w, h, f = cam.f) { const F = f * Math.max(w, h), u = (x - w / 2) / F, v = (h / 2 - y) / F; return add(add(pose.fwd, pose.right, u), pose.up, v); }
function pix(pose, d, w, h, f = cam.f) { const z = dot(d, pose.fwd); if (z < .05) return null; const F = f * Math.max(w, h); return [w / 2 + F * dot(d, pose.right) / z, h / 2 - F * dot(d, pose.up) / z]; }
// Symmetric solve by Gauss-Jordan; returns [solution, inverse].
export function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, ...b.map((_, j) => +(i === j)), b[i]]);
  for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j; [M[i], M[p]] = [M[p], M[i]]; const d = M[i][i] || 1e-12; for (let k = i; k <= 2 * n; k++) M[i][k] /= d; for (let j = 0; j < n; j++) if (j !== i && M[j][i]) { const q = M[j][i]; for (let k = i; k <= 2 * n; k++) M[j][k] -= q * M[i][k]; } }
  return [M.map(r => r[2 * n]), M.map(r => r.slice(n, 2 * n))];
}
// The most trackable spot in each tile of the picture: a corner if there is one, otherwise a clear edge, which can
// still be followed across its own direction.
function corners(g, w, h) {
  const out = [], T = Math.round(w / 11), B = N + 4;
  for (let ty = B; ty < h - B; ty += T) for (let tx = B; tx < w - B; tx += T) {
    let best = 10, at, be = 60, ed; for (let y = ty; y < Math.min(h - B, ty + T); y += 3) for (let x = tx; x < Math.min(w - B, tx + T); x += 3) {
      let a = 0, b = 0, c = 0; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const k = (y + j) * w + x + i, dx = g[k + 1] - g[k - 1], dy = g[k + w] - g[k - w]; a += dx * dx; b += dx * dy; c += dy * dy; }
      const e = ((a + c) - Math.sqrt((a - c) ** 2 + 4 * b * b)) / 98; if (e > best) { best = e; at = [x, y]; }
      const g2 = (a + c) / 49 - e; if (g2 > be) { const t = .5 * Math.atan2(2 * b, a - c); be = g2; ed = [x, y, Math.cos(t), Math.sin(t)]; }
    }
    if (at || ed) out.push(at || ed);
  }
  return out;
}
function patch(g, w, x, y) { const p = new Float32Array((2 * N + 1) ** 2); let m = 0, k = 0; for (let j = -N; j <= N; j++) for (let i = -N; i <= N; i++) m += p[k++] = g[(y + j) * w + x + i]; m /= k; let s = 0; for (let i = 0; i < k; i++) { p[i] -= m; s += p[i] * p[i]; } s = Math.sqrt(s) || 1; for (let i = 0; i < k; i++) p[i] /= s; return p; }
function match(g, w, p, x, y) { let s = 0, q = 0, c = 0, k = 0; for (let j = -N; j <= N; j++) { let o = (y + j) * w + x - N; for (let i = -N; i <= N; i++) { const v = g[o++]; s += v; q += v * v; c += v * p[k++]; } } const d = q - s * s / k; return d > 1 ? c / Math.sqrt(d) : -1; }

// A light blur steadies matching against camera noise.
export function soften(g, w, h) {
  const t = new Float32Array(w * h), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; t[i] = (g[i - (x > 0)] + 2 * g[i] + g[i + (x < w - 1)]) / 4; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; o[i] = (t[y > 0 ? i - w : i] + 2 * t[i] + t[y < h - 1 ? i + w : i]) / 4; }
  return o;
}
export class Path {
  constructor(known) { this.key = null; this.info = known ? 1 / .035 ** 2 : 1 / .05 ** 2; this.sum = cam.f * this.info; }
  // Begin following a fresh set of points. Returns the key view; its depth() is filled in when the measurement comes back.
  begin(raw, w, h, pose) { const g = soften(raw, w, h); this.key = { pose, w, h, depth: null, pts: corners(g, w, h).map(([x, y, ex, ey]) => ({ x, y, n: ex === undefined ? null : [ex, ey], t: patch(g, w, x, y), cx: x, cy: y, vx: 0, vy: 0, on: true })) }; this.last = pose; return this.key; }
  // Find the points again in a new frame, then return a record of where everything was.
  step(raw, w, h, pose) {
    const K = this.key; if (!K) return null; const g = soften(raw, w, h); const B = N + 2;
    for (const p of K.pts) {
      if (!p.on) continue; const q = pix(pose, ray(this.last, p.cx, p.cy, w, h), w, h); if (!q) { p.on = false; continue; }
      const px = Math.round(q[0] + p.vx), py = Math.round(q[1] + p.vy); if (px < B + 2 || py < B + 2 || px >= w - B - 2 || py >= h - B - 2) { p.on = false; continue; }
      const x1 = Math.max(B - px, -R), x2 = Math.min(w - 1 - B - px, R), y1 = Math.max(B - py, -R), y2 = Math.min(h - 1 - B - py, R);
      if (p.n) { // edge: look only across it
        const S = []; let m = -1, at = 0; for (let k = -R; k <= R; k++) { const ix = Math.round(q[0] + p.vx + k * p.n[0]), iy = Math.round(q[1] + p.vy + k * p.n[1]); if (ix < B || iy < B || ix >= w - B || iy >= h - B) { S.push([0, -1]); continue; } const v = match(g, w, p.t, ix, iy); S.push([(ix - q[0]) * p.n[0] + (iy - q[1]) * p.n[1], v]); if (v - .0016 * k * k > m) { m = v - .0016 * k * k; at = k + R; } }
        if (S[at][1] < .78) { p.bad = (p.bad || 0) + 1; if (p.bad > 2) p.on = false; p.cx = q[0] + p.vx; p.cy = q[1] + p.vy; p.ok = false; continue; }
        let a = 0, b = 0; for (let k = Math.max(0, at - 2); k <= Math.min(2 * R, at + 2); k++) { const v = Math.max(0, S[k][1] - S[at][1] + .12) ** 2; a += v * S[k][0]; b += v; } const d = a / b; p.nx = q[0] + d * p.n[0]; p.ny = q[1] + d * p.n[1]; p.ex = p.nx - q[0]; p.ey = p.ny - q[1]; p.ok = true; p.bad = 0; continue;
      }
      let s = -1, bx = 0, by = 0; const S = []; for (let j = y1; j <= y2; j += 2) for (let i = x1; i <= x2; i += 2) { const m = match(g, w, p.t, px + i, py + j), v = m - .0016 * (i * i + j * j); S.push(px + i, py + j, m); if (v > s) { s = v; bx = px + i; by = py + j; } }
      const x0 = bx, y0 = by; s = match(g, w, p.t, bx, by); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if ((i || j) && x0 + i >= B && y0 + j >= B && x0 + i < w - B && y0 + j < h - B) { const v = match(g, w, p.t, x0 + i, y0 + j); if (v > s) { s = v; bx = x0 + i; by = y0 + j; } }
      if (s < .72) { p.bad = (p.bad || 0) + 1; if (p.bad > 2) p.on = false; p.cx = q[0] + p.vx; p.cy = q[1] + p.vy; p.ok = false; continue; }
      const sub = (a, b, c) => { const d = a - 2 * b + c; return d < -1e-6 ? Math.max(-.5, Math.min(.5, .5 * (a - c) / d)) : 0; };
      const fx = bx + sub(match(g, w, p.t, bx - 1, by), s, match(g, w, p.t, bx + 1, by)), fy = by + sub(match(g, w, p.t, bx, by - 1), s, match(g, w, p.t, bx, by + 1));
      // how sharply this spot was pinned down: other places that look nearly as good, in any direction, count as doubt
      let xx = 0, xy = 0, yy = 0, t = 1; for (let k = 0; k < S.length; k += 3) if (S[k + 2] > s - .3) { const a = S[k] - fx, b = S[k + 1] - fy, m = 4 * Math.exp((S[k + 2] - s) / DOUBT); t += m; xx += m * a * a; xy += m * a * b; yy += m * b * b; } p.c = [xx / t, xy / t, yy / t];
      p.nx = fx; p.ny = fy; p.ex = fx - q[0]; p.ey = fy - q[1]; p.ok = true; p.bad = 0;
    }
    // A point that jumps differently from its neighbours has latched on to a look-alike.
    const A = K.pts.filter(p => p.on && p.ok), md = a => a.sort((x, y) => x - y)[a.length >> 1];
    for (const p of A) { const nb = A.filter(o => o !== p).map(o => [(o.nx - p.nx) ** 2 + (o.ny - p.ny) ** 2, o]).sort((a, b) => a[0] - b[0]).slice(0, 10).map(o => o[1]); const c = nb.filter(o => !o.n); if (p.n) { if (c.length > 3 && Math.abs((p.ex - md(c.map(o => o.ex))) * p.n[0] + (p.ey - md(c.map(o => o.ey))) * p.n[1]) > 4) p.wild = true; } else if (c.length > 3 && Math.hypot(p.ex - md(c.map(o => o.ex)), p.ey - md(c.map(o => o.ey))) > 3.5) p.wild = true; }
    for (const p of A) { if (p.wild) { p.on = false; continue; } p.vx = .6 * p.ex + .4 * p.vx; p.vy = .6 * p.ey + .4 * p.vy; p.cx = p.nx; p.cy = p.ny; }
    this.last = pose; return { key: K, pose, pts: K.pts.filter(p => p.on && p.ok).map(p => [p.x, p.y, p.cx, p.cy, p.n, p.n ? null : p.c]) };
  }
  // Two views taken far apart in time that look the same way: how far apart was the phone? Each view needs its kept
  // picture (img), pose and depth. The whole picture may have shifted a long way, so a rough shift is found first.
  static match(a, b) {
    if (!a.img || !b.img || !a.depth || a.w !== b.w || a.h !== b.h) return null; const { w, h } = a, P = new Path(true), K = P.begin(a.img, w, h, a.pose); K.depth = a.depth;
    const some = K.pts.filter((p, i) => i % Math.max(1, Math.floor(K.pts.length / 24)) === 0), g = soften(b.img, w, h), at = some.map(p => pix(b.pose, ray(a.pose, p.x, p.y, w, h), w, h)); let best = -1, bx = 0, by = 0;
    for (let dy = -48; dy <= 48; dy += 4) for (let dx = -56; dx <= 56; dx += 4) {
      let s = 0, n = 0; some.forEach((p, i) => { const q = at[i]; if (!q) return; const x = Math.round(q[0]) + dx, y = Math.round(q[1]) + dy; if (x < N || y < N || x >= w - N || y >= h - N) return; s += Math.max(0, match(g, w, p.t, x, y)); n++; });
      if (n >= 8 && n >= some.length * .4 && s / n > best) { best = s / n; bx = dx; by = dy; }
    }
    if (best < .5) return null; for (const p of K.pts) { p.vx = bx; p.vy = by; }
    const rec = P.step(b.img, w, h, b.pose); if (!rec || rec.pts.length < 20) return null; const m = Path.moved(rec);
    return m && m.n >= 20 && m.n >= .5 * rec.pts.length && Math.hypot(m.t[0], m.t[1]) < .8 ? m : null;
  }
  // A key view taken between measurements borrows depth from the one before it.
  static borrow(key) { const b = key.before, up = b?.key; if (!up?.depth) return null; const { w, h } = key; return (x, y) => { const q = pix(up.pose, ray(key.pose, x * w, y * h, w, h), w, h); return q && q[0] > 1 && q[1] > 1 && q[0] < w - 2 && q[1] < h - 2 ? up.depth(q[0] / w, q[1] / h) : 0; }; }
  get alive() { const p = this.key?.pts; return p?.length ? p.filter(q => q.on).length / p.length : 0; }
  // Before looking at the picture: the phone swings round the person as it turns, and a person covers limited ground per frame.
  static prior(rec) {
    const a = rec.key.pose.fwd, b = rec.pose.fwd, far = rec.dt === undefined, dt = far ? 30 : rec.dt, h0 = Math.atan2(a[0], a[1]), h1 = Math.atan2(b[0], b[1]), arm = far ? 0 : PRIOR.arm;
    return { x: arm * (Math.sin(h1) - Math.sin(h0)), y: arm * (Math.cos(h1) - Math.cos(h0)), sd: PRIOR.still + PRIOR.pace * dt, up: .015 + .004 * dt };
  }
  // Nothing to go on in the picture: just that, with its honest doubt.
  static guess(rec) { if (rec.dt === undefined) return null; const G = Path.prior(rec); return { t: [G.x, G.y, 0], C: [G.sd ** 2, 0, G.sd ** 2], s: G.sd, n: 0 }; }
  // How far the phone has moved since the key view: { t: [x, y, z], C: [xx, xy, yy], s, n }. C is how unsure the
  // movement is in each floor direction (covariance): points on one flat wall say a lot about sideways
  // movement and little about the rest, and the room fit needs to know which. rec.dt: video frames since the key view.
  static moved(rec, learn) {
    const K = rec.key, { w, h } = K;
    // no distances known at all: how far the phone moved cannot be told from the picture, whatever the room's size
    if (!K.depth) return Path.guess(rec);
    const P = rec.pts.map(([x, y, u, v, n, c]) => { const i = K.depth(x / w, y / h); return i > .08 && i < 5 ? { x, y, i, u, v, n, c } : null; }).filter(Boolean);
    if (P.length < 5) return Path.guess(rec);
    const G = Path.prior(rec), M = [G.x, G.y, 0, 0, 0, 0, 0], A = [...M], prior = [G.sd, G.sd, G.up, PRIOR.rot, PRIOR.rot, PRIOR.rot, .07];
    const err = (q, a) => {
      const f = cam.f * (1 + a[6]), r = ray(K.pose, q.x, q.y, w, h, f), d = [r[0] - a[0] * q.i, r[1] - a[1] * q.i, r[2] - a[2] * q.i], c = cross([a[3], a[4], a[5]], d), o = pix(rec.pose, add(d, c), w, h, f); if (!o) return [9, 9]; const x = o[0] - q.u, y = o[1] - q.v; return q.n ? [x * q.n[0] + y * q.n[1], 0] : [x, y]; };
    let inv, H; const E0 = P.map(q => Math.hypot(...err(q, A))).sort((a, b) => a - b)[P.length >> 1];
    for (let it = 0; it < 10; it++) { // start forgiving, then tighten, so wrong matches drop out
      H = A.map((_, i) => A.map((_, j) => i === j ? 1 / prior[i] ** 2 : 0)); const g = A.map((v, i) => -(v - M[i]) / prior[i] ** 2);
      for (const q of P) {
        const e = err(q, A), sd2 = PRIOR.px ** 2 + (PRIOR.dep * Math.hypot(A[0], A[1]) * q.i * cam.f * h) ** 2, [a, b, c] = q.c || [0, 0, 0], X = a + sd2, Y = c + sd2, D = X * Y - b * b, wx = Y / D, wy = X / D, wz = -b / D;
        const n = Math.sqrt((wx * e[0] * e[0] + 2 * wz * e[0] * e[1] + wy * e[1] * e[1]) * sd2), cut = Math.max(PRIOR.cut, E0 * 1.5 * .6 ** it), wt = 1 / (1 + (n / cut) ** 2) ** 2, J = A.map((_, i) => { const a = [...A]; a[i] += 1e-4; const o = err(q, a); return [(o[0] - e[0]) / 1e-4, (o[1] - e[1]) / 1e-4]; });
        for (let i = 0; i < 7; i++) { const u = wt * (wx * J[i][0] + wz * J[i][1]), v = wt * (wz * J[i][0] + wy * J[i][1]); g[i] -= u * e[0] + v * e[1]; for (let j = 0; j < 7; j++) H[i][j] += u * J[j][0] + v * J[j][1]; }
      }
      const [d, I] = solve(H, g); inv = I; for (let i = 0; i < 7; i++) A[i] += d[i];
    }
    const good = P.filter(q => Math.hypot(...err(q, A)) < 2.5).length;
    if (good >= 8 && good >= .35 * P.length) learn?.(A[6], inv[6][6]);
    // neighbouring points share their mistakes, so many points are worth less than their number
    const k = PRIOR.trust ** 2 * Math.max(1, P.length / Math.max(1, good) - .6) ** 2, xx = inv[0][0] * k + 4e-6, yy = inv[1][1] * k + 4e-6, xy = inv[0][1] * k;
    return { t: A.slice(0, 3), C: [xx, xy, yy], s: Math.sqrt(Math.max(xx, yy)), n: good };
  }
  // Combine lens readings from many pairs of views, so no single one matters much.
  lens = (d, v) => { const i = 1 - v / .07 ** 2; if (i < .35) return; const w = 1 / (v / i + .03 ** 2); const f = cam.f * (1 + Math.max(-.12, Math.min(.12, d))); this.info += w; this.sum += f * w; cam.f = Math.max(.6, Math.min(.95, this.sum / this.info)); };
}
