// Layout engine: pure geometry plus a simulated-annealing search. No network and no AI service.
// Units are inches. Room: x 0..W (left to right), y 0..L (top to bottom). Walls: 0 top, 1 right, 2 bottom, 3 left.
// An item's r is the wall its back faces. room.cuts lists rectangles taken out of the room's corners (L-shaped rooms, alcoves).
export const cutsOf = room => room.cuts || [];
import { cat, make, CATALOG } from './catalog.js';
export const G = 6;
// Cell size of the floor grid: 6 in up to a 300 in room, coarser for bigger ones so the cell count stays near 1,000 (never coarser than 12 in: aisles of 24 in must still show).
export const cellOf = room => (Math.max(room.W, room.L) <= 300 ? G : Math.max(G + 1, Math.min(12, Math.ceil(Math.sqrt(room.W * room.L / 1000)))));
const clamp = (v, a, b) => b < a ? (a + b) / 2 : Math.max(a, Math.min(b, v));
const FRONT = [[0, 1], [-1, 0], [0, -1], [1, 0]];
export function rect(it) {
  const hw = (it.r % 2 ? it.d : it.w) / 2, hd = (it.r % 2 ? it.w : it.d) / 2;
  return { x0: it.x - hw, y0: it.y - hd, x1: it.x + hw, y1: it.y + hd };
}
const inter = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
const area = r => Math.max(0, r.x1 - r.x0) * Math.max(0, r.y1 - r.y0);
function ahead(it, dep) {
  const r = rect(it);
  return [{ ...r, y0: r.y1, y1: r.y1 + dep }, { ...r, x1: r.x0, x0: r.x0 - dep }, { ...r, y1: r.y0, y0: r.y0 - dep }, { ...r, x0: r.x1, x1: r.x1 + dep }][it.r];
}
function sides(it, dep) {
  const r = rect(it);
  return it.r % 2 ? [{ ...r, y0: r.y0 - dep, y1: r.y0 }, { ...r, y0: r.y1, y1: r.y1 + dep }] : [{ ...r, x0: r.x0 - dep, x1: r.x0 }, { ...r, x0: r.x1, x1: r.x1 + dep }];
}
// Strip of floor next to an opening. pos is the opening's centre measured along the wall.
export function zone(room, o, dep) {
  if (o.at) { const { x, y, ox, oy } = o.at, a = o.at.a * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), h = o.width / 2, px = [x - ux * h, x + ux * h, x - ux * h - ox * dep, x + ux * h - ox * dep], py = [y - uy * h, y + uy * h, y - uy * h - oy * dep, y + uy * h - oy * dep]; return { x0: Math.min(...px), x1: Math.max(...px), y0: Math.min(...py), y1: Math.max(...py) }; } // in front of an opening on a wall at any angle
  const a = o.pos - o.width / 2, b = o.pos + o.width / 2;
  return [{ x0: a, x1: b, y0: 0, y1: dep }, { x0: room.W - dep, x1: room.W, y0: a, y1: b }, { x0: a, x1: b, y0: room.L - dep, y1: room.L }, { x0: 0, x1: dep, y0: a, y1: b }][o.wall];
}
// Distance from an item's back to the nearest wall behind it, counting the walls around any cut-out.
function backGap(room, r, dir) {
  let lim = [0, room.W, room.L, 0][dir]; const ox = c => Math.min(r.x1, c.x1) - Math.max(r.x0, c.x0) > 0, oy = c => Math.min(r.y1, c.y1) - Math.max(r.y0, c.y0) > 0;
  for (const c of cutsOf(room)) { if (dir === 0 && ox(c) && c.y1 <= r.y0 + 1) lim = Math.max(lim, c.y1); if (dir === 2 && ox(c) && c.y0 >= r.y1 - 1) lim = Math.min(lim, c.y0); if (dir === 1 && oy(c) && c.x0 >= r.x1 - 1) lim = Math.min(lim, c.x0); if (dir === 3 && oy(c) && c.x1 <= r.x0 + 1) lim = Math.max(lim, c.x1); }
  return [r.y0 - lim, lim - r.x1, lim - r.y1, r.x0 - lim][dir];
}
// Every stretch of wall an item can stand against: { r: the way its back faces, at: the wall's position, a..b: its extent }.
export function walls(room) {
  const out = [{ r: 0, at: 0, a: 0, b: room.W }, { r: 1, at: room.W, a: 0, b: room.L }, { r: 2, at: room.L, a: 0, b: room.W }, { r: 3, at: 0, a: 0, b: room.L }];
  for (const c of cutsOf(room)) { if (c.y1 < room.L - 1) out.push({ r: 0, at: c.y1, a: c.x0, b: c.x1 }); if (c.y0 > 1) out.push({ r: 2, at: c.y0, a: c.x0, b: c.x1 }); if (c.x1 < room.W - 1) out.push({ r: 3, at: c.x1, a: c.y0, b: c.y1 }); if (c.x0 > 1) out.push({ r: 1, at: c.x0, a: c.y0, b: c.y1 }); }
  return out;
}
const mid = z => ({ x: (z.x0 + z.x1) / 2, y: (z.y0 + z.y1) / 2 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const gap = (a, b) => Math.hypot(Math.max(0, a.x0 - b.x1, b.x0 - a.x1), Math.max(0, a.y0 - b.y1, b.y0 - a.y1));
export function keepIn(room, it) {
  const hw = (it.r % 2 ? it.d : it.w) / 2, hd = (it.r % 2 ? it.w : it.d) / 2;
  it.x = clamp(it.x, hw, room.W - hw); it.y = clamp(it.y, hd, room.L - hd); return it;
}
const TUCK = { chair: ['desk', 'dining', 'piano'], stool: ['dining', 'cart', 'counter', 'desk'], bench: ['dining'] };
const tucks = (a, b) => TUCK[a.type]?.includes(b.type) ? a : TUCK[b.type]?.includes(a.type) ? b : null;
// Is this chair pushed in under a desk or table?
export const tucked = (it, items) => items.some(o => o !== it && tucks(it, o) === it && inter(rect(it), rect(o)) > 0);

// Door swings and cut-outs never change while searching, so their cells are painted once per room shape.
const statics = new WeakMap();
function base(room) {
  const g = cellOf(room), key = [room.W, room.L, g, cutsOf(room).map(c => [c.x0, c.y0, c.x1, c.y1]), room.doors.map(d => [d.wall, d.pos, d.width, d.at && [d.at.x, d.at.y, d.at.a, d.at.ox, d.at.oy]])].join('|'), hit = statics.get(room);
  if (hit && hit.key === key) return hit;
  const nx = Math.max(1, g > G ? Math.ceil(room.W / g) : Math.floor(room.W / G)), ny = Math.max(1, g > G ? Math.ceil(room.L / g) : Math.floor(room.L / G)), occ = new Uint8Array(nx * ny), b = { key, G: g, nx, ny, occ };
  for (const c of cutsOf(room)) paint(b, c, 4);
  for (const d of room.doors) paint(b, zone(room, d, d.width), 2);
  statics.set(room, b); return b;
}
function paint({ G: g, nx, ny, occ }, r, v) {
  // fine grid: a cell counts as covered when any real part of it is covered. Coarse grid: when its nearest cells are
  let x0, x1, y0, y1;
  if (g === G) { x0 = Math.floor((r.x0 + .5) / g); x1 = Math.ceil((r.x1 - .5) / g); y0 = Math.floor((r.y0 + .5) / g); y1 = Math.ceil((r.y1 - .5) / g); }
  else { x0 = Math.round(r.x0 / g); x1 = Math.round(r.x1 / g); y0 = Math.round(r.y0 / g); y1 = Math.round(r.y1 / g); if (x1 <= x0 && r.x1 - r.x0 > 1) x1 = x0 + 1; if (y1 <= y0 && r.y1 - r.y0 > 1) y1 = y0 + 1; }
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(nx, x1); y1 = Math.min(ny, y1);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) occ[y * nx + x] |= v;
}
// Scratch arrays reused between calls (the search is single threaded and nothing holds a grid across calls), so it makes no garbage.
const pool = {};
const scratch = (name, T, n, zero = true) => { let a = pool[name]; if (!a || a.length < n) a = pool[name] = new T(n); else if (zero) a.fill(0, 0, n); return a; };
function grid(room, items) {
  const b = base(room), occ = scratch('occ', Uint8Array, b.occ.length, false).subarray(0, b.occ.length), g = { G: b.G, nx: b.nx, ny: b.ny, occ };
  occ.set(b.occ);
  for (const it of items) paint(g, rect(it), 1);
  return g;
}
// Biggest rectangle of clear floor (door swing excluded). Strips under 30 in wide count for less.
function biggest({ G: g, nx, ny, occ }) {
  const thin = Math.ceil(30 / g);
  const h = new Int16Array(nx + 1), st = new Int16Array(nx + 2); let best = { score: 0, x0: 0, y0: 0, x1: 0, y1: 0 };
  for (let y = 0; y < ny; y++) {
    let top = 0;
    for (let x = 0; x <= nx; x++) {
      h[x] = x < nx ? (occ[y * nx + x] ? 0 : h[x] + 1) : 0;
      while (top && h[st[top - 1]] >= h[x]) {
        const hh = h[st[--top]], l = top ? st[top - 1] + 1 : 0, w = x - l, s = w * hh * (Math.min(w, hh) < thin ? .4 : 1);
        if (s > best.score) best = { score: s, x0: l, x1: x, y0: y - hh + 1, y1: y + 1 };
      }
      st[top++] = x;
    }
  }
  return { score: best.score, x0: best.x0 * g, y0: best.y0 * g, x1: best.x1 * g, y1: best.y1 * g };
}
// Floor a person of the given width (in cells) can walk to from the doors.
function walk(room, gr, w) {
  const b = Math.ceil(w * G / gr.G - 1e-9), S = gr.S ||= prefix(gr);
  return flood(room, gr, b, S, w);
}
function prefix({ nx, ny, occ }) {
  const k = nx + 1, S = scratch('S', Int32Array, k * (ny + 1));
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) S[(y + 1) * k + x + 1] = (occ[y * nx + x] & 5 ? 1 : 0) + S[y * k + x + 1] + S[(y + 1) * k + x] - S[y * k + x];
  return S;
}
function flood(room, { G: g, nx, ny }, b, S, w) {
  const k = nx + 1;
  const fits = (x, y) => x >= 0 && y >= 0 && x + b <= nx && y + b <= ny && !(S[(y + b) * k + x + b] - S[y * k + x + b] - S[(y + b) * k + x] + S[y * k + x]);
  const seen = scratch('seen', Uint8Array, nx * ny), Q = scratch('Q', Int32Array, 2 * nx * ny, false); let m = 0;
  // seen: 1 = reached, 2 = looked at and too tight, so each cell is tested once
  const push = (x, y) => { if (x < 0 || y < 0 || x >= nx || y >= ny || seen[y * nx + x]) return; if (fits(x, y)) { seen[y * nx + x] = 1; Q[m++] = x; Q[m++] = y; } else seen[y * nx + x] = 2; };
  for (const d of room.doors) {
    const z = zone(room, d, 12);
    // seed every block that touches the zone; e = cells in a 12 in strip (2 at 6 in cells)
    const e = Math.max(1, Math.round(12 / g)), lo = (v, n) => Math.max(0, Math.min(n - b, Math.floor(v / g) - b + e)), hi = (v, n) => Math.min(n - b, Math.ceil(v / g) - 1);
    for (let y = lo(z.y0, ny); y <= hi(z.y1, ny); y++) for (let x = lo(z.x0, nx); x <= hi(z.x1, nx); x++) push(x, y);
  }
  if (!room.doors.length) for (let y = 0; y < ny && !m; y++) for (let x = 0; x < nx && !m; x++) push(x, y);
  for (let i = 0; i < m; i += 2) { const x = Q[i], y = Q[i + 1]; push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1); }
  // each reached spot stands for a b x b block of floor: add the blocks with a 2-D difference array instead of stamping each one
  const D = scratch('D', Int32Array, k * (ny + 1)), out = scratch('out' + w, Uint8Array, nx * ny); let n = 0;
  for (let i = 0; i < m; i += 2) { const x = Q[i], y = Q[i + 1]; D[y * k + x]++; D[y * k + x + b]--; D[(y + b) * k + x]--; D[(y + b) * k + x + b]++; }
  for (let y = 0; y < ny; y++) for (let x = 0, run = 0; x < nx; x++) { run += D[y * k + x]; if (y) D[y * k + x] = D[(y - 1) * k + x] + run; else D[x] = run; if (D[y * k + x] > 0) { out[y * nx + x] = 1; n++; } }
  return { out, n };
}
const reached = (w, g, r) => {
  // about 6 in of margin (one cell at 6 in)
  const m = Math.max(1, Math.round(6 / g.G));
  const x0 = Math.max(0, Math.floor(r.x0 / g.G) - m), x1 = Math.min(g.nx, Math.ceil(r.x1 / g.G) + m), y0 = Math.max(0, Math.floor(r.y0 / g.G) - m), y1 = Math.min(g.ny, Math.ceil(r.y1 / g.G) + m);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (w.out[y * g.nx + x]) return true;
  return false;
};
// Share of a zone that is inside the room and not covered by other pieces.
// R (optional) holds each item's rect, in the same order; skip names a type that does not count as blocking.
function clearShare(room, items, it, z, R, skip) {
  const full = area(z); if (!full) return 1;
  let free = inter(z, { x0: 0, y0: 0, x1: room.W, y1: room.L });
  for (const c of cutsOf(room)) free -= inter(z, c);
  for (let j = 0; j < items.length; j++) { const o = items[j]; if (o !== it && o.type !== skip && tucks(o, it) !== o) free -= inter(z, R ? R[j] : rect(o)); }
  return clamp(free / full, 0, 1);
}
const access = (room, items, it) => { const f = cat(it).front; return f ? clearShare(room, items, it, ahead(it, f)) : 1; };
const facing = (it, p) => { const d = dist(it, p) || 1, f = FRONT[it.r]; return ((p.x - it.x) * f[0] + (p.y - it.y) * f[1]) / d; };
const band = (v, a, b, soft) => v < a ? clamp(1 - (a - v) / soft, 0, 1) : v > b ? clamp(1 - (v - b) / soft, 0, 1) : 1;
const surface = it => it.w * it.d * cat(it).surf / 144;
const storage = it => it.w * it.d * it.h * cat(it).store / 1728;

