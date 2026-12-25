// Ideas over many made-up rooms: everything fits, nothing is invented, the text is clean, and the user's own cases come out right.
//   node tests/ideas.mjs [count=420] [seed=1]     SHOW=<n> prints room n in full, SAMPLE=<k> prints every k-th room.
import { ideas, problems, TEMPLATES, seen } from '../js/ideas.js';
import { rect, zone, cutsOf } from '../js/engine.js';
import { make, CATALOG } from '../js/catalog.js';
import { ROOM_TYPES } from '../js/rooms.js';

const COUNT = +process.argv[2] || 420, SEED = +process.argv[3] || 1;
let fails = 0; const fail = m => { fails++; if (fails <= 30) console.log('FAIL', m); };
const rand = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const meet = (a, b) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > .6 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > .6;
const KINDS = { clothes: 'clothes', bag: 'bags', toys: 'toys', blanket: 'bedding', towel: 'towels', books: 'books', bottle: 'bottles', cushion: 'cushions', basket: 'loose', food: 'dishes', box: 'boxes', other: 'loose' };
const STUFF = ['books', 'clothing', 'toys', 'shoes', 'dishes', 'paper', 'tools', 'cables', 'hose', 'bags'];
const FURN = ['bed', 'nightstand', 'dresser', 'wardrobe', 'shelf', 'desk', 'chair', 'armchair', 'couch', 'coffee', 'side', 'dining', 'stool', 'bench', 'tv', 'lamp', 'plant', 'box', 'fridge', 'toilet'];

export function gen(n, seed = SEED) {
  const R = rand(seed * 100003 + n), int = (a, b) => a + Math.floor(R() * (b - a + 1)), pick = a => a[int(0, a.length - 1)];
  const type = ROOM_TYPES[(n * 7) % ROOM_TYPES.length], size = n % 5;
  const W = size === 0 ? int(60, 96) : size === 4 ? int(300, 600) : int(100, 240), L = size === 0 ? int(60, 100) : size === 4 ? int(240, 480) : int(100, 220);
  const room = { W, L, kind: type.id, doors: [], windows: [], items: [], clutter: [], cuts: [] };
  const hole = width => { const wall = int(0, 3), len = wall % 2 ? L : W; width = Math.min(width, len - 8); return { wall, width, pos: int(Math.ceil(width / 2), Math.floor(len - width / 2)) }; };
  for (let k = int(n % 9 ? 1 : 0, 2); k > 0; k--) room.doors.push(hole(n % 11 === 0 ? 96 : int(28, 36)));
  for (let k = int(0, 3); k > 0; k--) room.windows.push(hole(int(30, 72)));
  if (n % 6 === 1) { const cw = int(30, Math.floor(W / 3)), cl = int(30, Math.floor(L / 3)); room.cuts.push({ x0: W - cw, x1: W, y0: 0, y1: cl }); }
  const free = q => q.x0 >= 0 && q.y0 >= 0 && q.x1 <= W && q.y1 <= L && !room.items.some(i => meet(rect(i), q)) && !room.cuts.some(c => meet(c, q));
  const want = n % 13 === 0 ? 0 : int(1, size === 4 ? 14 : 8);
  const lead = type.has.filter(t => CATALOG[t]);
  for (let k = 0, tries = 0; k < want && tries < 80; tries++) {
    const t = k < lead.length ? lead[k] : pick(FURN), it = make(t, { locked: false }); it.r = int(0, 3);
    const w = it.r % 2 ? it.d : it.w, d = it.r % 2 ? it.w : it.d; if (w > W || d > L) { k++; continue; }
    it.x = w / 2 + R() * (W - w); it.y = d / 2 + R() * (L - d);
    if (R() < .85) { if (it.r === 0) it.y = d / 2; if (it.r === 1) it.x = W - w / 2; if (it.r === 2) it.y = L - d / 2; if (it.r === 3) it.x = w / 2; }
    if (!free(rect(it))) continue; if (room.doors.some(o => meet(zone(room, o, o.width), rect(it))) && n % 8) continue; room.items.push(it); k++;
  }
  if (n % 3) for (let k = int(1, n % 3 === 2 ? 10 : 3), tries = 0; k > 0 && tries < 60; tries++) {
    const w = int(10, 40), d = int(8, 30), x0 = int(0, Math.max(0, W - w)), y0 = int(0, Math.max(0, L - d)), q = { x0, y0, x1: x0 + w, y1: y0 + d };
    if (!free(q)) continue; const kind = n % 6 === 2 ? 'clothes' : pick(Object.keys(KINDS)); room.clutter.push({ ...q, h: int(3, 14), kind, name: kind }); k--;
  }
  if (n % 4 === 0) room.stuff = Array.from({ length: int(1, 4) }, () => ({ kind: pick(STUFF), count: pick([1, 3, 8, 11, 14, 30, 45, 120]), where: pick(['floor', 'desk', 'chair', 'table']) }));
  if (n % 17 === 0) room.outdoor = true;
  if (n % 19 === 0) { delete room.windows; delete room.clutter; delete room.cuts; room.windows = undefined; }
  if (n % 23 === 0) { delete room.kind; delete room.doors; delete room.items; }
  return room;
}

