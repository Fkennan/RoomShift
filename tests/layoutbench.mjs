// Layout speed bench: node tests/layoutbench.mjs [seed]. CPU-times layouts() and moreLayouts() for 3 goals on 5 rooms.
// ENGINE=_old.js times another copy of the engine (for before/after runs).
const { layouts, moreLayouts, random } = await import('../js/' + (process.env.ENGINE || 'engine.js'));
import { make } from '../js/catalog.js';
// OLD=1: also rescore every result with js/_old.js (a copy of the original engine) so before/after use the same yardstick.
const Old = process.env.OLD ? await import('../js/_old.js') : null;
const cpu = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };
const seed = +(process.argv[2] || 7), rnd = random(seed);
const TYPES = ['bed', 'dresser', 'desk', 'chair', 'couch', 'armchair', 'coffee', 'tv', 'shelf', 'nightstand', 'side', 'dining', 'plant', 'bench', 'wardrobe', 'lamp', 'stool', 'box'];
function room(W, L, n, cuts = []) {
  const items = [];
  for (let i = 0; i < n; i++) {
    const it = make(TYPES[i % TYPES.length], { r: Math.floor(rnd() * 4) }), hw = it.w / 2 + 2;
    it.x = hw + rnd() * Math.max(1, W - 2 * hw); it.y = hw + rnd() * Math.max(1, L - 2 * hw); items.push(it);
  }
  return { W, L, H: 96, cuts, doors: [{ wall: 2, pos: W * .3, width: 32 }], windows: [{ wall: 0, pos: W * .6, width: 48 }, { wall: 1, pos: L * .4, width: 40 }], items, clutter: [] };
}
const ROOMS = [['small 120x140 5', room(120, 140, 5)], ['normal 200x170 8', room(200, 170, 8)], ['big 360x300 10', room(360, 300, 10)], ['huge 600x500 18', room(600, 500, 18)],
  ['L-big 480x400 14', room(480, 400, 14, [{ x0: 280, y0: 0, x1: 480, y1: 200 }])]];
const GOALS = [{ open: 1 }, { work: 1, light: .5 }, { social: 1, flow: .5 }];
const rows = []; let T = 0;
for (const [name, R] of ROOMS) for (const g of GOALS) {
  const plan = { goals: g }, t0 = cpu(), res = await layouts(R, { ...plan, seed: 11 }), t1 = cpu(), m = await moreLayouts(R, { ...plan, seed: 11 }, res), t2 = cpu();
  const sc = o => Old ? Old.cost(R, o.items, plan, new Map(R.items.map(i => [i.id, i]))).total : o.total, best = Math.min(...res.options.concat(m.options).map(sc), Infinity), b0 = Math.min(...res.options.map(sc), Infinity);
  rows.push(`${name.padEnd(18)} ${Object.keys(g)[0].padEnd(7)} layouts ${((t1 - t0) / 1000).toFixed(2).padStart(6)}s  more ${((t2 - t1) / 1000).toFixed(2).padStart(6)}s  opts ${res.options.length}+${m.options.length}  best1 ${b0.toFixed(1)}  bestAll ${best.toFixed(1)}  hard ${Math.min(...res.options.map(o => o.hard)).toFixed(2)}`);
  T += t2 - t0; console.log(rows[rows.length - 1]);
}
console.log('total', (T / 1000).toFixed(1) + 's');