const seatsOf = c => c.items.filter(i => cat(i).seat && !c.items.some(t => tucks(i, t) === i && gap(rect(i), rect(t)) < 2));
// The way an item faces after the room is mirrored left to right (axis 0) or top to bottom (axis 1).
const mirrorR = (r, axis) => axis ? [2, 1, 0, 3][r] : [0, 3, 2, 1][r];
// Is a straight walk of the given half-width between two points clear of furniture?
function lineClear(c, a, b, half) {
  const n = Math.max(2, Math.ceil(dist(a, b) / cellOf(c.room))); let ok = 0, all = 0;
  for (let t = 0; t <= n; t++) {
    const x = a.x + (b.x - a.x) * t / n, y = a.y + (b.y - a.y) * t / n; all++;
    const z = { x0: x - half, x1: x + half, y0: y - half, y1: y + half };
    if (!c.items.some(i => i.h > 6 && inter(z, rect(i)) > 4)) ok++;
  }
  return ok / all;
}
const GOAL = {
  conv: c => {
    const s = seatsOf(c); if (s.length < 2) return 0;
    const tb = c.items.find(i => i.type === 'coffee'), f = tb ? { x: tb.x, y: tb.y } : { x: s.reduce((a, i) => a + i.x, 0) / s.length, y: s.reduce((a, i) => a + i.y, 0) / s.length };
    let v = s.reduce((a, i) => a + .45 * clamp(facing(i, f), 0, 1) + .35 * band(dist(i, f), 30, 84, 40) + .2 * band(dist(i, f), 0, 120, 60), 0) / s.length;
    const q = new Set(s.map(i => (i.x < f.x ? 1 : 0) + (i.y < f.y ? 2 : 0))); return v * (.7 + .3 * Math.min(1, q.size / Math.min(3, s.length)));
  },
  zones: c => {
    const I = t => c.items.find(i => i.type === t), bed = I('bed'), desk = I('desk'), couch = I('couch'); let s = 0, n = 0;
    if (bed && desk) { n++; s += band(gap(rect(bed), rect(desk)), 60, 999, 48); }
    if (couch && desk) { n++; s += band(gap(rect(couch), rect(desk)), 48, 999, 36); }
    if (bed && couch) { n++; s += band(gap(rect(bed), rect(couch)), 48, 999, 36); }
    const ns = I('nightstand'); if (bed && ns) { n++; s += band(gap(rect(bed), rect(ns)), 0, 12, 40); }
    return n ? .6 * s / n + .4 * Math.min(1, GOAL.open(c)) : 0;
  },
  sym: c => {
    const mv = c.items; if (mv.length < 2) return 0; let best = 0;
    for (const axis of [0, 1]) {
      const line = axis ? c.room.L / 2 : c.room.W / 2; let sc = 0;
      for (const i of mv) {
        const m = axis ? { x: i.x, y: 2 * line - i.y } : { x: 2 * line - i.x, y: i.y }, onAxis = Math.abs((axis ? i.y : i.x) - line) < 10 && mirrorR(i.r, axis) === i.r;
        if (onAxis) { sc += 1; continue; }
        let d = 99; for (const o of mv) if (o !== i && o.type === i.type && Math.abs(o.w - i.w) < i.w * .25 + 2 && mirrorR(i.r, axis) === o.r) d = Math.min(d, dist(o, m));
        sc += clamp(1 - d / 40, 0, 1);
      }
      best = Math.max(best, sc / mv.length);
    }
    return best;
  },
  hug: c => {
    const a = c.items.filter(i => cat(i).wall >= .4 && !tucked(i, c.items)); if (!a.length) return 0;
    return a.reduce((v, i) => v + clamp(1 - Math.max(0, backGap(c.room, rect(i), i.r) - 2) / 24, 0, 1), 0) / a.length;
  },
  float: c => {
    const a = c.items.filter(i => ['couch', 'armchair', 'desk', 'bed', 'coffee'].includes(i.type)); if (!a.length) return 0;
    return a.reduce((v, i) => v + (i.type === 'bed' ? 1 : band(backGap(c.room, rect(i), i.r), 10, 60, 14)), 0) / a.length;
  },
  traffic: c => {
    const doors = c.room.doors.map(d => mid(zone(c.room, d, 12))), mids = [{ x: c.room.W / 2, y: c.room.L / 2 }, ...c.room.windows.map(w => mid(zone(c.room, w, 20)))]; if (!doors.length) return GOAL.flow(c);
    let v = 0, n = 0; for (const d of doors) for (const m of mids) { v += lineClear(c, d, m, 15); n++; }
    for (let a = 0; a < doors.length; a++) for (let b = a + 1; b < doors.length; b++) { v += lineClear(c, doors[a], doors[b], 15); n++; }
    return .65 * v / n + .35 * GOAL.flow(c);
  },
  wheel: c => {
    const w = c.walk4 ? c.walk4() : null, b = c.big, turn = Math.min(1, Math.min(b.x1 - b.x0, b.y1 - b.y0) / 60);
    return .45 * (w ? w.n / Math.max(1, c.free) : 0) + .35 * turn + .2 * GOAL.flow(c);
  },
  kids: c => {
    const tall = c.items.filter(i => i.h >= 48 && !cat(i).fixed), win = c.room.windows.map(w => zone(c.room, w, 12));
    const hug = tall.length ? tall.reduce((v, i) => v + clamp(1 - Math.max(0, backGap(c.room, rect(i), i.r) - 2) / 12, 0, 1), 0) / tall.length : 1;
    const cord = win.length ? 1 - Math.min(1, win.reduce((v, z) => v + c.items.filter(i => i.h >= 24 && inter(z, rect(i)) > 4).length, 0) / win.length) : 1;
    return .4 * Math.min(1, GOAL.open(c)) + .3 * hug + .15 * cord + .15 * GOAL.flow(c);
  },
  pets: c => {
    const win = c.room.windows.map(w => zone(c.room, w, 30)), perch = win.length ? win.filter(z => c.items.some(i => i.h >= 12 && i.h <= 34 && inter(z, rect(i)) > 20)).length / win.length : .5;
    return .4 * Math.min(1, GOAL.open(c)) + .35 * perch + .25 * GOAL.flow(c);
  },
  multi: c => {
    const sf = c.items.reduce((v, i) => v + surface(i), 0), st = c.items.reduce((v, i) => v + storage(i), 0);
    return .5 * clamp((sf + st / 3) / (c.A / 144 * .55), 0, 1) + .5 * Math.min(1, GOAL.open(c));
  },
  open: c => c.big.score * c.g.G * c.g.G / c.A * 2,
  flow: c => c.walk3().n / Math.max(1, c.free),
  counter: c => {
    const s = c.items.filter(i => cat(i).surf >= .35); if (!s.length) return 0;
    let t = 0, v = 0; for (const i of s) { const a = surface(i); t += a; v += a * access(c.room, c.items, i); }
    let run = 0; for (const a of s) if (s.some(b => b !== a && gap(rect(a), rect(b)) < 4)) run++;
    return .8 * v / t + .2 * run / s.length;
  },
  storage: c => { let t = 0, v = 0; for (const i of c.items) { const a = storage(i); t += a; v += a * access(c.room, c.items, i); } return t ? v / t : 0; },
  work: c => {
    const d = c.items.find(i => i.type === 'desk') || c.items.find(i => i.type === 'dining'); if (!d) return 0;
    const win = c.room.windows.map(w => dist(d, mid(zone(c.room, w, 12)))), bed = c.items.find(i => i.type === 'bed');
    const door = c.room.doors.map(w => dist(d, mid(zone(c.room, w, 12))));
    return .5 * (win.length ? band(Math.min(...win), 0, 30, 90) : .5) + .2 * access(c.room, c.items, d) + .15 * (bed ? band(gap(rect(d), rect(bed)), 36, 999, 36) : 1) + .15 * (door.length ? band(Math.min(...door), 60, 999, 60) : 1);
  },
  light: c => {
    if (!c.room.windows.length) return .5;
    let s = 0; for (const w of c.room.windows) { const z = zone(c.room, w, 30); let b = 0; for (const i of c.items) b += inter(z, rect(i)) * (i.h > 34 ? 1 : .3); s += clamp(1 - b / area(z), 0, 1); }
    return s / c.room.windows.length;
  },
  social: c => {
    const s = c.items.filter(i => cat(i).seat && !c.items.some(t => tucks(i, t) === i && gap(rect(i), rect(t)) < 2)); if (s.length < 2) return 0;
    const m = { x: s.reduce((a, i) => a + i.x, 0) / s.length, y: s.reduce((a, i) => a + i.y, 0) / s.length };
    return s.reduce((a, i) => a + .5 * clamp(facing(i, m), 0, 1) + .5 * band(dist(i, m), 24, 60, 40), 0) / s.length;
  },
  sleep: c => {
    const b = c.items.find(i => i.type === 'bed'); if (!b) return 0;
    const sd = sides(b, 24).map(z => clearShare(c.room, c.items, b, z, null, 'nightstand'));
    const door = c.room.doors.map(d => dist(b, mid(zone(c.room, d, 12)))), win = c.room.windows.some(w => w.wall === b.r && inter(zone(c.room, w, 20), rect(b)));
    return .4 * (sd[0] + sd[1]) / 2 + .3 * (door.length ? band(Math.min(...door), 96, 999, 70) : 1) + .3 * (win ? 0 : 1);
  },
  tv: c => {
    const t = c.items.find(i => i.type === 'tv'), s = c.items.filter(i => ['couch', 'armchair', 'bed'].includes(i.type)); if (!t || !s.length) return 0;
    return s.reduce((a, i) => a + .4 * clamp(facing(i, t), 0, 1) + .3 * clamp(facing(t, i), 0, 1) + .3 * band(dist(i, t), 72, 120, 48), 0) / s.length;
  },
};
export const GOALS = {
  open: 'More open floor', counter: 'More counter space', storage: 'More storage', flow: 'Easier to walk through', work: 'Better place to work',
  light: 'More daylight', social: 'Better for guests', sleep: 'Calmer place to sleep', tv: 'Better TV viewing',
  conv: 'A spot for conversation', zones: 'Separate zones for work, sleep and play', sym: 'Balanced and symmetric', hug: 'Furniture along the walls', float: 'Furniture floating in the room',
  traffic: 'Clear paths through the room', wheel: 'Wheelchair accessible', kids: 'Safe for kids', pets: 'Good for pets', multi: 'Multifunction small space',
};
const PAIR = { nightstand: ['bed'], chair: ['desk', 'dining'], coffee: ['couch'], side: ['couch', 'armchair', 'bed'], stool: ['cart', 'counter', 'dining'] };

