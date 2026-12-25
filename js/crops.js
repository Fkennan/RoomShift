// Where in which picture each found thing was seen (runs with the scan maths, after the walls are fitted), and which of
// those views are worth keeping for the naming model. Pure geometry: no pictures are touched here.
import { look, project } from './live.js';
import { cam } from './path.js';
import { CODE, OBJ, C } from './classes.js';
import { rect } from './engine.js';

// The fit's frame: views stand at (x, y) in phone heights; the plan is in inches.
export function toRoom(f, x, y) { const s = Math.sin(f.th), c = Math.cos(f.th), k = f.camH; return [(x * c - y * s + f.d[3]) * k, (f.d[0] - x * s - y * c) * k]; }
export function fromRoom(f, X, Y) { const s = Math.sin(f.th), c = Math.cos(f.th), u = X / f.camH - f.d[3], v = f.d[0] - Y / f.camH; return [u * c + v * s, v * c - u * s]; }

// The box a thing fills in one view, as fractions of the picture, how much of it is inside, and how far away it is.
// b: { x0, y0, x1, y1, h } on the plan, inches. Points all over its sides and top are projected, so a big piece that
// reaches past the edge of the picture, or partly behind the camera, is still boxed by the part that shows.
export function viewOf(f, fr, b) {
  const { W, H } = fr; let n = 0, inside = 0, x0 = 1, x1 = 0, y0 = 1, y1 = 0;
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) for (const z of [0, b.h / 2, b.h]) {
    const [x, y] = fromRoom(f, b.x0 + (b.x1 - b.x0) * i / 4, b.y0 + (b.y1 - b.y0) * j / 4), dx = x - fr.pos[0], dy = y - fr.pos[1], p = project(fr.pose, 0, { az: Math.atan2(dx, dy), el: Math.atan2(z / f.camH - 1, Math.hypot(dx, dy)) }, W, H);
    n++; if (!p || p[0] < 0 || p[1] < 0 || p[0] > W || p[1] > H) continue;
    inside++; x0 = Math.min(x0, p[0] / W); x1 = Math.max(x1, p[0] / W); y0 = Math.min(y0, p[1] / H); y1 = Math.max(y1, p[1] / H);
  }
  const whole = inside / n; if (whole < .2 || Math.max((x1 - x0) * W, (y1 - y0) * H) < .08 * Math.max(W, H)) return null;
  const [sx, sy] = toRoom(f, fr.pos[0], fr.pos[1]), dist = Math.hypot((b.x0 + b.x1) / 2 - sx, (b.y0 + b.y1) / 2 - sy);
  return { box: [x0, y0, x1, y1], whole, dist };
}
// Share of the box that the model saw as something other than bare floor, wall or ceiling: low means it is hidden or misplaced.
function thing(fr, [x0, y0, x1, y1]) {
  const { gw, gh, cls } = fr.g; let n = 0, m = 0;
  for (let y = Math.floor(y0 * gh); y < Math.ceil(y1 * gh) && y < gh; y++) for (let x = Math.floor(x0 * gw); x < Math.ceil(x1 * gw) && x < gw; x++) { const c = CODE[cls[y * gw + x]]; n++; if (c !== C.wall && c !== C.floor && c !== C.ceiling) m++; }
  return n ? m / n : 0;
}
// Up to `most` candidate views of one thing: the closest, the most complete, and the rest spread through the scan.
export function viewsOf(f, frames, b, most = 8) {
  const all = [];
  for (const fr of frames) { if (fr.jid === undefined || !fr.g) continue; const v = viewOf(f, fr, b); if (v && thing(fr, v.box) > .15) all.push({ id: fr.jid, ...v }); }
  if (all.length <= most) return all;
  const out = new Set([...all].sort((a, b) => a.dist - b.dist).slice(0, 3)); for (const v of [...all].sort((a, b) => b.whole - a.whole || a.dist - b.dist).slice(0, 3)) out.add(v);
  for (let i = 0; out.size < most && i < all.length; i++) out.add(all[Math.floor(i * all.length / most)]); for (let i = 0; out.size < most && i < all.length; i++) out.add(all[i]);
  return [...out].slice(0, most);
}
// Keep at most three crops of a thing: closest, sharpest, whole. slots is changed; a crop that wins nothing is let go.
export function keepBest(slots, c) {
  if (c.whole >= .6 && (!slots.closest || c.dist < slots.closest.dist)) slots.closest = c;
  if (c.whole >= .6 && (!slots.sharpest || c.sharp > slots.sharpest.sharp)) slots.sharpest = c;
  if (!slots.whole || c.whole > slots.whole.whole + .02 || (c.whole >= slots.whole.whole - .02 && c.area > slots.whole.area)) slots.whole = c;
  return slots;
}
export const chosen = slots => [...new Set([slots.closest, slots.sharpest, slots.whole].filter(Boolean))];

