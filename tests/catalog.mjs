// Checks the furniture catalog and its variant layer: counts, realistic sizes, ids that round-trip, unique names, fast search.
import * as F from '../js/furniture.js';
let bad = 0; const say = m => { bad++; console.log('FAIL', m); };
const ids = Object.keys(F.KINDS), t0 = performance.now(), n = F.kindCount();
console.log('kinds', ids.length, 'variants', n.toLocaleString(), 'count ms', (performance.now() - t0).toFixed(1));
if (n < 435000) say('kindCount below 435000');
const LIM = { nightstand: [14, 30], side: [12, 30], coffee: [24, 60], dresser: [26, 72], chair: [14, 32], couch: [48, 120], stool: [11, 22], lamp: [8, 24] };
let seen = 0, names = 0;
for (let q = 0; q < ids.length; q += 3) {
  const id = ids[q], k = F.KINDS[id], total = F.variantCount(id), list = F.variantsOf(id, 0, 200), set = new Set();
  if (!total || !list.length) { say('no variants ' + id); continue; }
  for (const v of list) {
    seen++; if (set.has(v.label)) names++; set.add(v.label);
    if (![v.w, v.d, v.h].every(x => Number.isFinite(x) && x >= 1)) say('bad size ' + v.id);
    if (v.w > k.w * 1.3 + 8 || v.w < k.w * .7 - 8 || v.d > k.d * 1.3 + 16 || v.d < k.d * .6 - 8) say(`size jump ${v.id} ${v.w}x${v.d} from ${k.w}x${k.d}`);
    const lim = LIM[k.base]; if (lim && k.w >= lim[0] && k.w <= lim[1] && (v.w < lim[0] - 2 || v.w > lim[1] + 2) && !(v.w >= k.w * .9 && v.w <= k.w * 1.1)) say(`unrealistic ${v.label} ${v.w}`);
    const r = F.variant(v.id); if (!r || r.label !== v.label || r.w !== v.w) say('round trip ' + v.id);
    if (F.kindOf(v.id)?.base !== k.base) say('kindOf ' + v.id);
  }
}
console.log('variants checked', seen, 'duplicate names', names);
if (names > seen * .01) say('too many duplicate variant names');
const q0 = performance.now(); let hits = 0;
for (const q of ['queen bed', 'walnut mid-century dresser', 'left hand fridge', '36 sink', 'standing desk', 'pew', 'rattan', 'kayak', 'fume', 'sectional velvet', 'zzzz', 'a', '48 desk walnut']) { const r = F.searchKinds(q, 30); hits += r.length; if (q === 'zzzz' && r.length) say('zzzz found'); if (!r.every(v => F.variant(v.id))) say('search result not resolvable ' + q); }
console.log('13 searches ms', (performance.now() - q0).toFixed(1), 'hits', hits);
if (F.searchKinds('queen bed', 5)[0]?.base !== 'bed') say('queen bed search');
const kf = F.kindFor('bed', 60, 80, 24); if (!kf) say('kindFor bed');
console.log(bad ? bad + ' failures' : 'catalog ok'); process.exit(bad ? 1 : 0);