function context(room, items) {
  const g = grid(room, items); let free = 0; for (const v of g.occ) if (!(v & 5)) free++;
  let w2, w3, w4; return { room, items, g, free, A: room.W * room.L - cutsOf(room).reduce((s, c) => s + area(c), 0), big: biggest(g), walk2: () => w2 ||= walk(room, g, 4), walk3: () => w3 ||= walk(room, g, 6), walk4: () => w4 ||= walk(room, g, 8) };
}
// Lower is better. hard = things that would make the layout unusable.
export function cost(room, items, plan, orig) {
  const c = context(room, items); let hard = 0, soft = 0, effort = 0, moved = 0;
  const R = items.map(rect);
  for (let a = 0; a < items.length; a++) {
    const it = items[a], k = cat(it), r = R[a];
    for (let b = a + 1; b < items.length; b++) {
      const o = inter(r, R[b]); if (!o) continue;
      const t = tucks(it, items[b]), small = Math.min(area(r), area(R[b]));
      if (t) { if (o / area(rect(t)) > .6) hard += 1; } else hard += .5 + 3 * o / small;
    }
    for (const cu of cutsOf(room)) { const o = inter(r, cu); if (o > 2) hard += .5 + 3 * o / area(r); }
    for (const d of room.doors) { const o = inter(r, zone(room, d, d.width)); if (o > 4) hard += .6 + 2 * o / area(r); }
    if (k.front) { const s = clearShare(room, items, it, ahead(it, k.front), R); soft += 3 * (1 - s); if (s < .5) hard += .5 - s; }
    if (it.type === 'bed') { const s = sides(it, 22).map(z => clearShare(room, items, it, z, R, 'nightstand')); const m = Math.max(...s); if (m < .6) hard += .6 - m; }
    // outdoors, anything that burns stands well clear of the house, fences, railings and hedges, and of other things
    const hot = it.outdoor === 'grill' || it.outdoor === 'firepit';
    if (hot) {
      const far = [r.y0, room.W - r.x1, room.L - r.y1, r.x0];
      for (let s = 0; s < 4; s++) {
        const e = (room.edges || []).find(q => q.side === s)?.kind; if (e === 'open' || e === 'edge') continue;
        const want = 36, fits = ((s % 2 ? room.W - (r.x1 - r.x0) : room.L - (r.y1 - r.y0)) / 2) >= want, short = Math.max(0, want - far[s]) / want; if (fits) hard += short; else soft += 3 * short; if (e === 'house') soft += 2 * Math.max(0, 1 - far[s] / 120);
      }
      for (let b = 0; b < items.length; b++) if (b !== a) soft += 1.5 * Math.max(0, 1 - gap(r, R[b]) / 30);
    }
    if (k.wall && !hot) { const b = backGap(room, r, it.r); soft += k.wall * 2.5 * Math.min(b, 36) / 36 + (b > 1 && b < 16 ? k.wall * .5 : 0); }
    for (const e of it.r % 2 ? [r.y0, room.L - r.y1] : [r.x0, room.W - r.x1]) if (k.wall && !hot && e > 1 && e < 12) soft += .35; // awkward sliver beside a wall
    if (it.h > 42) for (const w of room.windows) if (inter(r, zone(room, w, 12)) > 4) soft += 1.5;
    // whoever a 36 in walker can reach, a 24 in walker can too, so the cheaper test goes first
    { const z = k.front ? ahead(it, 10) : r; if (!reached(c.walk3(), c.g, z) && !reached(c.walk2(), c.g, z)) hard += .7; }
    const p = PAIR[it.type];
    if (p) {
      let best = 99; for (const o of items) if (p.includes(o.type)) best = Math.min(best, it.type === 'coffee' ? Math.abs(gap(r, rect(o)) - 16) + 40 * (1 - Math.max(0, facing(o, it))) : gap(r, rect(o)) + (it.type === 'chair' ? 30 * (1 - Math.max(0, facing(o, it))) : 0));
      if (best < 99) soft += Math.min(best, 60) / 12;
    }
    const q = orig?.get(it.id);
    if (q) { const m = dist(q, it), t = q.r !== it.r; if (m > 3 || t) { if (k.heavy >= 1.5) moved++; effort += k.heavy * (.25 + m / 200 + (t ? .15 : 0)); } }
  }
  for (const n of plan.near || []) {
    const a = items.filter(i => i.type === n.item); if (!a.length) continue;
    const z = n.to === 'window' ? room.windows.map(w => zone(room, w, 4)) : n.to === 'door' ? room.doors.map(w => zone(room, w, 4)) : items.filter(i => i.type === n.to && i !== a[0]).map(rect);
    if (!z.length) continue;
    const m = Math.min(...z.map(q => gap(rect(a[0]), q)));
    soft += n.away ? 8 * clamp(1 - m / 72, 0, 1) : Math.min(m, 96) / 10;
  }
  soft += 2.5 * (1 - GOAL.flow(c)) + 1.5 * (1 - Math.min(1, GOAL.open(c))); // every layout should stay walkable
  let goal = 0; for (const [k, w] of Object.entries(plan.goals)) goal += w * 12 * (plan.push || 1) * GOAL[k](c);
  const over = plan.maxMoves ? Math.max(0, moved - plan.maxMoves) : 0;
  return { total: hard * 25 + soft - goal + effort * (plan.effort ?? .5) + over * 8, hard, soft, goal, moved };
}

