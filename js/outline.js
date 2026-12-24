// The room's true outline, whatever its shape: L, T or U shaped, angled walls, bay windows, alcoves.
// Works after the scan, on the floor plan (inches): floor seen clear, sight lines to every wall point, and the
// furniture found are inside; just past each wall point is outside. The region that holds the scan path is traced,
// straightened into walls (snapped square to the room where they nearly are), and each wall is set exactly on the
// wall points measured along it.
const G = 3;
export function outline(fit, things) {
  const f = fit.fit; if (!f) return null; const k = f.camH, s = Math.sin(f.th), c = Math.cos(f.th), d = f.d, M = 72;
  const PX = (x, y) => (x * c - y * s + d[3]) * k, PY = (x, y) => (d[0] - x * s - y * c) * k; // plan inches, as place() with W = (d1 + d3) * camH
  const x0 = -M, y0 = -M, nx = Math.ceil((f.W + 2 * M) / G), ny = Math.ceil((f.L + 2 * M) / G), N = nx * ny;
  const cell = (x, y) => { const i = Math.floor((x - x0) / G), j = Math.floor((y - y0) / G); return i >= 0 && j >= 0 && i < nx && j < ny ? j * nx + i : -1; };
  const In = new Float32Array(N), Out = new Float32Array(N), stamp = new Int32Array(N).fill(-1), path = new Uint8Array(N), wallPts = [];
  const line = (ax, ay, bx, by, a, b, fn) => { const L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(L / (G * .6))); for (let t = Math.floor(a * n); t <= b * n; t++) { const i = cell(ax + (bx - ax) * t / n, ay + (by - ay) * t / n); if (i >= 0) fn(i); } };
  fit.frames.forEach((fr, fi) => {
    const [ox, oy] = fr.pos, cx = PX(ox, oy), cy = PY(ox, oy), ci = cell(cx, cy); if (ci >= 0) path[ci] = 1;
    const once = (i, w) => { if (stamp[i] !== fi) { stamp[i] = fi; In[i] += w; } };
    for (const [a1, g0, g1, a0] of fr.free) { const a = (a0 + a1) / 2, sa = Math.sin(a), ca = Math.cos(a); line(PX(ox + g0 * sa, oy + g0 * ca), PY(ox + g0 * sa, oy + g0 * ca), PX(ox + g1 * sa, oy + g1 * ca), PY(ox + g1 * sa, oy + g1 * ca), 0, .97, i => once(i, 1)); }
    for (const p of fr.pts) {
      const w = p.top ? .5 : 1, wx = ox + p.x, wy = oy + p.y; if (fit.past2(wx, wy)) continue; const X = PX(wx, wy), Y = PY(wx, wy), L = Math.hypot(X - cx, Y - cy); if (L < 6) continue; wallPts.push([X, Y, w]);
      line(cx, cy, X, Y, 0, p.top ? .85 : .96, i => once(i, .6 * w)); // the sight line to a wall crosses the room
      // just past a wall's foot is outside (the tops of walls are placed less exactly, so they only open up the room)
      if (!p.top) { const ux = (X - cx) / L, uy = (Y - cy) / L, far = 2 * (f.W + f.L); line(X + ux * 4, Y + uy * 4, X + ux * 16, Y + uy * 16, 0, 1, i => { Out[i] += w; }); line(X + ux * 17, Y + uy * 17, X + ux * far, Y + uy * far, 0, 1, i => { Out[i] += .5 * w; }); }
      else if (fit.upSure) { const ux = (X - cx) / L, uy = (Y - cy) / L, far = 2 * (f.W + f.L); line(X + ux * 12, Y + uy * 12, X + ux * far, Y + uy * far, 0, 1, i => { Out[i] += .3; }); }
    }
  });
  for (const it of things?.items || []) { const hw = (it.r % 2 ? it.d : it.w) / 2, hd = (it.r % 2 ? it.w : it.d) / 2; for (let y = it.y - hd + 1; y < it.y + hd; y += G) for (let x = it.x - hw + 1; x < it.x + hw; x += G) { const i = cell(x, y); if (i >= 0) In[i] += 2; } }
  for (const q of things?.clutter || []) for (let y = q.y0 + 1; y < q.y1; y += G) for (let x = q.x0 + 1; x < q.x1; x += G) { const i = cell(x, y); if (i >= 0) In[i] += 1; }
  if (wallPts.length < 60) return null;
  // seen inside, seen beyond a wall, or neither: then the rectangle fitted to all the walls decides
  const box = i => { const x = x0 + (i % nx + .5) * G, y = y0 + (Math.floor(i / nx) + .5) * G; return x > 0 && y > 0 && x < f.W && y < f.L; };
  let m = new Uint8Array(N); for (let i = 0; i < N; i++) m[i] = path[i] || (In[i] >= .9 && In[i] > Out[i] * 1.2) || (!(Out[i] >= 1 && Out[i] > In[i]) && box(i)) ? 1 : 0;
  if (fit.closed.length) for (let i = 0; i < N; i++) { const R = (x0 + (i % nx + .5) * G) / k - d[3], P = d[0] - (y0 + (Math.floor(i / nx) + .5) * G) / k, x = R * c + P * s, y = P * c - R * s; for (const l of fit.closed) if (x * Math.sin(l.az) + y * Math.cos(l.az) > l.at + .05) m[i] = 0; }
  m = erode(dilate(m, nx, ny, 2), nx, ny, 2); // close small gaps (under furniture, between views)
  m = fillHoles(m, nx, ny);
  // cut away anything joined to the room only by a narrow neck: floor seen through a doorway, into the next room
  const R = 7, core = erode(m, nx, ny, R), lab = label(core, nx, ny); let best = 0, votes = new Map(); for (let i = 0; i < N; i++) if (path[i] && lab[i]) votes.set(lab[i], (votes.get(lab[i]) || 0) + 1);
  if (votes.size) best = [...votes].sort((a, b) => b[1] - a[1])[0][0]; else { const sizes = new Map(); for (const v of lab) if (v) sizes.set(v, (sizes.get(v) || 0) + 1); best = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] || 0; }
  if (best) { const keep = new Uint8Array(N); for (let i = 0; i < N; i++) keep[i] = lab[i] === best ? 1 : 0; const back = dilate(keep, nx, ny, R + 1); for (let i = 0; i < N; i++) m[i] = m[i] && back[i] ? 1 : 0; }
  const loop = trace(m, nx, ny); if (!loop || loop.length < 8) return null;
  let poly = simplify(loop.map(([i, j]) => [x0 + i * G, y0 + j * G]), 4.5);
  poly = straighten(poly, wallPts); if (!poly || poly.length < 3) return null;
  const A = area(poly), rect = f.W * f.L; if (A < rect * .35 || A > rect * 1.8 || !simple(poly)) return null;
  const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]), mx = Math.min(...xs), my = Math.min(...ys), W = Math.round(Math.max(...xs) - mx), L = Math.round(Math.max(...ys) - my);
  poly = poly.map(([x, y]) => [Math.round((x - mx) * 2) / 2, Math.round((y - my) * 2) / 2]);
  return { poly, W, L, dx: mx, dy: my, rect: isRect(poly, W, L) || area(poly) > .94 * W * L }; // nearly the whole box: a rectangle, as fitted
}
const dilate = (m, nx, ny, r) => morph(m, nx, ny, r, 1), erode = (m, nx, ny, r) => morph(m, nx, ny, r, 0);
function morph(m, nx, ny, r, grow) { // square neighbourhood, done as two passes
  const run = (src, dx, dy) => { const o = new Uint8Array(src.length); for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { let v = grow ? 0 : 1; for (let t = -r; t <= r && (grow ? !v : v); t++) { const X = x + t * dx, Y = y + t * dy; const s = X < 0 || Y < 0 || X >= nx || Y >= ny ? 0 : src[Y * nx + X]; if (grow) v = v || s; else v = v && s; } o[y * nx + x] = v ? 1 : 0; } return o; };
  return run(run(m, 1, 0), 0, 1);
}
function fillHoles(m, nx, ny) { // anything the outside cannot reach is inside
  const out = new Uint8Array(m.length), q = []; const push = i => { if (!m[i] && !out[i]) { out[i] = 1; q.push(i); } };
  for (let x = 0; x < nx; x++) { push(x); push((ny - 1) * nx + x); } for (let y = 0; y < ny; y++) { push(y * nx); push(y * nx + nx - 1); }
  for (let h = 0; h < q.length; h++) { const i = q[h], x = i % nx; if (x > 0) push(i - 1); if (x < nx - 1) push(i + 1); if (i >= nx) push(i - nx); if (i + nx < m.length) push(i + nx); }
  return out.map(v => v ? 0 : 1);
}
function label(m, nx, ny) { const l = new Int32Array(m.length); let n = 0; for (let i = 0; i < m.length; i++) { if (!m[i] || l[i]) continue; l[i] = ++n; const q = [i]; for (let h = 0; h < q.length; h++) { const j = q[h], x = j % nx; for (const t of [x > 0 ? j - 1 : -1, x < nx - 1 ? j + 1 : -1, j - nx, j + nx]) if (t >= 0 && t < m.length && m[t] && !l[t]) { l[t] = n; q.push(t); } } } return l; }
const trace = (m, nx, ny) => longest(m, nx, ny);
// Boundary loops by walking inside-cell edges; the longest is the outside of the room.
function longest(m, nx, ny) {
  const at = (x, y) => x >= 0 && y >= 0 && x < nx && y < ny && m[y * nx + x] === 1, out = new Map(), K = (x, y) => y * (nx + 2) + x;
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { if (!at(x, y)) continue;
    if (!at(x, y - 1)) add(out, K(x, y), [x + 1, y]); if (!at(x + 1, y)) add(out, K(x + 1, y), [x + 1, y + 1]); if (!at(x, y + 1)) add(out, K(x + 1, y + 1), [x, y + 1]); if (!at(x - 1, y)) add(out, K(x, y + 1), [x, y]); }
  let best = null; const used = new Set();
  for (const [k0, list] of out) for (const first of list) {
    const id = k0 + ':' + first; if (used.has(id)) continue; const loop = []; let k = k0, nxt = first, guard = 0;
    while (guard++ < 200000) { used.add(k + ':' + nxt); const x = k % (nx + 2), y = Math.floor(k / (nx + 2)); loop.push([x, y]); k = K(nxt[0], nxt[1]); const opts = out.get(k); if (!opts) break; nxt = opts.find(o => !used.has(k + ':' + o)) || null; if (!nxt) break; if (k === k0) break; }
    if (!best || loop.length > best.length) best = loop;
  }
  return best;
}
function add(map, k, v) { const a = map.get(k); if (a) a.push(v); else map.set(k, [v]); }
function simplify(pts, tol) { // Douglas–Peucker on a closed loop
  const far = (a, b, lo, hi) => { let w = -1, wi = -1; for (let i = lo + 1; i < hi; i++) { const e = segDist(pts[i], a, b); if (e > w) { w = e; wi = i; } } return [w, wi]; };
  const rec = (lo, hi, out) => { const [w, wi] = far(pts[lo], pts[hi], lo, hi); if (w > tol) { rec(lo, wi, out); rec(wi, hi, out); } else out.push(pts[lo]); };
  let a = 0, b = 0, best = 0; for (let i = 0; i < pts.length; i++) { const dd = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]); if (dd > best) { best = dd; b = i; } }
  const out = []; rec(a, b, out); const rest = pts.slice(b).concat([pts[0]]), o2 = []; const save = pts; pts = rest; rec(0, rest.length - 1, o2); pts = save; return out.concat(o2);
}
function segDist(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); }
// Each side becomes a wall: square to the room if within 10 degrees (45 degrees if within 7), set on the wall points
// measured along it; short wiggles go; neighbouring walls meet at their corner.
function straighten(poly, pts) {
  let walls = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 1) continue; let ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const q90 = Math.round(ang / (Math.PI / 2)) * Math.PI / 2, q45 = Math.round(ang / (Math.PI / 4)) * Math.PI / 4;
    if (Math.abs(ang - q90) < 10 * Math.PI / 180) ang = q90; else if (Math.abs(ang - q45) < 7 * Math.PI / 180) ang = q45;
    const nx = -Math.sin(ang), ny = Math.cos(ang), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let off = mid[0] * nx + mid[1] * ny;
    const tx = Math.cos(ang), ty = Math.sin(ang), t0 = Math.min(a[0] * tx + a[1] * ty, b[0] * tx + b[1] * ty) - 6, t1 = Math.max(a[0] * tx + a[1] * ty, b[0] * tx + b[1] * ty) + 6, near = [];
    for (const [x, y, w] of pts) { const t = x * tx + y * ty, e = x * nx + y * ny - off; if (t > t0 && t < t1 && Math.abs(e) < 10) near.push([e, w]); }
    if (near.length >= 4) { near.sort((p, q) => p[0] - q[0]); let tot = 0; for (const p of near) tot += p[1]; let acc = 0; for (const p of near) { acc += p[1]; if (acc >= tot / 2) { off += p[0]; break; } } }
    walls.push({ ang, nx, ny, off, len, v: a });
  }
  for (let pass = 0; pass < 6 && walls.length > 3; pass++) { // drop short wiggles; merge neighbours that ended up in line
    let changed = false;
    for (let i = 0; i < walls.length && walls.length > 3; i++) { const w = walls[i], n = walls[(i + 1) % walls.length];
      if (Math.abs(Math.sin(w.ang - n.ang)) < .02 && Math.cos(w.ang - n.ang) > 0 && Math.abs(w.off - n.off) < 5) { w.off = (w.off * w.len + n.off * n.len) / (w.len + n.len); w.len += n.len; walls.splice((i + 1) % walls.length, 1); changed = true; continue; }
      if (w.len < 12) { walls.splice(i, 1); changed = true; } }
    if (!changed) break;
  }
  const out = [], on = (w, p) => { const e = p[0] * w.nx + p[1] * w.ny - w.off; return [p[0] - e * w.nx, p[1] - e * w.ny]; };
  for (let i = 0; i < walls.length; i++) { const a = walls[(i + walls.length - 1) % walls.length], b = walls[i], det = a.nx * b.ny - a.ny * b.nx;
    if (Math.abs(det) < .05) { out.push(on(a, b.v), on(b, b.v)); continue; } // walls in line with a step between: join them square
    out.push([(a.off * b.ny - b.off * a.ny) / det, (b.off * a.nx - a.off * b.nx) / det]); }
  return out.filter((p, i) => Math.hypot(p[0] - out[(i + 1) % out.length][0], p[1] - out[(i + 1) % out.length][1]) > .5);
}
function area(p) { let a = 0; for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; a += x1 * y2 - x2 * y1; } return Math.abs(a) / 2; }
function simple(p) { const n = p.length; for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; if (cross(p[i], p[(i + 1) % n], p[j], p[(j + 1) % n])) return false; } return true; }
function cross(a, b, c, d) { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; }
const isRect = (p, W, L) => p.length === 4 && p.every(([x, y]) => (x < 1 || x > W - 1) && (y < 1 || y > L - 1));
// Inside the outline?
export function inside(poly, x, y) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
// The parts of the bounding box outside the outline, as rectangles, for the layout engine.
export function outsideRects(poly, W, L, step = 2) {
  const rows = []; for (let y = 0; y < L; y += step) { const runs = []; let s = -1; for (let x = 0; x <= W; x += step) { const out = x < W && !inside(poly, x + step / 2, y + step / 2); if (out && s < 0) s = x; if (!out && s >= 0) { runs.push([s, Math.min(W, x)]); s = -1; } } rows.push(runs); }
  const open = [], done = [];
  rows.forEach((runs, r) => { const y = r * step; for (const o of open) o.hit = false; for (const [a, b] of runs) { const o = open.find(q => q.x0 === a && q.x1 === b && !q.hit); if (o) { o.y1 = Math.min(L, y + step); o.hit = true; } else open.push({ x0: a, x1: b, y0: y, y1: Math.min(L, y + step), hit: true }); } for (let i = open.length - 1; i >= 0; i--) if (!open[i].hit) done.push(open.splice(i, 1)[0]); });
  return done.concat(open).filter(q => (q.x1 - q.x0) * (q.y1 - q.y0) >= 12).map(({ hit, ...q }) => ({ ...q, auto: true }));
}
