// Changing a room by hand: moving a wall or a corner, typing a wall's length. Everything that stands against a wall goes
// with it. Works on rectangles, rooms with corners cut out, and any outline. Plan inches; the plan always starts at 0, 0.
import { ringOf, edgesOf, openingsOf } from './ring.js';
import { rect, keepIn } from './engine.js';
import { outsideRects } from './outline.js';
const near = (a, b) => Math.abs(a - b) < .6, LEAST = 24;

function slide(r, dx, dy) { // the whole plan, when a wall on the left or at the top moves
  if (!dx && !dy) return; for (const i of r.items) { i.x += dx; i.y += dy; } for (const c of r.clutter || []) { c.x0 += dx; c.x1 += dx; c.y0 += dy; c.y1 += dy; }
  for (const o of [...r.doors || [], ...r.windows || []]) { o.pos += o.wall % 2 ? dy : dx; if (o.at) { o.at.x += dx; o.at.y += dy; } }
  for (const c of r.cuts || []) { c.x0 += dx; c.x1 += dx; c.y0 += dy; c.y1 += dy; } if (r.poly) r.poly = r.poly.map(([x, y]) => [x + dx, y + dy]); r.org = [(r.org?.[0] || 0) + dx, (r.org?.[1] || 0) + dy];
}
// Moves wall i outward by `out` inches (inward when negative). Returns how far the plan's zero point shifted, [dx, dy].
export function moveEdge(r, i, out) {
  const E = edgesOf(r), e = E[i]; if (!e || !out || !Number.isFinite(out)) return [0, 0]; const [nx, ny] = e.n, before = r.org || [0, 0], ux = (e.b[0] - e.a[0]) / e.len, uy = (e.b[1] - e.a[1]) / e.len;
  const depth = Math.max(...ringOf(r).map(p => (p[0] - e.a[0]) * nx + (p[1] - e.a[1]) * ny)); out = Math.max(out, LEAST - depth); if (!r.poly) out = Math.min(out, 1200 - (Math.abs(nx) > .5 ? r.W : r.L));
  const follow = r.items.filter(q => { const b = rect(q), c = [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]], g = Math.min(...c.map(p => (p[0] - e.a[0]) * nx + (p[1] - e.a[1]) * ny)), t = (q.x - e.a[0]) * ux + (q.y - e.a[1]) * uy; return g > -6 && g < 3.5 && t > 0 && t < e.len; }), on = openingsOf(r, E), D = r.doors || [], ops = [...D, ...r.windows || []].filter((o, k) => on[k]?.edge === i && o.at);
  const mx = -nx * out, my = -ny * out; for (const q of follow) { q.x += mx; q.y += my; } for (const o of ops) { o.at.x += mx; o.at.y += my; if (o.wall % 2 ? Math.abs(ny) > .5 : Math.abs(nx) > .5) o.pos += o.wall % 2 ? my : mx; }
  if (r.poly) {
    const P = ringOf(r), n = P.length, k = P.findIndex((p, j) => near(p[0], e.a[0]) && near(p[1], e.a[1]) && near(P[(j + 1) % n][0], e.b[0]) && near(P[(j + 1) % n][1], e.b[1])); if (k < 0) return [0, 0];
    const meet = (q, w) => { const vx = q[0] - w[0], vy = q[1] - w[1], den = vx * nx + vy * ny; if (Math.abs(den) < .17 * Math.hypot(vx, vy)) return [q[0] + mx, q[1] + my]; const t = -out / den; return [q[0] + vx * t, q[1] + vy * t]; };
    const a = meet(P[k], P[(k + n - 1) % n]), b = meet(P[(k + 1) % n], P[(k + 2) % n]); r.poly = P.map((p, j) => j === k ? a : j === (k + 1) % n ? b : p); fresh(r);
  } else {
    const v = Math.abs(nx) > .5, c = v ? e.a[0] : e.a[1], far = v ? r.W : r.L, d = v ? mx : my, [p, q, s, t] = v ? ['x0', 'x1', 'y0', 'y1'] : ['y0', 'y1', 'x0', 'x1'], lo = v ? Math.min(e.a[1], e.b[1]) : Math.min(e.a[0], e.b[0]), hi = v ? Math.max(e.a[1], e.b[1]) : Math.max(e.a[0], e.b[0]);
    const box = near(c, 0) || near(c, far); if (box) { for (const w of r.cuts || []) if (near(w[q], far) && !near(c, 0)) w[q] += d; if (near(c, 0)) { const z = (r.cuts || []).filter(w => near(w[p], 0)); slide(r, v ? -d : 0, v ? 0 : -d); for (const w of z) w[p] = 0; } r[v ? 'W' : 'L'] = far + out; }
    else for (const w of r.cuts || []) if (w[t] > lo + 1 && w[s] < hi - 1) { if (near(w[p], c) && ny + nx < 0) w[p] += d; else if (near(w[q], c) && ny + nx > 0) w[q] += d; }
  }
  r.W = Math.round(r.W * 4) / 4; r.L = Math.round(r.L * 4) / 4; r.cuts = (r.cuts || []).map(w => ({ ...w, x0: Math.max(0, w.x0), y0: Math.max(0, w.y0), x1: Math.min(r.W, w.x1), y1: Math.min(r.L, w.y1) })).filter(w => w.x1 - w.x0 > 2 && w.y1 - w.y0 > 2);
  for (const o of [...D, ...r.windows || []]) { const len = o.wall % 2 ? r.L : r.W; o.width = Math.min(o.width, len); o.pos = Math.max(o.width / 2, Math.min(len - o.width / 2, o.pos)); } for (const q of r.items) keepIn(r, q);
  return [(r.org?.[0] || 0) - before[0], (r.org?.[1] || 0) - before[1]];
}
function fresh(r) { // an outline of any shape: start at 0, 0 again and work out its size
  const x = Math.min(...r.poly.map(p => p[0])), y = Math.min(...r.poly.map(p => p[1])); slide(r, -x, -y); r.W = Math.max(...r.poly.map(p => p[0])); r.L = Math.max(...r.poly.map(p => p[1])); r.cuts = outsideRects(r.poly, r.W, r.L);
}
// Moves the corner between wall i - 1 and wall i to x, y. Both walls stay straight.
export function moveCorner(r, i, x, y) {
  const n = edgesOf(r).length; let sx = 0, sy = 0;
  for (const k of [(i + n - 1) % n, i]) { const e = edgesOf(r)[k]; if (!e) return [sx, sy]; const d = -((x + sx - e.a[0]) * e.n[0] + (y + sy - e.a[1]) * e.n[1]), [a, b] = moveEdge(r, k, d); sx += a; sy += b; } return [sx, sy];
}
// Makes wall i exactly this long by moving the wall at its far end.
export function setLength(r, i, inches) { const E = edgesOf(r), e = E[i]; if (!e || !(inches >= LEAST)) return; const o = E[(i + 1) % E.length], c = -(o.n[0] * (e.b[0] - e.a[0]) + o.n[1] * (e.b[1] - e.a[1])) / e.len; moveEdge(r, (i + 1) % E.length, (inches - e.len) * (Math.abs(c) > .3 ? c : 1)); }
export const heightOf = r => r.H || 96;