// Every check an idea list must pass, whatever room it came from.
export function check(room, list, label, filters = {}) {
  const ids = new Set(), titles = new Set(), tally = seen(room), items = room.items || [], clutter = room.clutter || [], doors = room.doors || [], windows = room.windows || [];
  const r = { ...room, items, cuts: room.cuts || [], doors, windows };
  for (const p of list) {
    if (!p.ideas.length || p.ideas.length > 4) fail(`${label} ${p.id}: ${p.ideas.length} ideas`);
    if (p.ideas[0] && p.ideas[0].cost !== 0 && !filters.nothing) fail(`${label} ${p.id}: does not lead with a free idea`);
    const thing = { 'books-few': 'books', 'books-medium': 'books', 'books-many': 'books', 'o-cushions': 'cushions', 'o-tools': 'tools', 'o-hose': 'hose' }[p.id] || p.id;
    if (['books', 'clothes', 'toys', 'shoes', 'dishes', 'paper', 'tools', 'cables', 'hose', 'bags', 'bedding', 'towels', 'boxes', 'bottles', 'cushions', 'loose'].includes(thing) && !tally[thing]) fail(`${label} ${p.id}: nothing of that kind was seen`);
    for (const s of [p.title, p.evidence, p.why, ...p.ideas.flatMap(i => [i.title, i.text, i.why || '-', i.costLabel])]) if (!s || /\bA (8|11|18|8\d) |wall \d, in the (left|right) corner|NaN|undefined|null|Infinity|\[object|\{|\}|\s\s|—/.test(s)) fail(`${label} ${p.id}: bad text "${s}"`);
    for (const i of p.ideas) {
      if (ids.has(i.id) || titles.has(i.title)) fail(`${label} ${i.id}: repeated`); ids.add(i.id); titles.add(i.title);
      const q = i.place; if (!q) continue;
      if (![q.x0, q.y0, q.x1, q.y1].every(Number.isFinite) || q.x0 < -.6 || q.y0 < -.6 || q.x1 > r.W + .6 || q.y1 > r.L + .6) fail(`${label} ${i.id}: outside the room`);
      if (cutsOf(r).some(c => meet(c, q))) fail(`${label} ${i.id}: in a cut-out`);
      for (const d of doors) if (meet(zone(r, d, d.width <= 48 ? d.width : 36), q)) fail(`${label} ${i.id}: in a door swing`);
      if (q.kind === 'floor') {
        for (const it of items) if (meet(rect(it), q)) fail(`${label} ${i.id}: overlaps ${it.name}`);
        const own = thing; for (const c of clutter) if (KINDS[c.kind] !== own && meet(c, q)) fail(`${label} ${i.id}: on a pile of ${c.kind}`);
        for (const w of windows) if (i.add.h > 34 && meet(zone(r, w, 8), q)) fail(`${label} ${i.id}: tall piece at a window`);
        const a = rect(i.add); if (Math.abs(a.x0 - q.x0) > 1 || Math.abs(a.y1 - q.y1) > 1 || !CATALOG[i.add.type]) fail(`${label} ${i.id}: plan piece does not match its spot`);
      } else {
        for (const it of items) if (it.h > q.bottom && meet(rect(it), q)) fail(`${label} ${i.id}: hits ${it.name}`);
        for (const w of windows) if (q.bottom + q.height > 30 && meet(zone(r, w, 6), q)) fail(`${label} ${i.id}: over a window`);
      }
    }
  }
}

const main = import.meta.url === `file://${process.argv[1]}`;
if (main) {
  const all = Object.values(TEMPLATES).flat();
  if (all.length < 150 || new Set(all.map(t => t[0])).size !== all.length || new Set(all.map(t => t[4])).size !== all.length) fail(`templates: ${all.length}, ids or titles repeat`);
  const used = new Set(), probs = new Set(); let shown = 0, count = 0, placed = 0, t0 = Date.now(), slow = 0;
  for (let n = 0; n < COUNT; n++) {
    const room = gen(n), before = JSON.stringify(room), f = [{}, {}, {}, { nodrill: true }, { kid: true }, { cheap: true }, { nodrill: true, kid: true, cheap: true }][n % 7];
    let out; const t = Date.now(); try { out = ideas(room, f); } catch (e) { fail(`room ${n}: ${e.stack}`); continue; } slow = Math.max(slow, Date.now() - t);
    if (JSON.stringify(room) !== before) fail(`room ${n}: input changed`);
    check(room, out, `room ${n}`, f);
    for (const p of out) { probs.add(p.id); for (const i of p.ideas) { used.add(i.id); shown++; if (i.place) placed++; const t = all.find(t => t[0] === i.id); if (f.nodrill && t[2].includes('d')) fail(`room ${n} ${i.id}: drills`); if (f.kid && t[2].includes('k')) fail(`room ${n} ${i.id}: not kid-safe`); if (f.cheap && i.cost > 1) fail(`room ${n} ${i.id}: not low budget`); } }
    if (out.length) count++;
    if (process.env.SHOW == n || (process.env.SAMPLE && n % +process.env.SAMPLE === 1)) {
      console.log(`\n== room ${n}: ${room.kind || '?'} ${room.W}x${room.L}${room.outdoor ? ' outdoor' : ''} [${(room.items || []).map(i => i.type).join(' ')}] doors ${(room.doors || []).length} windows ${(room.windows || []).length} piles ${(room.clutter || []).map(c => c.kind).join(' ')} ${room.stuff ? JSON.stringify(room.stuff.map(s => s.kind + ':' + s.count)) : ''}`);
      for (const p of out.slice(0, process.env.SHOW ? 99 : 3)) { console.log(`* ${p.title} (${p.severity}) ${p.evidence}`); for (const i of p.ideas.slice(0, process.env.SHOW ? 9 : +process.env.IDEAS || 2)) console.log(`  - [${i.costLabel}] ${i.title}: ${i.text} ${i.why ? '// ' + i.why : ''}`); }
    }
  }
  golden();
  console.log(`${COUNT} rooms (seed ${SEED}): ${count} with ideas, ${shown} ideas (${placed} placed), ${probs.size} kinds of problem, ${used.size}/${all.length} templates used, slowest ${slow} ms, ${Math.round((Date.now() - t0) / COUNT)} ms a room, ${fails} failures`);
  if (process.env.UNUSED) console.log(all.filter(t => !used.has(t[0])).map(t => t[0]).join(' '));
  process.exitCode = fails ? 1 : 0;
}

// The user's own examples.
function golden() {
  const m = (t, x, y, r, o) => make(t, { x, y, r, ...o });
  const bedroom = o => ({ W: 144, L: 132, kind: 'bedroom', doors: [{ wall: 2, pos: 118, width: 32 }], windows: [{ wall: 0, pos: 72, width: 48 }], items: [m('bed', 72, 37.5, 0), m('nightstand', 34, 8, 0), m('dresser', 134.5, 62, 1, { w: 54 })], clutter: [], cuts: [], ...o });
  const pile = (kind, x0, y0, w = 24, d = 18) => ({ kind, name: kind, x0, y0, x1: x0 + w, y1: y0 + d, h: 6 });
  const get = (room, id, f) => { const out = ideas(room, f); check(room, out, `golden ${id}`, f); return out.find(p => p.id === id); };
  const need = (ok, what) => { if (!ok) fail('golden: ' + what); };
  const all = (room, id) => (TEMPLATES[id], get(room, id));
  // clothes in four spots
  const c = bedroom({ clutter: [pile('clothes', 20, 90), pile('clothes', 60, 95), pile('clothes', 40, 110), pile('clothes', 90, 80)] });
  const cp = all(c, 'clothes'); need(cp && /Clothes on the floor in 4 spots, about 12 sq ft/.test(cp.evidence), 'clothes evidence: ' + cp?.evidence);
  need(cp && cp.ideas.length >= 3 && cp.ideas[0].cost === 0 && cp.ideas.some(i => i.place || /door/i.test(i.title)), 'clothes ideas are placed in this room');
  need(problems(c)[0].id === 'clothes' || problems(c)[0].id === 'storage', 'clothes rank first: ' + problems(c)[0].id);
  // the exact gap beside a dresser
  const g = bedroom({ items: [m('dresser', 9.5, 45, 3, { w: 54 }), m('wardrobe', 12, 100, 3, { w: 32 }), m('bed', 106.5, 40, 1)], clutter: [pile('clothes', 40, 90)] });
  const gp = get(g, 'clothes'); need(gp?.ideas.some(i => i.id === 'clothes.slim-hamper' && /(\d+) in gap beside the (dresser|wardrobe)/.test(i.text)), 'slim hamper in the measured gap: ' + gp?.ideas.map(i => i.text).join(' | '));
  // bare walls
  const bare = get(bedroom({}), 'bare'); need(bare && / of wall with no window/.test(bare.evidence) && bare.ideas.some(i => i.place), 'bare wall');
  // books: few, medium and many get different answers
  const books = n => bedroom({ clutter: [pile('books', 30, 100, 14, 12)], stuff: [{ kind: 'books', count: n, where: 'floor' }] });
  const few = get(books(8), 'books-few'), mid = get(books(28), 'books-medium'), lots = get(books(90), 'books-many');
  need(few && /8 books/.test(few.evidence) && /no bookcase/.test(few.evidence), 'eight books evidence');
  need(few?.ideas[0].cost === 0 && /nightstand/.test(few.ideas[0].text) && /color/.test(few.ideas[0].text), 'eight books stacked by colour on the nightstand: ' + few?.ideas[0].text);
  need(few?.ideas.some(i => /ledge|shelf/i.test(i.title)) && !few.ideas.some(i => /bookcase/i.test(i.title)), 'a few books get a ledge or shelf, not a bookcase');
  need(mid && lots && lots.ideas.some(i => /bookcase|wall of books/i.test(i.title + i.text)), 'many books get a bookcase');
  need(few && mid && lots && new Set([...few.ideas, ...mid.ideas, ...lots.ideas].map(i => i.id)).size === few.ideas.length + mid.ideas.length + lots.ideas.length, 'three different sets of answers');
  // filters
  for (const f of [{ nodrill: true }, { kid: true }, { cheap: true }]) need(get(books(8), 'books-few', f)?.ideas.length >= 2, 'filtered books ' + JSON.stringify(f));
  // nothing seen, nothing said
  const clean = ideas(bedroom({})); need(!clean.some(p => /clothes|books|toys|shoes|dishes|paper/.test(p.id)), 'no ideas about things not seen');
  need(!ideas({}).length && !ideas({ W: 120, L: 120 }).some(p => p.ideas.some(i => /door|bed\b/i.test(i.title))), 'empty and missing fields');
  // outdoors
  const out = ideas({ W: 180, L: 140, kind: 'patio', items: [m('chair', 60, 60, 0), m('dining', 90, 70, 0)], stuff: [{ kind: 'tools', count: 4 }, { kind: 'hose', count: 1 }], clutter: [pile('cushion', 20, 20)] });
  need(['o-cushions', 'o-tools', 'o-hose', 'o-shade', 'o-privacy'].every(id => out.some(p => p.id === id)), 'outdoor problems: ' + out.map(p => p.id));
  need(!out.some(p => ['bare', 'light', 'overdoor'].includes(p.id)), 'no indoor-only advice outdoors');
  // toys and shoes by the door
  const s = ideas(bedroom({ stuff: [{ kind: 'shoes', count: 6, where: 'by the door' }, { kind: 'toys', count: 15 }] })); need(s.some(p => p.id === 'shoes') && s.some(p => p.id === 'toys'), 'shoes and toys');
}