// Things the room fit leaves out: the model has no furniture label for them, or takes them for the outdoors (a tree in
// the middle of a room). Found by where they meet the floor. They only reach the plan once they have been named.
const OUTDOORSY = new Set([4, 72]), odd = k => OUTDOORSY.has(k) || (CODE[k] === C.other && !OBJ[k]);
export function seenOnly(f, frames, items, clutter) {
  const found = [];
  for (const fr of frames) {
    if (!fr.g || !fr.pose || fr.noisy) continue; const { gw, gh, cls } = fr.g, done = new Uint8Array(gw * gh), sx = fr.W / gw, sy = fr.H / gh;
    for (let i = 0; i < gw * gh; i++) {
      if (done[i] || !odd(cls[i])) continue; const cells = [i]; done[i] = 1;
      for (let h = 0; h < cells.length; h++) { const j = cells[h], x = j % gw; for (const q of [x ? j - 1 : -1, x < gw - 1 ? j + 1 : -1, j - gw, j + gw]) if (q >= 0 && q < gw * gh && !done[q] && odd(cls[q])) { done[q] = 1; cells.push(q); } }
      if (cells.length < 6) continue; let x0 = gw, x1 = 0, y0 = gh, y1 = 0; for (const j of cells) { const x = j % gw, y = (j - x) / gw; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const feet = cells.filter(j => (j / gw | 0) === y1 && y1 < gh - 1 && CODE[cls[j + gw]] === C.floor); if (!feet.length) continue;
      const mx = feet.reduce((s, j) => s + j % gw, 0) / feet.length + .5, at = look(fr.pose, 0, mx * sx, (y1 + 1) * sy, fr.W, fr.H); if (at.el > -.05) continue;
      const g = 1 / Math.tan(-at.el); if (g > 8) continue;
      const l = look(fr.pose, 0, x0 * sx, (y1 + 1) * sy, fr.W, fr.H).az, r = look(fr.pose, 0, (x1 + 1) * sx, (y1 + 1) * sy, fr.W, fr.H).az, w = g * Math.abs(Math.atan2(Math.sin(r - l), Math.cos(r - l))) * f.camH;
      const h = (1 + g * Math.tan(look(fr.pose, 0, mx * sx, y0 * sy, fr.W, fr.H).el)) * f.camH, size = Math.max(6, Math.min(60, w));
      const [X, Y] = toRoom(f, fr.pos[0] + (g + size / f.camH / 2) * Math.sin(at.az), fr.pos[1] + (g + size / f.camH / 2) * Math.cos(at.az));
      if (X < -6 || Y < -6 || X > f.W + 6 || Y > f.L + 6 || h < 6) continue; found.push({ X, Y, w: size, h: Math.min(96, h), clipped: y0 === 0, fr });
    }
  }
  const groups = [];
  for (const o of found) { const g = groups.find(g => Math.hypot(g.X - o.X, g.Y - o.Y) < 20); if (g) { g.all.push(o); g.X += (o.X - g.X) / g.all.length; g.Y += (o.Y - g.Y) / g.all.length; } else groups.push({ X: o.X, Y: o.Y, all: [o] }); }
  const med = a => [...a].sort((p, q) => p - q)[a.length >> 1];
  const taken = [...items.map(i => rect(i)), ...clutter];
  return groups.filter(g => new Set(g.all.map(o => o.fr)).size >= 3 && !taken.some(r => g.X > r.x0 - 4 && g.X < r.x1 + 4 && g.Y > r.y0 - 4 && g.Y < r.y1 + 4)).sort((a, b) => b.all.length - a.all.length).slice(0, 8).map(g => {
    const w = Math.round(med(g.all.map(o => o.w))), hs = g.all.filter(o => !o.clipped), h = Math.round(med((hs.length ? hs : g.all).map(o => o.h)));
    return { x: Math.round(Math.max(w / 2, Math.min(f.W - w / 2, g.X))), y: Math.round(Math.max(w / 2, Math.min(f.L - w / 2, g.Y))), w, d: w, h };
  });
}
// Everything worth naming, with the views to cut it out of. out: { items, clutter } as the scan reports them.
export function targetsOf(f, frames, out) {
  const t = [], add = (ref, b, o) => { const views = viewsOf(f, frames, b); if (views.length) t.push({ ref, w: Math.round(b.x1 - b.x0), d: Math.round(b.y1 - b.y0), h: Math.round(b.h), where: whereIn(f, b), views, ...o }); };
  for (const i of out.items) add({ t: 'item', id: i.id }, { ...rect(i), h: i.h }, { type: i.type });
  (out.clutter || []).forEach(q => add({ t: 'clutter', x0: q.x0, y0: q.y0 }, { x0: q.x0, y0: q.y0, x1: q.x1, y1: q.y1, h: Math.max(4, q.h || 6) }, { type: 'clutter', seg: q.kind }));
  seenOnly(f, frames, out.items, out.clutter || []).forEach((e, n) => add({ t: 'seen', n, x: e.x, y: e.y }, { x0: e.x - e.w / 2, x1: e.x + e.w / 2, y0: e.y - e.d / 2, y1: e.y + e.d / 2, h: e.h }, { type: 'seen' }));
  return t;
}
// "by wall 2", "in the corner of walls 1 and 2", "in the middle". Walls count as on the plan: 1 top, 2 right, 3 bottom, 4 left.
export function whereIn(room, b) {
  const near = [b.y0, room.W - b.x1, room.L - b.y1, b.x0].map((g, i) => [g, i + 1]).filter(([g]) => g < 18).sort((a, b) => a[0] - b[0]).slice(0, 2).map(v => v[1]).sort();
  return near.length === 2 && near[1] - near[0] !== 2 ? `in the corner of walls ${near[0]} and ${near[1]}` : near.length ? `by wall ${near[0]}` : 'in the middle';
}
