// Ideas: notices what is wrong in a scanned room and suggests fixes that fit its real floor and wall space.
// Pure functions, no DOM. Units are inches. Nothing is suggested for things the scan did not report.
// problems(room) -> what was noticed, worst first. ideas(room, filters) -> the same, each with 2 to 4 ideas.
import { rect, zone, walls, cutsOf } from './engine.js';
import { cat, CATALOG } from './catalog.js';
import { ROOM } from './rooms.js';
import { CLUTTER_NAME } from './classes.js';
import { TEMPLATES } from './idea-list.js';

export { TEMPLATES };
export const COSTS = ['Free today', 'Small buy', 'Weekend project'];
export const FILTERS = [['nodrill', 'No drilling'], ['kid', 'Kid-safe'], ['cheap', 'Low budget']];
const AISLE = 30, SILL = 30, CELL = 3;

const ft = n => { n = Math.round(n); const f = Math.floor(n / 12), i = n % 12; return f ? (i ? `${f} ft ${i} in` : `${f} ft`) : `${i} in`; };
const num = v => Number.isFinite(v);
const meet = (a, b) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > .5 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > .5;
const centre = r => ({ x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const apartBy = (a, b) => Math.hypot(Math.max(0, a.x0 - b.x1, b.x0 - a.x1), Math.max(0, a.y0 - b.y1, b.y0 - a.y1));
const sqft = r => Math.max(0, r.x1 - r.x0) * Math.max(0, r.y1 - r.y0) / 144;
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const low = it => String(it.name || CATALOG[it.type]?.label || 'piece').toLowerCase().replace(/\btv\b/g, 'TV').replace(/ \d+$/, '');
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

// A copy of the room with every field present, and anything without a usable size left out.
function clean(room) {
  const r = room || {}, W = num(r.W) && r.W > 0 ? r.W : 0, L = num(r.L) && r.L > 0 ? r.L : 0;
  const items = (r.items || []).filter(i => i && num(i.x) && num(i.y) && num(i.w) && num(i.d) && i.w > 0 && i.d > 0).map(i => ({ ...i, h: num(i.h) ? i.h : CATALOG[i.type]?.h || 30, r: [0, 1, 2, 3].includes(i.r) ? i.r : 0 }));
  const clutter = (r.clutter || []).filter(q => q && num(q.x0) && num(q.y0) && num(q.x1) && num(q.y1) && q.x1 > q.x0 && q.y1 > q.y0);
  const hole = o => o && num(o.width) && o.width > 0 && (o.at || (num(o.pos) && [0, 1, 2, 3].includes(o.wall)));
  const type = ROOM[r.kind] || null;
  return { W, L, kind: r.kind, type, group: type?.group || '', poly: r.poly || null, cuts: (r.cuts || []).filter(c => c && num(c.x0) && num(c.x1) && num(c.y0) && num(c.y1)), items, clutter,
    doors: (r.doors || []).filter(hole), windows: (r.windows || []).filter(hole), stuff: r.stuff || [], small: r.small || {}, ceiling: num(r.ceiling) ? r.ceiling : 96,
    outdoor: !!r.outdoor || type?.group === 'outdoor' };
}
// A doorway wider than 4 ft is an open archway: there is no door leaf to hang things on.
const doorsOf = room => room.doors.filter(d => d.width <= 48);
const swing = (room, d) => zone(room, d, d.width <= 48 ? d.width : 36);

/* ---------- what the scan saw lying around ---------- */
const WORDS = {
  clothing: 'clothes', clothes: 'clothes', laundry: 'clothes', book: 'books', books: 'books', toy: 'toys', toys: 'toys', 'stuffed toy': 'toys', shoe: 'shoes', shoes: 'shoes', boot: 'shoes', boots: 'shoes', slipper: 'shoes', sandal: 'shoes',
  dish: 'dishes', dishes: 'dishes', food: 'dishes', bottle: 'bottles', bottles: 'bottles', paper: 'paper', papers: 'paper', mail: 'paper', tool: 'tools', tools: 'tools', cable: 'cables', cables: 'cables', cords: 'cables',
  bag: 'bags', bags: 'bags', backpack: 'bags', suitcase: 'bags', hat: 'bags', umbrella: 'bags', blanket: 'bedding', blankets: 'bedding', bedding: 'bedding', towel: 'towels', towels: 'towels',
  cushion: 'cushions', cushions: 'cushions', pillow: 'cushions', box: 'boxes', boxes: 'boxes', basket: 'loose', baskets: 'loose', other: 'loose', loose: 'loose', hose: 'hose', art: 'decor', decor: 'decor', pictures: 'decor',
};
// One tally per kind: how many were counted, how many floor spots, how much floor, and where.
export function seen(room) {
  const r = room.W !== undefined && room.items && room.group !== undefined ? room : clean(room), out = {};
  const get = k => out[k] ||= { kind: k, count: 0, spots: 0, sq: 0, floor: [], where: new Set() };
  for (const q of r.clutter) { const k = WORDS[String(q.kind || q.name || 'other').toLowerCase()] || 'loose', s = get(k); s.spots++; s.sq += sqft(q); s.floor.push(q); s.where.add('floor'); }
  for (const t of r.stuff) { const k = WORDS[String(t?.kind || '').toLowerCase()]; if (!k || t.count === 0) continue; const s = get(k); if (num(t.count) && t.count > 0) s.count = Math.max(s.count, Math.round(t.count)); if (t.where) s.where.add(String(t.where).toLowerCase()); else s.where.add('somewhere'); }
  for (const [key, v] of Object.entries(r.small)) { // the app's own tally of small things; its "floor ..." rows repeat the clutter list
    if (key.startsWith('floor ') || !v) continue; const k = WORDS[String(v.label || key).toLowerCase()]; if (!k || !(v.n > 0)) continue;
    const s = get(k); s.count = Math.max(s.count, v.n); s.where.add('somewhere');
  }
  return out;
}

/* ---------- room geometry ---------- */
// The stretch of floor beside one wall segment, `depth` inches out from it.
function strip(w, a, b, depth) {
  return [{ x0: a, x1: b, y0: w.at, y1: w.at + depth }, { x0: w.at - depth, x1: w.at, y0: a, y1: b }, { x0: a, x1: b, y0: w.at - depth, y1: w.at }, { x0: w.at, x1: w.at + depth, y0: a, y1: b }][w.r];
}
// Stretches of a wall with nothing from `blocks` within `depth` of it. Each end remembers what stops it.
export function freeRuns(room, w, depth, blocks) {
  const s = strip(w, w.a, w.b, depth); if (s.x0 < -.5 || s.y0 < -.5 || s.x1 > room.W + .5 || s.y1 > room.L + .5) return [];
  const cut = blocks.filter(o => meet(o.r, s)).map(o => ({ a: w.r % 2 ? o.r.y0 : o.r.x0, b: w.r % 2 ? o.r.y1 : o.r.x1, name: o.name })).sort((p, q) => p.a - q.a);
  const out = []; let at = w.a, by = null;
  for (const c of cut) { if (c.a - at > 1) out.push({ a: at, b: Math.min(c.a, w.b), left: by, right: c.name }); if (c.b > at) { at = c.b; by = c.name; } }
  if (w.b - at > 1) out.push({ a: at, b: w.b, left: by, right: null });
  return out;
}
const sides = it => { const q = rect(it); return it.r % 2 ? [{ ...q, y0: q.y0 - 22, y1: q.y0 }, { ...q, y0: q.y1, y1: q.y1 + 22 }] : [{ ...q, x0: q.x0 - 22, x1: q.x0 }, { ...q, x0: q.x1, x1: q.x1 + 22 }]; };
function frontOf(it, dep) {
  const q = rect(it);
  return [{ ...q, y0: q.y1, y1: q.y1 + dep }, { ...q, x1: q.x0, x0: q.x0 - dep }, { ...q, y1: q.y0, y0: q.y0 - dep }, { ...q, x0: q.x1, x1: q.x1 + dep }][it.r];
}
// Things a new floor piece must stay off. Piles of the kind the idea clears away do not count.
function floorBlocks(room, h, target, claimed) {
  const b = [...cutsOf(room).map(c => ({ r: c, name: null })), ...room.items.map(i => ({ r: rect(i), name: low(i) })), ...room.doors.map(d => ({ r: swing(room, d), name: 'door' })), ...claimed.map(r => ({ r, name: null }))];
  for (const i of room.items) { const f = Math.min(30, cat(i).front || 0); if (f) b.push({ r: frontOf(i, f), name: null }); if (i.type === 'bed') for (const s of sides(i)) b.push({ r: s, name: 'bed' }); }
  if (h > SILL - 2) for (const w of room.windows) b.push({ r: zone(room, w, 10), name: 'window' });
  for (const q of room.clutter) if (WORDS[String(q.kind || 'other').toLowerCase()] !== target) b.push({ r: q, name: null });
  return b;
}
// Things on or beside a wall that a shelf, rail or picture hung from `bottom` up would hit.
function wallBlocks(room, bottom, top, claimed) {
  const b = [...cutsOf(room).map(c => ({ r: c, name: null })), ...room.doors.map(d => ({ r: swing(room, d), name: 'door' })), ...claimed.map(r => ({ r, name: null }))];
  if (top > SILL - 2) for (const w of room.windows) { const z = zone(room, w, 10); b.push({ r: { x0: z.x0 - 2, y0: z.y0 - 2, x1: z.x1 + 2, y1: z.y1 + 2 }, name: 'window' }); }
  for (const i of room.items) if (i.h > bottom - 4) b.push({ r: rect(i), name: low(i) });
  return b;
}
// Which parts of the room a person 30 in wide can walk to from the doors, as a test for any rectangle.
function walkable(room, extra) {
  const nx = Math.max(1, Math.floor(room.W / CELL)), ny = Math.max(1, Math.floor(room.L / CELL)), sum = new Int32Array((nx + 1) * (ny + 1)), occ = new Uint8Array(nx * ny);
  for (const r of [...cutsOf(room), ...room.items.map(rect), ...extra]) for (let y = Math.max(0, Math.round(r.y0 / CELL)); y < Math.min(ny, Math.round(r.y1 / CELL)); y++) for (let x = Math.max(0, Math.round(r.x0 / CELL)); x < Math.min(nx, Math.round(r.x1 / CELL)); x++) occ[y * nx + x] = 1;
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) sum[(y + 1) * (nx + 1) + x + 1] = occ[y * nx + x] + sum[y * (nx + 1) + x + 1] + sum[(y + 1) * (nx + 1) + x] - sum[y * (nx + 1) + x];
  const k = AISLE / CELL, mx = nx - k + 1, my = ny - k + 1; if (mx < 1 || my < 1) return () => false;
  const comp = new Int32Array(mx * my), sizes = [0], open = (x, y) => sum[(y + k) * (nx + 1) + x + k] - sum[y * (nx + 1) + x + k] - sum[(y + k) * (nx + 1) + x] + sum[y * (nx + 1) + x] === 0;
  for (let s = 0; s < mx * my; s++) {
    if (comp[s] || !open(s % mx, s / mx | 0)) continue; const id = sizes.length, q = [s]; comp[s] = id;
    for (let h = 0; h < q.length; h++) { const i = q[h], x = i % mx, y = i / mx | 0; for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (a >= 0 && b >= 0 && a < mx && b < my && !comp[b * mx + a] && open(a, b)) { comp[b * mx + a] = id; q.push(b * mx + a); } }
    sizes.push(q.length);
  }
  const near = (r, id) => { for (let y = 0; y < my; y++) for (let x = 0; x < mx; x++) if (comp[y * mx + x] === id && apartBy(r, { x0: x * CELL, y0: y * CELL, x1: x * CELL + AISLE, y1: y * CELL + AISLE }) <= 8) return true; return false; };
  let main = sizes.indexOf(Math.max(...sizes)); // the part the doors open onto, else the biggest
  for (const d of room.doors) { const z = zone(room, d, 12); let hit = 0; for (let id = 1; id < sizes.length; id++) if ((!hit || sizes[id] > sizes[hit]) && near(z, id)) hit = id; if (hit) { main = hit; break; } }
  return r => main > 0 && near(r, main);
}
// A new floor piece must be reachable and must not cut anything off that could be reached before.
function keepsWay(room, ctx, q) {
  const before = ctx.memo.before ||= walkable(room, []), after = walkable(room, [...ctx.claimed, q]); // claimed spots count, so two first ideas never close a way between them
  return after(q) && [...room.items.map(rect), ...room.doors.map(d => zone(room, d, 12))].every(r => !before(r) || after(r));
}

/* ---------- saying where ---------- */
export function wallWords(room, r) {
  if (room.windows.length && room.windows.every(w => w.wall === r) && !room.doors.some(d => d.wall === r)) return 'the window wall';
  if (room.doors.length && room.doors.every(d => d.wall === r) && !room.windows.some(w => w.wall === r)) return 'the door wall';
  return room.poly ? `the ${['top', 'right-hand', 'bottom', 'left-hand'][r]} wall on the plan` : `wall ${r + 1}`;
}
// "1 ft 4 in from the left corner", as seen facing that wall.
function along(room, q, r) {
  const left = [q.x0, q.y0, room.W - q.x1, room.L - q.y1][r], right = [room.W - q.x1, room.L - q.y1, q.x0, q.y0][r];
  const [v, side] = left <= right ? [left, 'left'] : [right, 'right'];
  return v < 3 ? `in the ${side} corner` : `${ft(v)} from the ${side} corner`;
}
const placed = (room, q, r, on) => { const a = along(room, q, r); return a.startsWith('in ') ? `${a} of ${wallWords(room, r)}` : `${on} ${wallWords(room, r)}, ${a}`; };

/* ---------- finding room for an idea ---------- */
function anchorFor(ctx, types) {
  for (const t of types) { const hit = ctx.room.items.filter(i => i.type === t).sort((a, b) => dist(a, ctx.target) - dist(b, ctx.target))[0]; if (hit) return hit; }
  return null;
}
// need strings:  has:a,b  no:a  door  bed  window  count  wall:len:depth:bottom:height  over:types:len:depth:bottom:height
//                floor:type:w:d:h  corner:type:w:d:h  gap:type:min:max:d:h
function fit(ctx, need) {
  const room = ctx.room, out = { vars: {}, why: '', claim: null, place: null, add: null, res: null };
  for (const part of need.split('&')) {
    if (!part) continue;
    const [k, ...a] = part.split(':');
    if (k === 'has') { const it = anchorFor(ctx, a[0].split(',')); if (!it) return null; out.vars.item = low(it); out.why ||= `The ${low(it)} is already there, so nothing new comes into the room.`; }
    else if (k === 'no') { if (anchorFor(ctx, a[0].split(','))) return null; }
    else if (k === 'count') { if (!ctx.stuff?.count) return null; }
    else if (k === 'blocker') { if (!ctx.stuff?.furniture) return null; out.vars.blocker = ctx.stuff.furniture; }
    else if (k === 'pile') { if (!ctx.stuff?.pile) return null; }
    else if (k === 'hang') { if (!ctx.stuff?.hang) return null; }
    else if (k === 'window') { if (!room.windows.length) return null; }
    else if (k === 'in') { if (!a[0].split(',').includes(room.group)) return null; }
    else if (k === 'not') { if (a[0].split(',').includes(room.group)) return null; }
    else if (k === 'door') { const d = doorsOf(room)[0]; if (!d || ctx.used.has('door')) return null; out.res = 'door'; out.why = 'The back of the door takes no floor at all.'; }
    else if (k === 'bed') { const bed = anchorFor(ctx, ['bed']); if (!bed || ctx.used.has('bed') || /bunk|loft|platform|floor mattress|futon|crib|bassinet/i.test(bed.name || '')) return null; out.res = 'bed'; out.why = 'Under the bed is the biggest hiding place a bedroom has.'; }
    else if (k === 'wall') {
      const [len, depth, bottom, h] = a.map(Number), blocks = wallBlocks(room, bottom, bottom + h, ctx.claimed), spots = [];
      if (bottom + h > room.ceiling) return null;
      for (const w of walls(room)) for (const run of freeRuns(room, w, depth, blocks)) if (run.b - run.a >= len + 4) {
        const t = w.r % 2 ? ctx.target.y : ctx.target.x, s = Math.max(run.a + 2, Math.min(run.b - 2 - len, t - len / 2)); spots.push({ w, s, run, d: dist(centre(strip(w, s, s + len, depth)), ctx.target) });
      }
      const p = spots.sort((x, y) => x.d - y.d)[0]; if (!p) return null;
      const q = strip(p.w, p.s, p.s + len, depth);
      out.claim = q; out.place = { kind: 'wall', wall: p.w.r, ...q, bottom, height: h };
      out.vars.at = placed(room, q, p.w.r, 'on'); out.vars.len = ft(p.run.b - p.run.a);
      out.why = `${ft(p.run.b - p.run.a)} of wall is open there, clear of windows and doors.`;
    } else if (k === 'over') {
      const [types, len, depth, bottom, h] = [a[0].split(','), ...a.slice(1).map(Number)], blocks = wallBlocks(room, bottom, bottom + h, ctx.claimed);
      let found = false;
      for (const t of types) { if (found) break; for (const it of room.items.filter(i => i.type === t)) {
        const q = rect(it), back = [q.y0, room.W - q.x1, room.L - q.y1, q.x0][it.r], mid = it.r % 2 ? it.y : it.x; if (back > 8 || bottom + h > room.ceiling || it.h > bottom - 6) continue;
        const span = Math.min(len, Math.max(24, Math.round(it.w))), w = walls(room).find(w => w.r === it.r && Math.abs(w.at - [q.y0, q.x1, q.y1, q.x0][it.r]) <= 8 && w.a <= mid - span / 2 && w.b >= mid + span / 2);
        if (!w || !freeRuns(room, w, depth, blocks.filter(o => o.name !== low(it))).some(x => x.a <= mid - span / 2 && x.b >= mid + span / 2)) continue;
        const box = strip(w, mid - span / 2, mid + span / 2, depth); out.claim = box; out.place = { kind: 'wall', wall: it.r, ...box, bottom, height: h };
        out.vars.item = low(it); out.vars.size = ft(span); out.why = `The wall above the ${low(it)} is free.`; found = true; break;
      } }
      if (!found) return null;
    } else if (k === 'floor' || k === 'corner' || k === 'gap') {
      let [type, w0, w1, d, h] = k === 'gap' ? [a[0], +a[1], +a[2], +a[3], +a[4]] : [a[0], +a[1], +a[1], +a[2], +a[3]];
      const blocks = floorBlocks(room, h, ctx.kind, ctx.claimed), spots = [];
      for (const w of walls(room)) for (const run of freeRuns(room, w, d, blocks)) {
        const size = run.b - run.a; if (size < w0 + 1) continue;
        const beside = [run.left, run.right].find(n => n && !['door', 'window'].includes(n));
        if (k === 'gap' && (!beside || size > w1 + 12)) continue;
        if (k === 'corner' && !(run.a <= w.a + .5 && !run.left) && !(run.b >= w.b - .5 && !run.right)) continue;
        const wide = k === 'gap' ? Math.min(w1, Math.floor(size) - 1) : w0;
        const t = w.r % 2 ? ctx.target.y : ctx.target.x, ends = [run.a + .5, run.b - .5 - wide];
        const starts = k === 'floor' ? [Math.max(ends[0], Math.min(ends[1], t - wide / 2)), ...ends] : k === 'corner' ? ends.filter((s, i) => i ? run.b >= w.b - .5 && !run.right : run.a <= w.a + .5 && !run.left) : [run.left && run.left === beside ? ends[0] : ends[1]];
        for (const s of starts) spots.push({ w, s, wide, size, beside, d: dist(centre(strip(w, s, s + wide, d)), ctx.target) });
      }
      spots.sort((x, y) => x.d - y.d);
      const p = spots.slice(0, 12).find(p => keepsWay(room, ctx, strip(p.w, p.s, p.s + p.wide, d))); if (!p) return null;
      const q = strip(p.w, p.s, p.s + p.wide, d), c = centre(q), round = v => Math.round(v * 10) / 10;
      out.claim = q; out.place = { kind: 'floor', wall: p.w.r, ...q };
      out.add = { type, x: round(c.x), y: round(c.y), w: p.wide, d, h, r: p.w.r };
      out.vars.at = placed(room, q, p.w.r, 'against'); out.vars.wide = `${p.wide} in`;
      if (k === 'gap') { out.vars.gap = `${Math.floor(p.size)} in`; out.vars.beside = p.beside; out.why = `That ${Math.floor(p.size)} in gap beside the ${p.beside} is doing nothing now.`; }
      else out.why = 'That floor is empty, and you can still walk past with 30 in to spare.';
    }
  }
  return out;
}

/* ---------- noticing problems ---------- */
const HOME = ['', 'sleep', 'living', 'kids', 'entry', 'dining', 'work', 'hobby', 'play'];
const mean = list => { let x = 0, y = 0; for (const q of list) { x += (q.x0 + q.x1) / 2; y += (q.y0 + q.y1) / 2; } return { x: x / list.length, y: y / list.length }; };
function where(s) {
  const w = [...s.where].filter(x => x !== 'somewhere' && x !== 'floor');
  return w.length ? `${s.where.has('floor') ? ' and' : ''} on the ${w[0].replace(/^(on|in|by) (the )?/, '')}` : '';
}
function said(s, noun, one, many = noun) {
  const parts = [];
  if (s.spots) parts.push(`${cap(noun)} on the floor in ${plural(s.spots, 'spot')}, about ${Math.max(1, Math.round(s.sq))} sq ft`);
  if (s.count) parts.push(s.spots ? `${plural(s.count, one, many)} counted` : `${cap(plural(s.count, one, many))} seen${where(s)}`);
  return (parts.join('; ') || `${cap(noun)} seen${where(s)}`) + '.';
}
export function problems(input) {
  const room = clean(input), out = []; if (!room.W || !room.L) return out;
  const stuff = seen(room), mid = { x: room.W / 2, y: room.L / 2 }, door = doorsOf(room)[0] || room.doors[0], doorAt = door ? centre(zone(room, door, 24)) : mid;
  const add = (id, title, severity, evidence, o = {}) => out.push({ id, title, severity: Math.round(Math.min(1, severity) * 100) / 100, evidence, target: o.target || mid, kind: o.kind || id, stuff: o.stuff || null });
  const thing = (id, title, base, noun, one, min = 1, many) => {
    const s = stuff[id]; if (!s || (!s.spots && s.count < min)) return;
    add(id, title, base + Math.min(.25, s.sq / 40 + s.count / 200), said(s, noun, one, many), { target: s.floor.length ? mean(s.floor) : doorAt, stuff: s });
  };
  thing('clothes', 'Clothes with nowhere to go', .62, 'clothes', 'piece of clothing', 1, 'pieces of clothing');
  const b = stuff.books, hasShelf = room.items.some(i => i.type === 'shelf');
  if (b && (b.spots || (!hasShelf && b.count >= 3 && ![...b.where].some(w => /shel|case/.test(w))))) {
    const level = b.count ? (b.count <= 12 ? 'few' : b.count <= 40 ? 'medium' : 'many') : b.sq < 1.5 ? 'few' : b.sq < 5 ? 'medium' : 'many';
    add('books-' + level, { few: 'A few books without a home', medium: 'A shelf’s worth of books', many: 'A lot of books to house' }[level], { few: .42, medium: .56, many: .68 }[level],
      said(b, 'books', 'book').replace(/\.$/, hasShelf ? '.' : ', and no bookcase seen.'), { kind: 'books', target: b.floor.length ? mean(b.floor) : mid, stuff: b });
  }
  thing('toys', 'Toys on the loose', .55, 'toys', 'toy');
  thing('shoes', 'Shoes with no spot', .46, 'shoes', 'shoe', 3);
  thing('bags', 'Bags with no hook', .42, 'bags', 'bag', 2);
  thing('paper', 'Paper piling up', .46, 'paper', 'paper pile', 1, 'paper piles');
  thing('cables', 'Cables on show', .4, 'cables', 'cable', 1);
  thing('dishes', room.group === 'kitchen' ? 'Food and dishes on the floor' : 'Dishes away from the kitchen', room.group === 'kitchen' ? .3 : .58, 'dishes and food', 'dish', 1, 'dishes');
  thing('bottles', 'Bottles standing around', .35, 'bottles', 'bottle', 2);
  thing('bedding', 'Blankets on the floor', .48, 'bedding', 'blanket', 1);
  thing('towels', 'Towels on the floor', .5, 'towels', 'towel', 1);
  thing('boxes', 'Boxes still on the floor', .45, 'boxes', 'box', 1);
  if (!room.outdoor) { thing('cushions', 'Cushions on the floor', .36, 'cushions', 'cushion'); thing('tools', 'Tools lying around', .48, 'tools', 'tool'); }
  thing('loose', 'Loose things on the floor', .38, 'loose things', 'thing', 1);
  const floorSq = Object.values(stuff).reduce((n, s) => n + s.sq, 0), spots = room.clutter.length, store = room.items.reduce((n, i) => n + i.w * i.d * i.h * (cat(i).store || 0), 0) / 1728;
  // way in and daylight
  const inDoor = [], blockers = [...room.items.filter(i => !cat(i).fixed).map(i => ({ r: rect(i), name: low(i) })), ...room.clutter.map(q => ({ r: q, name: String(CLUTTER_NAME[q.kind] || q.name || 'a pile').toLowerCase(), pile: q.kind || 'other' }))];
  for (const d of doorsOf(room)) for (const x of blockers) if (sqft({ x0: Math.max(x.r.x0, swing(room, d).x0), y0: Math.max(x.r.y0, swing(room, d).y0), x1: Math.min(x.r.x1, swing(room, d).x1), y1: Math.min(x.r.y1, swing(room, d).y1) }) > .3 && meet(x.r, swing(room, d))) inDoor.push(x);
  if (inDoor.length) add('door', 'The door cannot open fully', .9, `In the door’s swing: ${[...new Set(inDoor.map(x => x.name))].slice(0, 3).join(', ')}.`, { target: centre(inDoor[0].r), stuff: { furniture: inDoor.find(x => !x.pile)?.name, hang: inDoor.some(x => ['clothes', 'bag', 'towel'].includes(x.pile)), pile: inDoor.some(x => x.pile) } });
  const shade = [];
  for (const w of room.windows) { const z = zone(room, w, 14); for (const i of room.items) { const q = rect(i); if (i.h >= 40 && meet(q, z) && (w.wall % 2 ? Math.min(q.y1, z.y1) - Math.max(q.y0, z.y0) : Math.min(q.x1, z.x1) - Math.max(q.x0, z.x0)) > Math.min(14, w.width / 3)) shade.push(i); } }
  if (shade.length && !room.outdoor) add('window', 'Something is in front of the window', .57, `The ${low(shade[0])} (${ft(shade[0].h)} tall) stands against a window and takes some daylight.`, { target: { x: shade[0].x, y: shade[0].y } });
  const homey = HOME.includes(room.group) && !room.outdoor;
  // somewhere to put keys by the door
  if (door && doorsOf(room).length && ['entry', 'living'].includes(room.group) && !room.items.some(i => ['side', 'bench', 'dresser', 'shelf', 'nightstand', 'dining', 'desk'].includes(i.type) && apartBy(rect(i), zone(room, door, 12)) < 36))
    add('landing', 'No landing spot by the door', .4, 'Nothing within 3 ft of the door to put keys, a bag or post on.', { target: doorAt });
  // light
  const lamps = room.items.filter(i => i.type === 'lamp').length;
  if (!room.outdoor && !lamps && !['utility', 'storage', 'bath', 'industrial', 'public', 'health', 'education'].includes(room.group)) {
    if (!room.windows.length) add('light', 'Not much light', .52, 'No window and no floor lamp seen.');
    else if (homey && room.W * room.L > 20000) add('light', 'One ceiling light has a lot to do', .28, `${ft(room.W)} by ${ft(room.L)}, and no floor lamp seen.`);
  }
  // one side full, the other empty
  if (room.items.length >= 4 && !room.outdoor) {
    const half = axis => { const size = axis === 'x' ? room.W : room.L; let a = 0, z = 0; for (const i of room.items) { const q = rect(i), s = sqft(q); if ((axis === 'x' ? i.x : i.y) < size / 2) a += s; else z += s; } return { a, z }; };
    for (const axis of ['x', 'y']) { const { a, z } = half(axis), big = Math.max(a, z), small = Math.min(a, z); if (big > 20 && small < big * .18) { add('crowded', 'Everything is on one side', .34, `About ${Math.round(big)} sq ft of furniture in one half of the room, ${Math.round(small)} sq ft in the other.`, { target: { x: axis === 'x' ? (a < z ? room.W / 4 : room.W * .75) : mid.x, y: axis === 'y' ? (a < z ? room.L / 4 : room.L * .75) : mid.y } }); break; } }
  }
  if (spots >= 3 && floorSq >= 6 && store < 25) add('storage', 'More stuff than storage', .6, `${spots} piles on the floor, about ${Math.round(floorSq)} sq ft, and ${store < 4 ? 'almost no' : 'little'} closed storage seen.`, { target: mean(room.clutter) });
  const needRoom = floorSq >= 3 || (spots >= 2);
  const bed = room.items.find(i => i.type === 'bed');
  if (needRoom && bed && !/bunk|loft|platform|floor mattress|futon|crib|bassinet/i.test(bed.name || '')) add('underbed', 'Space under the bed', .33, `A ${ft(bed.w)} by ${ft(bed.d)} bed and things with no home: under it may be free.`, { target: { x: bed.x, y: bed.y } });
  if (needRoom && doorsOf(room).length) add('overdoor', 'Unused space behind the door', .3, 'Things are on the floor while the back of the door can hold them.', { target: doorAt });
  // open wall and empty corners
  if (!room.outdoor && !['utility', 'storage', 'industrial'].includes(room.group)) {
    const blocks = wallBlocks(room, 40, 72, []); let best = 0, at = mid;
    for (const w of walls(room)) for (const run of freeRuns(room, w, 3, blocks)) if (run.b - run.a > best) { best = run.b - run.a; at = centre(strip(w, run.a, run.b, 3)); }
    if (best >= 48 && !stuff.decor?.count) add('bare', 'A wall with room for something', Math.min(.45, .2 + best / 600), `${ft(best)} of wall with no window, door or tall furniture on it. The scan cannot see pictures, so skip this if it is already dressed.`, { target: at });
    const need = needRoom || (room.W * room.L < 18000 && room.items.length >= 3);
    if (need && !room.items.some(i => i.h >= 60) && best >= 24) add('vertical', 'Nothing uses the height', .27, `No piece over 5 ft seen, and a free stretch of wall ${ft(best)} wide.`, { target: at });
    if (room.items.length >= 2) {
      const blocks2 = floorBlocks(room, 48, null, []), corners = [];
      for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const q = { x0: x ? room.W - 26 : 0, y0: y ? room.L - 26 : 0 }; q.x1 = q.x0 + 26; q.y1 = q.y0 + 26; if (!blocks2.some(o => meet(o.r, q)) && !room.items.some(i => apartBy(rect(i), q) < 8)) corners.push(centre(q)); }
      if (corners.length) add('corner', 'An empty corner', .22, `${plural(corners.length, 'corner')} with nothing in ${corners.length === 1 ? 'it' : 'them'}.`, { target: corners[0] });
    }
  }
  if (room.outdoor) {
    const seats = room.items.filter(i => cat(i).seat), seatAt = seats[0] ? { x: seats[0].x, y: seats[0].y } : mid, covered = /screen|three-season|greenhouse|sun|boathouse|barn|stable|shed|^porch$/.test(room.kind || '');
    const out1 = (id, key, title, base, noun, one) => { const s = stuff[key]; if (s && (s.spots || s.count)) add(id, title, base, said(s, noun, one), { kind: key, target: s.floor.length ? mean(s.floor) : mid, stuff: s }); };
    out1('o-cushions', 'cushions', 'Cushions out in the weather', .55, 'cushions', 'cushion');
    out1('o-tools', 'tools', 'Tools left out', .55, 'tools', 'tool');
    out1('o-hose', 'hose', 'The hose has no home', .45, 'hose', 'hose');
    if (seats.length && !covered) add('o-shade', 'Seats out in the open', .3, `${plural(seats.length, 'seat')} outside and no roof known. Skip this if the spot is already shady.`, { target: seatAt });
    if (seats.length && /patio|deck|balcony|rooftop|pool/.test(room.kind || '')) add('o-privacy', 'A bit on show', .24, 'No screen or tall planting seen. Skip this if nobody overlooks you.', { target: seatAt });
  }
  return out.sort((a, b) => b.severity - a.severity);
}

