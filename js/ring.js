// The outline of a room, its walls, and where doors, windows and the shelf sit on them. Plan inches, no drawing.
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
// The outline of a room as one ring of points: its polygon, or its rectangle with the cut-out corners taken off.
export function ringOf(r) {
  if (r.poly?.length > 2) return r.poly.map(p => [p[0], p[1]]);
  const cuts = (r.cuts || []).filter(c => !c.auto), box = [[0, 0], [r.W, 0], [r.W, r.L], [0, r.L]]; if (!cuts.length) return box;
  const u = (a, max) => [...new Set([0, max, ...a.map(v => clamp(v, 0, max))])].sort((p, q) => p - q), xs = u(cuts.flatMap(c => [c.x0, c.x1]), r.W), ys = u(cuts.flatMap(c => [c.y0, c.y1]), r.L);
  const inn = (i, j) => { if (i < 0 || j < 0 || i >= xs.length - 1 || j >= ys.length - 1) return false; const x = (xs[i] + xs[i + 1]) / 2, y = (ys[j] + ys[j + 1]) / 2; return !cuts.some(c => x > c.x0 && x < c.x1 && y > c.y0 && y < c.y1); };
  const next = new Map(), put = (a, b) => { const k = a.join(); next.has(k) ? next.get(k).push(b) : next.set(k, [b]); };
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) { if (!inn(i, j)) continue; const a = [xs[i], ys[j]], b = [xs[i + 1], ys[j]], c = [xs[i + 1], ys[j + 1]], d = [xs[i], ys[j + 1]];
    if (!inn(i, j - 1)) put(a, b); if (!inn(i + 1, j)) put(b, c); if (!inn(i, j + 1)) put(c, d); if (!inn(i - 1, j)) put(d, a); }
  let best = [];
  while (next.size) { const start = next.keys().next().value, ring = []; let k = start; for (let n = 0; n < 400; n++) { const l = next.get(k); if (!l) break; const p = l.pop(); if (!l.length) next.delete(k); ring.push(k.split(',').map(Number)); k = p.join(); if (k === start) break; } if (area(ring) > area(best)) best = ring; }
  const n = best.length, keep = best.filter((p, i) => { const a = best[(i + n - 1) % n], b = best[(i + 1) % n]; return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-6; }); return keep.length > 2 ? keep : box;
}
const area = p => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return Math.abs(a) / 2; };
export function edgesOf(r) {
  const p = ringOf(r); let s = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; s += p[i][0] * q[1] - q[0] * p[i][1]; } const k = s > 0 ? 1 : -1;
  return p.map((a, i) => { const b = p[(i + 1) % p.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { a, b, len, n: [-(b[1] - a[1]) / len * k, (b[0] - a[0]) / len * k] }; }).filter(e => e.len > 1);
}
// Where doors and windows are: the point on the wall, and which edge that is.
export function openingsOf(r, E = edgesOf(r)) {
  const f = (o, kind) => { const [x, y] = o.at ? [o.at.x, o.at.y] : [[o.pos, 0], [r.W, o.pos], [o.pos, r.L], [0, o.pos]][o.wall] || [0, 0]; let best = null, bd = 1e9;
    E.forEach((e, i) => { const ux = (e.b[0] - e.a[0]) / e.len, uy = (e.b[1] - e.a[1]) / e.len, t = clamp((x - e.a[0]) * ux + (y - e.a[1]) * uy, 0, e.len), d = Math.hypot(e.a[0] + ux * t - x, e.a[1] + uy * t - y); if (d < bd) { bd = d; best = { kind, edge: i, t, width: Math.min(o.width || 32, e.len) }; } }); return best; };
  return [...(r.doors || []).map(o => f(o, 'door')), ...(r.windows || []).map(o => f(o, 'window'))].filter(Boolean);
}
// The stretch of wall the shelf is built into: long enough, no door or window in it, and not behind a tall piece.
export function shelfSite(r) {
  const E = edgesOf(r), O = openingsOf(r, E), HALF = 25; let best = null;
  const side = e => (Math.abs(e.n[1]) >= Math.abs(e.n[0]) ? (e.n[1] > 0 ? 0 : 2) : e.n[0] > 0 ? 3 : 1);
  E.forEach((e, i) => { const ux = (e.b[0] - e.a[0]) / e.len, uy = (e.b[1] - e.a[1]) / e.len, room = e.len - HALF * 2, N = Math.max(1, Math.round(Math.max(0, room) / 6));
    for (let s = 0; s <= N; s++) { const t = room > 0 ? HALF + room * s / N : e.len / 2; let c = room < 0 ? -room * 4 : 0;
      for (const o of O) if (o.edge === i) c += Math.max(0, HALF + o.width / 2 + 3 - Math.abs(o.t - t)) * 6;
      for (const it of r.items || []) { const dx = it.x - e.a[0], dy = it.y - e.a[1], along = dx * ux + dy * uy, off = dx * e.n[0] + dy * e.n[1], big = Math.max(it.w, it.d) / 2, tall = it.h || 30; if (off > 40 || tall < 40) continue; c += Math.max(0, HALF + big - Math.abs(along - t)) * (tall > 55 ? 2.5 : .8); }
      const kind = (r.edges || []).find(q => q.side === side(e))?.kind; if (r.outdoor && kind !== 'house') c += 60;
      c += side(e) * 1.5 + Math.abs(t / e.len - .3) * 4 - Math.min(e.len, 200) * .03; if (!best || c < best.c) best = { c, edge: i, t }; } });
  const e = E[best.edge], k = best.t / e.len; return { ...best, x: mix(e.a[0], e.b[0], k), y: mix(e.a[1], e.b[1], k), n: e.n, turn: Math.atan2(-e.n[0], e.n[1]) };
}
