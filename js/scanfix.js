// Carries changes made by hand in the middle of a scan over to the finished room, and picks which photos are worth keeping.
import { edgesOf, ringOf } from './ring.js';
import { moveEdge } from './fix.js';
import { keepIn, rect } from './engine.js';
import { Lens } from './marks.js';
const copy = o => JSON.parse(JSON.stringify(o)), PART = ['w', 'd', 'h', 'r', 'name', 'type', 'kind', 'locked'];

// What changed between two copies of the room, as spots seen from where the phone stood: z = { view, th, camH }.
export function fixesOf(before, after, z) {
  const s = Math.sin(z.th), c = Math.cos(z.th), out = [], id = z.view.id;
  const spot = (r, x, y) => { const u = (x - (r.org?.[0] || 0) - z.view.x) / z.camH, v = -(y - (r.org?.[1] || 0) - z.view.y) / z.camH; return [u * c + v * s, v * c - u * s]; };
  const A = edgesOf(before), B = edgesOf(after); if (A.length === B.length) B.forEach((e, i) => { const o = A[i], dx = e.a[0] - (after.org?.[0] || 0) - o.a[0] + (before.org?.[0] || 0), dy = e.a[1] - (after.org?.[1] || 0) - o.a[1] + (before.org?.[1] || 0); if (Math.abs(dx * o.n[0] + dy * o.n[1]) > .4) out.push({ key: 'wall' + i, kind: 'wall', id, at: [spot(after, ...e.a), spot(after, ...e.b)] }); });
  if ((before.H || 96) !== (after.H || 96)) out.push({ key: 'H', kind: 'H', id, at: [], set: { H: after.H || 96 } });
  for (const o of before.items) { const n = after.items.find(i => i.id === o.id), from = o.from || [o.x - (before.org?.[0] || 0), o.y - (before.org?.[1] || 0)], at = p => spot({ org: [0, 0] }, ...p);
    if (!n) out.push({ key: 'it' + o.id, kind: 'gone', id, at: [at(from)] });
    else if (PART.some(k => n[k] !== o[k]) || Math.hypot(n.x - (after.org?.[0] || 0) - o.x + (before.org?.[0] || 0), n.y - (after.org?.[1] || 0) - o.y + (before.org?.[1] || 0)) > .4) { n.from = from; out.push({ key: 'it' + o.id, kind: 'item', id, at: [at(from), spot(after, n.x, n.y)], set: Object.fromEntries(PART.map(k => [k, n[k]])) }); } }
  for (const n of after.items) if (!before.items.some(i => i.id === n.id)) out.push({ key: 'it' + n.id, kind: 'item', id, at: [spot(after, n.x, n.y), spot(after, n.x, n.y)], set: Object.fromEntries(PART.map(k => [k, n[k]])) });
  const piles = l => (l || []).map(q => [q.x0, q.y0, q.x1, q.y1].map(Math.round).join()); const left = piles(after.clutter); if (left.length !== (before.clutter || []).length) piles(before.clutter).forEach((k, i) => { if (!left.includes(k)) { const q = before.clutter[i], p = spot(before, (q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2); out.push({ key: 'pile' + k, kind: 'pile', id, at: [p] }); } });
  return out;
}
// Puts those changes on a room. Walls first; pieces are found again by where they stood and what they are.
export function withFixes(r, fixes) {
  if (!fixes?.length) return r; r.items = r.items.map(i => ({ ...i })); r.clutter = (r.clutter || []).map(q => ({ ...q })); r.doors = copy(r.doors || []); r.windows = copy(r.windows || []); const on = p => [p[0] + (r.org?.[0] || 0), p[1] + (r.org?.[1] || 0)];
  for (const f of fixes) if (f.kind === 'H') r.H = f.set.H;
  for (const f of fixes) { if (f.kind !== 'wall') continue; const [a, b] = f.at.map(on), len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; let best = null;
    edgesOf(r).forEach((e, i) => { const ex = (e.b[0] - e.a[0]) / e.len, ey = (e.b[1] - e.a[1]) / e.len; if (ex * ux + ey * uy < .94) return; const t = (mx - e.a[0]) * ex + (my - e.a[1]) * ey; if (t < -12 || t > e.len + 12) return; const out = -((mx - e.a[0]) * e.n[0] + (my - e.a[1]) * e.n[1]), v = Math.abs(out); if (v < 72 && (!best || v < best.v)) best = { v, i, out }; }); if (best) moveEdge(r, best.i, best.out); }
  for (const f of fixes) {
    if (f.kind === 'pile') { const [x, y] = on(f.at[0]), k = r.clutter.findIndex(q => x > q.x0 - 10 && x < q.x1 + 10 && y > q.y0 - 10 && y < q.y1 + 10); if (k >= 0) r.clutter.splice(k, 1); continue; } if (f.kind !== 'item' && f.kind !== 'gone') continue;
    const [x, y] = on(f.at[0]), q = r.items.filter(i => !i.set).map(i => [Math.hypot(i.x - x, i.y - y) - (i.type === f.set?.type ? 14 : 0), i]).sort((a, b) => a[0] - b[0])[0], it = q && q[0] < 30 ? q[1] : null; if (f.kind === 'gone') { if (it) r.items = r.items.filter(i => i !== it); continue; }
    const [nx, ny] = on(f.at[1]), o = it || { id: 'h' + f.key + Math.random().toString(36).slice(2, 6) }; for (const [k, v] of Object.entries(f.set)) if (v === undefined || v === null) delete o[k]; else o[k] = v; Object.assign(o, { x: nx, y: ny, set: 1, from: f.at[0] }); if (!it) r.items.push(o); keepIn(r, o);
  }
  for (const i of r.items) delete i.set; return r;
}

/* ---------- photos ---------- */
const where = (r, v) => { const [zx, zy] = r.zoom || [1, 1], [ox, oy] = r.org || [0, 0]; return { ...v, x: v.x * zx + ox, y: v.y * zy + oy, z: v.z * Math.sqrt(zx * zy) }; };
// how well a photo shows a piece: how much of it is inside the picture, how big, and from which side
function shows(r, it, v) {
  const L = new Lens(v, { x: 0, y: 0, k: 1 }), b = rect(it), h = it.h || 30; let n = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; if (v.x > b.x0 && v.x < b.x1 && v.y > b.y0 && v.y < b.y1) return null;
  for (const a of [0, .5, 1]) for (const c of [0, .5, 1]) for (const z of [0, h / 2, h]) { const p = L.at(b.x0 + (b.x1 - b.x0) * a, b.y0 + (b.y1 - b.y0) * c, z); if (!p || p[0] < 0 || p[1] < 0 || p[0] > v.W || p[1] > v.H) continue; n++; x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  if (n < 7) return null; const area = Math.max(1, (x1 - x0) * (y1 - y0)) / (v.W * v.H); return { score: (n / 27) ** 1.5 * Math.min(.5, area) ** .5, side: Math.atan2(v.x - it.x, v.y - it.y), n: n / 27 };
}
const apart = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
export function viewsFor(r, it, all, most = 9) { // the best photos of one piece, from different sides
  const c = all.map(v => { const w = where(r, v), s = shows(r, it, w); return s && { view: v, eye: [w.x, w.y, w.z], ...s }; }).filter(Boolean), out = [];
  while (out.length < most && c.length) { let b = 0, bv = -1; c.forEach((q, i) => { const v = q.score * out.reduce((m, o) => m * (apart(o.side, q.side) < .14 ? .45 : 1), 1); if (v > bv) { bv = v; b = i; } }); out.push(c.splice(b, 1)[0]); } return out;
}
// Up to `most` photos: enough for every piece, and a handful (show) that together cover the whole room for checking it.
export function pickPhotos(r, views, most = 26, few = 9) {
  const use = new Map(), rounds = r.items.map(it => viewsFor(r, it, views, 6)); for (let k = 0; k < 6; k++) for (const l of rounds) if (l[k] && use.size < most) use.set(l[k].view, 1);
  const P = ringOf(r), H = r.H || 96, left = new Map(), key = views.map(v => { const w = where(r, v), L = new Lens(w, { x: 0, y: 0, k: 1 }), on = new Map(), ins = p => p && p[0] > 0 && p[1] > 0 && p[0] < v.W && p[1] < v.H; r.items.forEach(it => { const s = shows(r, it, w); if (s && s.n > .5) on.set(it.id, s.n + s.score); }); P.forEach((p, i) => { const m = [[...p, 0], [...p, H * .5]].filter(q => ins(L.at(...q))).length; if (m) on.set('c' + i, m * .7); }); return [v, on]; });
  const show = []; while (show.length < Math.min(few, views.length)) { let b = null, bg = .35; for (const [v, on] of key) { if (show.includes(v)) continue; let g = 0; for (const [k, s] of on) g += Math.max(0, s - (left.get(k) || 0)); if (g > bg) { bg = g; b = [v, on]; } } if (!b) break; show.push(b[0]); for (const [k, s] of b[1]) left.set(k, Math.max(left.get(k) || 0, s)); }
  if (!show.length) show.push(...views.slice(0, few)); const turn = v => Math.atan2(v.fwd[0], -v.fwd[1]); show.sort((a, b) => turn(a) - turn(b)); return [...show.map(v => ({ ...v, show: 1 })), ...[...use.keys()].filter(v => !show.includes(v))];
}