/* ---------- choosing ideas ---------- */
const WHY = {
  clothes: 'It puts a home where clothes actually come off.', books: 'Books look best when they are given a deliberate spot.', toys: 'Children tidy what they can reach and drop straight in.', shoes: 'A set place stops them spreading.',
  bags: 'One fixed place ends the hunt.', paper: 'Paper needs one tray and one rule.', cables: 'Bundled cords stop catching feet and eyes.', dishes: 'The sooner they leave, the fewer crumbs stay.', bottles: 'A single tray shows how many there really are.',
  bedding: 'Folded and contained, blankets look like decor.', towels: 'Towels dry flat on a rail or hook, not in a heap.', boxes: 'An empty floor makes the whole room feel finished.', loose: 'One container beats many small spots.', cushions: 'Cushions need somewhere to sit when they are not in use.', tools: 'Tools you can see are tools you put back.',
  door: 'A door that opens all the way makes the room feel bigger.', window: 'Daylight is the best light a room has.', landing: 'What has a place by the door does not travel further in.', light: 'Two or three small lights are kinder than one bright one.', crowded: 'Spreading things out makes both halves useful.',
  storage: 'Every thing needs an address before it can be put away.', underbed: 'It hides things without taking any floor.', overdoor: 'It adds storage without adding furniture.', bare: 'One thing done well beats many small ones.', vertical: 'Going up adds storage without using more floor.', corner: 'A finished corner makes the whole room look considered.',
  'o-cushions': 'Dry cushions last years longer.', 'o-tools': 'Out of the rain, tools do not rust.', 'o-hose': 'A coiled hose does not kink or trip anyone.', 'o-shade': 'Shade decides how long anyone stays outside.', 'o-privacy': 'A little screening makes a spot feel like a room.',
};
const KIDS = ['kids'];
// What a placed piece is called on the plan, where the second half of its id does not say it well.
const PIECE = {'clothes.laundry-hamper': 'Laundry hamper', 'clothes.garment-rack': 'Clothes rail', 'clothes.bench-basket': 'Dressing bench', 'books-few.crate-side': 'Book crate', 'books-medium.cube-shelf': 'Cube shelf', 'books-medium.narrow-case': 'Slim bookcase', 'books-medium.bench-shelf': 'Book bench', 'books-medium.crates': 'Crate bookcase', 'books-many.tall-case': 'Tall bookcase', 'books-many.low-run': 'Low bookcase', 'books-many.slim-case': 'Slim bookcase', 'toys.cubbies': 'Toy cubbies', 'toys.basket-pair': 'Toy basket', 'toys.chest': 'Toy chest', 'shoes.rack': 'Shoe rack', 'shoes.gap-tower': 'Shoe tower', 'shoes.bench': 'Shoe bench', 'shoes.cabinet': 'Shoe cabinet', 'bags.cubby': 'Bag cube', 'paper.drawer-unit': 'Drawer unit', 'dishes.lidded-bin': 'Small bin', 'bottles.recycle-bin': 'Recycling bin', 'bedding.basket': 'Throw basket', 'bedding.ladder': 'Blanket ladder', 'bedding.chest': 'Blanket chest', 'towels.ladder': 'Towel ladder', 'towels.basket': 'Towel basket', 'boxes.matching': 'Storage totes', 'boxes.shelving': 'Storage rack', 'loose.lidded-box': 'Lidded box', 'cushions.basket': 'Cushion basket', 'cushions.pouf': 'Floor pouf', 'tools.chest': 'Tool trunk', 'door.drop-spot': 'Drop basket', 'window.mirror': 'Mirror', 'landing.console': 'Entry table', 'landing.stool': 'Entry stool', 'landing.bench': 'Entry bench', 'light.mirror': 'Mirror', 'crowded.chair': 'Chair', 'crowded.plant': 'Tall plant', 'storage.dresser': 'Chest of drawers', 'storage.cubes': 'Cube shelf', 'storage.trunk': 'Trunk', 'storage.gap-cart': 'Rolling cart', 'vertical.tower': 'Tall shelf', 'vertical.pole': 'Tension shelf', 'bare.plant': 'Tall plant', 'bare.floor-frame': 'Floor frame', 'corner.plant': 'Potted tree', 'corner.reading': 'Reading chair', 'corner.lamp': 'Floor lamp', 'corner.table': 'Side table', 'corner.tent': 'Play tent', 'o-cushions.deck-box': 'Deck box', 'o-tools.box': 'Outdoor box', 'o-tools.cabinet': 'Outdoor cupboard', 'o-tools.potting': 'Potting bench', 'o-hose.pot': 'Hose pot', 'o-hose.box': 'Hose reel', 'o-shade.umbrella': 'Umbrella', 'o-shade.tree': 'Potted tree', 'o-privacy.planters': 'Planter', 'o-privacy.screen': 'Folding screen', 'o-privacy.trellis': 'Trellis planter'};
function build(ctx, t, filters) {
  const [key, cost, flags, need, title, text] = t;
  if (filters.nodrill && flags.includes('d')) return null;
  if ((filters.kid || KIDS.includes(ctx.room.group)) && flags.includes('k')) return null;
  if (filters.cheap && cost > 1) return null;
  if (ctx.room.outdoor && /(^|&)(wall|over|door|bed)(:|&|$)/.test(need)) return null;
  const f = fit(ctx, need); if (!f) return null;
  const n = ctx.stuff?.count || 0, vars = { n: n || 'the', stack: `${Math.round(n * 1.2)} in`, run: ft(n * 1.25), half: Math.ceil(n / 2), ...f.vars };
  let missing = false; const say = s => s.replace(/\{(\w+)\}/g, (m, k) => { if (vars[k] === undefined) missing = true; return vars[k]; });
  const art = x => x.replace(/\b([Aa]) (?=(8|11|18)(\d{0}|\d{3})? (in|ft)\b|8\d in\b)/g, '$1n ');
  const t1 = art(say(title)), t2 = art(say(text)).replace(/(from the (?:left|right) corner) (?=[a-z])/g, '$1, '); if (missing) return null;
  const item = f.add ? { ...f.add, name: PIECE[key] || cap(key.split('.')[1].replace(/-/g, ' ')) } : null;
  return { id: key, title: t1, text: t2, cost, costLabel: COSTS[cost], why: f.why, drill: flags.includes('d'), place: f.place, add: item, claim: f.claim, res: f.res };
}
// Free first, then a mix of placed pieces, wall fixes and projects.
function pick(ctx, list, filters, want = 4) {
  const made = []; let freeGeneric = 0;
  for (const t of list) {
    if (made.filter(m => m.cost === t[1]).length >= 3) continue;
    const m = build(ctx, t, filters); if (m) { made.push(m); if (!t[3]) freeGeneric++; }
  }
  const free = made.filter(m => m.cost === 0), out = [];
  if (free.length) out.push(free[0]);
  for (const c of [1, 2, 1, 0, 1, 2]) { if (out.length >= want) break; const m = made.find(m => m.cost === c && !out.includes(m) && !out.some(o => o.place && m.place && o.place.kind === m.place.kind && c !== 0)) || made.find(m => m.cost === c && !out.includes(m)); if (m) out.push(m); }
  return out.sort((a, b) => a.cost - b.cost);
}
// filters: { nodrill, kid, cheap }. Every problem keeps 2 to 4 ideas; the first is free.
export function ideas(input, filters = {}) {
  const room = clean(input), out = [], claimed = [], used = new Set(), titles = new Set(), memo = {};
  for (const p of problems(input)) {
    const ctx = { room, problem: p.id, kind: p.kind, target: p.target, stuff: p.stuff, claimed, used, memo };
    const list = (TEMPLATES[p.id] || []).filter(t => !titles.has(t[4]));
    const got = pick(ctx, list, filters); if (!got.length) continue;
    for (const g of got) titles.add(list.find(t => t[0] === g.id)[4]);
    // the ideas shown first must not fight over one spot: later problems keep clear of them
    const first = got.find(g => g.claim || g.res); if (first?.claim) claimed.push(first.claim); if (first?.res) used.add(first.res);
    out.push({ id: p.id, title: p.title, severity: p.severity, evidence: p.evidence, why: WHY[p.id.replace(/^books-.*/, 'books')] || '', ideas: got.map(({ claim, res, ...g }) => g) });
  }
  return out;
}