function nudge(room, items, rnd) {
  const mv = items.filter(i => !i.locked); if (!mv.length) return;
  const it = mv[rnd() * mv.length | 0], k = cat(it), p = rnd(), pick = a => a[rnd() * a.length | 0];
  const snap = () => {
    const w = pick(walls(room)); it.r = w.r; const half = it.w / 2, u = rnd(), span = w.b - w.a;
    const pos = u < .2 ? w.a + half : u < .4 ? w.b - half : w.a + half + rnd() * Math.max(0, span - it.w), back = [1, -1, -1, 1][w.r] * it.d / 2;
    if (w.r % 2) { it.y = pos; it.x = w.at + back; } else { it.x = pos; it.y = w.at + back; }
  };
  const mates = PAIR[it.type] && items.filter(o => o !== it && PAIR[it.type].includes(o.type));
  if (mates?.length && p < .4) {
    const m = pick(mates), f = FRONT[m.r];
    if (it.type === 'nightstand' || it.type === 'side') {
      it.r = m.r; const s = rnd() < .5 ? -1 : 1, off = (m.w + it.w) / 2 + 1, bk = (m.d - it.d) / 2;
      it.x = m.x + (m.r % 2 ? 0 : s * off) - f[0] * bk; it.y = m.y + (m.r % 2 ? s * off : 0) - f[1] * bk;
    } else {
      it.r = it.type === 'coffee' ? m.r : (m.r + 2) % 4; const off = (m.d + it.d) / 2 + (it.type === 'coffee' ? 16 : -it.d * .45), sl = (rnd() - .5) * Math.max(0, m.w - it.w);
      it.x = m.x + f[0] * off + (m.r % 2 ? 0 : sl); it.y = m.y + f[1] * off + (m.r % 2 ? sl : 0);
    }
  } else if (p < .6 && k.wall) snap();
  else if (p < .85) { const s = (rnd() < .5 ? 3 : 18); const ax = rnd() < .5; const v = (rnd() < .5 ? -1 : 1) * s * (1 + (rnd() * 3 | 0)); if (ax) it.x += v; else it.y += v; }
  else if (p < .93) it.r = rnd() * 4 | 0;
  else if (mv.length > 1) { const o = pick(mv); if (o !== it) { [it.x, o.x] = [o.x, it.x]; [it.y, o.y] = [o.y, it.y]; [it.r, o.r] = [o.r, it.r]; keepIn(room, o); } }
  keepIn(room, it); return it;
}
export function random(seed) { let s = seed >>> 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const copy = a => a.map(i => ({ ...i }));
const breathe = () => new Promise(r => setTimeout(r));

export async function search(room, start, plan, { steps = 4000, seed = 1, orig, cool = .15, hot = 6 } = {}) {
  const rnd = random(seed); let cur = copy(start), cc = cost(room, cur, plan, orig).total, best = copy(cur), bc = cc, t0 = Date.now();
  for (let i = 0; i < steps; i++) {
    const T = hot * Math.pow(cool / hot, i / steps), nx = copy(cur); nudge(room, nx, rnd); if (rnd() < .15) nudge(room, nx, rnd);
    const c = cost(room, nx, plan, orig).total;
    if (c < cc || rnd() < Math.exp((cc - c) / T)) { cur = nx; cc = c; if (c < bc) { best = copy(nx); bc = c; } }
    if (i % 40 === 0 && Date.now() - t0 > 24) { await breathe(); t0 = Date.now(); }
  }
  return { items: best, ...cost(room, best, plan, orig) };
}
export function metrics(room, items) {
  const c = context(room, items), b = c.big; let used = 0; for (const v of c.g.occ) used += v & 1;
  return {
    clear: { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, sqft: area(b) / 144 }, floor: (c.A - used * c.g.G * c.g.G) / 144,
    surface: items.reduce((s, i) => s + surface(i), 0), storage: items.reduce((s, i) => s + storage(i), 0),
    walk: c.walk3().n / Math.max(1, c.free),
    goal: Object.fromEntries(Object.keys(GOAL).map(k => [k, clamp(GOAL[k](c), 0, 1)])),
  };
}
// After a scan, estimated positions can overlap. Shift as little as possible until everything fits.
export async function settle(room, items) {
  const orig = new Map(items.map(i => [i.id, i])); items = copy(items).map(i => keepIn(room, i));
  const free = items.map(i => ({ ...i, locked: false }));
  const out = await search(room, free, { goals: {}, effort: 5 }, { steps: Math.round(2500 * Math.min(1, 8 / items.length) ** 1.2), orig, hot: 2 });
  return out.items.map(i => ({ ...i, locked: orig.get(i.id).locked }));
}
const ADD = {
  counter: [['cart', 48, 24], ['cart', 36, 18], ['cart', 24, 16]], storage: [['shelf', 36, 14], ['shelf', 30, 12], ['shelf', 24, 10]],
  work: [['desk', 48, 24], ['desk', 40, 20], ['desk', 32, 18]], social: [['armchair', 30, 30], ['stool', 18, 18]], sleep: [['nightstand', 20, 16], ['nightstand', 14, 14]], tv: [['armchair', 30, 30]],
};
const SPARE = ['stool', 'bench', 'side', 'box', 'coffee', 'plant', 'armchair', 'bike', 'shelf', 'treadmill'];

function setup(room, plan) {
  const cur = copy(room.items), gone = new Set(plan.remove || []), asked = [];
  let base = cur.filter(i => !gone.has(i.type)).map(i => ({ ...i, locked: i.locked && !(plan.unlock || []).includes(i.type) || (plan.lock || []).includes(i.type) || !!plan.lockAll }));
  for (const t of plan.add || []) { const n = keepIn(room, make(t, { x: room.W / 2, y: room.L / 2, locked: false, added: true })); base.push(n); asked.push(n); }
  return { cur, gone, asked, base, orig: new Map(cur.map(i => [i.id, i])) };
}
// Average distance (inches) the pieces sit apart in two layouts of the same room; turning a piece counts as 18.
const apart = (a, b) => { const m = new Map(b.map(i => [i.id, i])); let s = 0, n = 0; for (const i of a) { const o = m.get(i.id); if (o) { s += dist(i, o) + (i.r !== o.r ? 18 : 0); n++; } } return n ? s / n : 99; };
// Annealing steps for one search: plenty for a small room, fewer per search as pieces (and so cost per step) grow.
export const stepsFor = n => n <= 8 ? 4000 : Math.min(4000, Math.max(2000, Math.round(6500 * 8 / n)));
export async function layouts(room, plan, onStep = () => {}) {
  const { cur, gone, asked, base, orig } = setup(room, plan);
  const before = metrics(room, cur), now = cost(room, cur, plan, orig), seed = plan.seed ?? (Math.random() * 1e9) | 0;
  const steps = Math.round(stepsFor(base.length) * (plan.stepScale || 1)), out = [];
  // small rooms try two seeds per search; with many pieces one search is all that is affordable
  const run = async (b, p, n = steps) => { const a = await search(room, b, p, { steps: n, seed: seed + 1, orig }); if (base.length > 8) return a; const c = await search(room, b, p, { steps: n, seed: seed + 2, orig }); return a.total < c.total ? a : c; };
  onStep('Trying small changes');
  const easy = await run(base, { ...plan, effort: 1.5, maxMoves: 2 + asked.length }); out.push({ kind: 'easy', title: 'Smallest change', ...easy });
  onStep('Trying a full rearrange');
  const bold = { ...plan, effort: .35, push: 1.7 }, f1 = await run(base, bold), f2 = await search(room, easy.items, bold, { steps: Math.round(steps * .6), seed: seed + 5, orig, hot: 3 });
  out.push({ kind: 'full', title: 'Full rearrange', ...(f1.total < f2.total ? f1 : f2) });
  const top = Object.entries(plan.goals).sort((a, b) => b[1] - a[1])[0]?.[0];
  if (top && !plan.add?.length && !(plan.remove?.length)) {
    const lacks = { work: 'desk', sleep: 'nightstand' }[top];
    if (ADD[top] && !(lacks && base.some(i => i.type === lacks))) {
      onStep('Trying one new piece');
      for (const [t, w, d] of ADD[top]) {
        const n = keepIn(room, make(t, { w, d, x: room.W / 2, y: room.L / 2, locked: false, added: true }));
        const s = await search(room, [...base, n], { ...plan, effort: .6 }, { steps, seed: seed + 3, orig });
        if (s.hard < .02) { out.push({ kind: 'add', title: `Add ${/^[aeiou]/i.test(n.name) ? 'an' : 'a'} ${n.name.toLowerCase()}`, ...s }); break; }
      }
    } else if (top === 'open' || top === 'flow' || top === 'light') {
      onStep('Trying it with one less piece'); let best;
      for (const it of base.filter(i => !i.locked && SPARE.includes(i.type)).sort((a, b) => b.w * b.d - a.w * a.d).slice(0, 4)) {
        const rest = base.filter(i => i !== it), s = await search(room, rest, { ...bold }, { steps: Math.round(steps * .4), seed: seed + 4, orig });
        if (!best || s.total < best.s.total) best = { s, it, rest };
      }
      if (best) out.push({ kind: 'less', title: `Take out the ${best.it.name.toLowerCase()}`, ...await run(best.rest, bold) });
    }
  }
  const good = [];
  for (const o of out) {
    if (o.hard > Math.max(.02, asked.length ? .02 : now.hard - .01)) continue;             // never offer something blocked
    if (['easy', 'full'].includes(o.kind) && !asked.length && !gone.size && cost(room, o.items, plan, orig).total > now.total - .4) continue; // or no real gain
    if (['easy', 'full'].includes(o.kind) && top && !plan.near?.length && !asked.length && !gone.size && metrics(room, o.items).goal[top] < before.goal[top] + .02) continue;
    const ez = good.find(g => g.kind === 'easy'); if (o.kind === 'full' && ez && top && metrics(room, o.items).goal[top] < ez.metrics.goal[top] + .01) continue; // a bigger job has to earn it
    const sig = o.items.map(i => i.id + Math.round(i.x / 12) + ',' + Math.round(i.y / 12) + i.r).join();
    if (good.some(g => g.sig === sig || (o.kind === g.kind || o.items.length === g.items.length) && apart(o.items, g.items) < 8)) continue;
    o.items = o.items.map(i => ({ ...i, locked: orig.has(i.id) ? orig.get(i.id).locked : false, x: Math.round(i.x * 2) / 2, y: Math.round(i.y * 2) / 2 }));
    good.push({ ...o, sig, metrics: metrics(room, o.items), moves: describe(room, cur, o.items) });
  }
  return { before, options: good, blocked: now.hard > .3, more: { next: 0, seed, miss: 0 }, done: base.length < 2 };
}
// Layout styles offered under "show more". goals: what the search aims for on top of the request. need: when it makes sense for the room.
const has = (items, t) => items.some(i => i.type === t), seatN = items => items.filter(i => cat(i).seat).length;
const STRATS = [
  { id: 'conv', title: 'Conversation area', why: 'Seats face each other around one spot', goals: { conv: 1, open: .3 }, key: 'conv', rugs: true, need: b => seatN(b) >= 2 },
  { id: 'zones', title: 'Zones for sleep, work and play', why: 'Each use gets its own corner', goals: { zones: 1, open: .4 }, key: 'zones', rugs: true, need: b => (has(b, 'bed') && (has(b, 'desk') || has(b, 'couch'))) || (has(b, 'couch') && has(b, 'desk')) || b.length >= 7 },
  { id: 'traffic', title: 'Traffic flow first', why: 'Straight, clear paths from every door', goals: { traffic: 1, flow: .6 }, key: 'traffic', need: (b, r) => r.doors.length > 0 },
  { id: 'sym', title: 'Balanced and symmetric', why: 'Matching pieces mirror each other', goals: { sym: 1 }, key: 'sym', need: b => b.filter(i => !i.locked).length >= 3 },
  { id: 'hug', title: 'Along the walls', why: 'Everything against a wall, middle kept open', goals: { hug: 1, open: .7 }, key: 'hug', need: b => b.filter(i => !i.locked).length >= 2 },
  { id: 'float', title: 'Floating furniture', why: 'Seating and desks pulled off the walls', goals: { float: 1, conv: .5 }, key: 'float', rugs: true, need: b => has(b, 'couch') || has(b, 'armchair') || has(b, 'desk') },
  { id: 'storage', title: 'Most storage', why: 'Storage pieces kept easy to open', goals: { storage: 1.2, flow: .3 }, key: 'storage', need: b => b.some(i => cat(i).store > .3) },
  { id: 'wheel', title: 'Wheelchair accessible', why: '4 ft paths and a 5 ft turning space', goals: { wheel: 1, flow: .5 }, key: 'wheel', need: () => true },
  { id: 'kids', title: 'Safe for kids', why: 'Tall pieces against walls, floor kept clear', goals: { kids: 1 }, key: 'kids', need: () => true },
  { id: 'pets', title: 'Good for pets', why: 'Low perch at a window, room to run', goals: { pets: 1 }, key: 'pets', need: (b, r) => r.windows.length > 0 },
  { id: 'multi', title: 'Small space, many uses', why: 'More surface and storage per square foot', goals: { multi: 1, open: .4 }, key: 'multi', need: (b, r) => r.W * r.L < 40000 },
  { id: 'islands', title: 'Furniture islands', why: 'Groups on rugs in the middle, aisles around them', goals: { zones: .8, float: .8, conv: .6, traffic: .5 }, key: 'float', rugs: true, need: (b, r) => r.W * r.L > 21600 && b.length >= 5 },
];
const REMIX = 8;
// Standard rug sizes in inches, smallest first.
const RUGS = [[60, 96], [72, 108], [96, 120], [108, 144], [120, 168]];
// Rug under each cluster of seating (two or more seats and a table within reach of each other).
export function rugsFor(room, items) {
  const seats = items.filter(i => ['couch', 'armchair', 'coffee', 'side'].includes(i.type) || (cat(i).seat && !tucked(i, items))), out = [], used = new Set();
  for (const a of seats) {
    if (used.has(a)) continue; const grp = [a]; used.add(a);
    for (let k = 0; k < grp.length; k++) for (const o of seats) if (!used.has(o) && gap(rect(grp[k]), rect(o)) < 36) { used.add(o); grp.push(o); }
    if (grp.filter(i => cat(i).seat).length < 2) continue;
    const x0 = Math.min(...grp.map(i => rect(i).x0)) - 12, x1 = Math.max(...grp.map(i => rect(i).x1)) + 12, y0 = Math.min(...grp.map(i => rect(i).y0)) - 12, y1 = Math.max(...grp.map(i => rect(i).y1)) + 12, w = x1 - x0, d = y1 - y0;
    const rg = RUGS.find(([a1, b1]) => (w <= a1 && d <= b1) || (w <= b1 && d <= a1)) || RUGS[RUGS.length - 1], long = w >= d, rw = long ? rg[1] : rg[0], rd = long ? rg[0] : rg[1], cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    out.push({ x0: Math.max(0, cx - rw / 2), x1: Math.min(room.W, cx + rw / 2), y0: Math.max(0, cy - rd / 2), y1: Math.min(room.L, cy + rd / 2), size: `${Math.round(Math.min(rw, rd) / 12)} × ${Math.round(Math.max(rw, rd) / 12)} ft`, label: 'seating group' });
  }
  return out;
}
// Another few layouts, one style at a time. Appends to res.options and says whether any are left.
export async function moreLayouts(room, plan, res, onStep = () => {}, want = 3) {
  const { cur, gone, asked, base, orig } = setup(room, plan), st = res.more ||= { next: 0, seed: plan.seed ?? (Math.random() * 1e9) | 0, miss: 0 };
  const mine = Object.keys(plan.goals), order = STRATS.filter(d => d.need(base, room)).sort((a, b) => Object.keys(b.goals).filter(k => mine.includes(k)).length - Object.keys(a.goals).filter(k => mine.includes(k)).length);
  const top = Object.entries(plan.goals).sort((a, b) => b[1] - a[1])[0]?.[0], total = order.length + REMIX, added = [], steps = Math.round(stepsFor(base.length) * .8), before = res.before || metrics(room, cur);
  const lowest = o => o.hard <= Math.max(.02, asked.length ? .02 : cost(room, cur, plan, orig).hard - .01);
  while (added.length < want && st.next < total) {
    const n = st.next++, def = n < order.length ? order[n] : { id: 'remix', title: 'Another take', why: 'A fresh search with the same goals', goals: {}, key: top, push: 1.3, hot: 8 };
    onStep(def.id === 'remix' ? 'Trying another arrangement' : `Trying: ${def.title.toLowerCase()}`);
    const goals = { ...Object.fromEntries(Object.entries(plan.goals).map(([k, v]) => [k, v * .6])), ...def.goals }, p = { ...plan, goals, effort: def.id === 'remix' ? .5 : .3, push: def.push || 1.5 };
    const r = await search(room, base, p, { steps, seed: st.seed + 17 * n + 3, orig, hot: def.hot || 6 });
    if (!lowest(r)) continue;
    const m = metrics(room, r.items);
    if (def.key && def.id !== 'remix' && m.goal[def.key] < before.goal[def.key] + .03 && before.goal[def.key] < .95) continue;
    if (top && m.goal[top] != null && m.goal[top] < before.goal[top] - .1 && !asked.length) continue;
    if (!asked.length && !gone.size && apart(r.items, cur) < 8) continue;
    if ([...res.options, ...added].some(g => g.items.length === r.items.length && apart(r.items, g.items) < 8)) continue;
    const items = r.items.map(i => ({ ...i, locked: orig.has(i.id) ? orig.get(i.id).locked : false, x: Math.round(i.x * 2) / 2, y: Math.round(i.y * 2) / 2 }));
    const sig = items.map(i => i.id + Math.round(i.x / 12) + ',' + Math.round(i.y / 12) + i.r).join();
    const o = { kind: 'style', style: def.id, key: def.key, title: def.title, why: def.why, ...r, items, sig, metrics: m, moves: describe(room, cur, items), rugs: def.rugs || def.id === 'remix' ? rugsFor(room, items) : [] };
    added.push(o);
  }
  res.options.push(...added); res.done = st.next >= total;
  return { options: added, done: res.done };
}
export const ftin = v => { v = Math.round(v); const f = Math.floor(v / 12), i = v % 12; return f ? (i ? `${f} ft ${i} in` : `${f} ft`) : `${i} in`; };
export function wallName(room, w) {
  const d = room.doors.some(o => o.wall === w), n = room.windows.some(o => o.wall === w);
  if (n && room.windows.every(o => o.wall === w) && !d) return 'the window wall';
  if (d && room.doors.every(o => o.wall === w)) return 'the door wall';
  return 'wall ' + (w + 1);
}
export function place(room, it, items = []) {
  for (const o of items) if (o !== it && PAIR[it.type]?.includes(o.type) && it.type !== 'coffee' && gap(rect(it), rect(o)) < 5) return `${tucks(it, o) === it ? 'at' : 'right beside'} the ${o.name.toLowerCase()}`;
  const r = rect(it), edge = [r.y0, room.W - r.x1, room.L - r.y1, r.x0];
  if (backGap(room, r, it.r) < 4 && edge[it.r] >= 4) return 'against the wall of the alcove';
  const wall = edge[it.r] <= 12 ? it.r : edge.indexOf(Math.min(...edge));
  const left = [r.x0, r.y0, room.W - r.x1, room.L - r.y1][wall], right = [room.W - r.x1, room.L - r.y1, r.x0, r.y0][wall], name = wallName(room, wall);
  const side = left <= right ? `${left < 2 ? 'in the left corner' : ftin(left) + ' from the left corner'}` : `${right < 2 ? 'in the right corner' : ftin(right) + ' from the right corner'}`;
  return edge[wall] < 4 ? `against ${name}, ${side}` : `${ftin(edge[wall])} out from ${name}, ${side}`;
}
export function describe(room, a, b) {
  const old = new Map(a.map(i => [i.id, i])), next = new Set(b.map(i => i.id)), out = [];
  for (const i of a) if (!next.has(i.id)) out.push({ id: i.id, verb: 'Take out', name: i.name, text: '' });
  for (const i of b) {
    const o = old.get(i.id);
    if (!o) out.push({ id: i.id, verb: 'Add', name: `${i.name} (${i.w} × ${i.d} in)`, text: place(room, i, b) });
    else if (dist(o, i) > 3 || o.r !== i.r) out.push({ id: i.id, verb: dist(o, i) > 3 ? 'Move' : 'Turn', name: i.name, text: place(room, i, b) + (o.r !== i.r ? ', turned' : '') });
  }
  return out;
}
