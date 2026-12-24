// Random test rooms (same generator as fuzz.mjs), shared with sweep.mjs.
import { random } from './bench2.mjs';
const K = await import('../js/furniture.js'), Ca = await import('../js/catalog.js');
const SIZE = { sleep: [110, 190], kids: [100, 170], living: [140, 280], kitchen: [90, 220], dining: [110, 200], bath: [60, 130], utility: [60, 140], entry: [48, 140], storage: [36, 120], work: [96, 260], hobby: [100, 220], fitness: [120, 400], play: [130, 300], outdoor: [100, 260], hospitality: [150, 420], health: [110, 200], retail: [180, 500], education: [200, 420], worship: [250, 600], public: [250, 600], industrial: [250, 600], arts: [200, 400] };
export function genRoom(rnd, type) {
  let [lo, hi] = SIZE[type.group] || [100, 250]; if (process.env.FILTER === 'small') [lo, hi] = [44, 100]; if (process.env.FILTER === 'normal') [lo, hi] = [110, 320]; if (process.env.FILTER === 'big') [lo, hi] = [300, 720];
  const W = Math.round(lo + rnd() * (hi - lo)), L = Math.round(Math.max(lo * .8, Math.min(hi, W * (.6 + rnd() * .8)))), H = [84, 96, 96, 96, 102, 108, 120, 150][Math.floor(rnd() * 8)];
  const cuts = [], sh = rnd(), big = W > 110 && L > 110;
  if (big && sh < .14) cuts.push({ x0: Math.round(W * .6), y0: 0, x1: W, y1: Math.round(L * .4) });
  else if (big && sh < .24) cuts.push({ x0: Math.round(W * .35), y0: 0, x1: Math.round(W * .65), y1: Math.round(L * .3) });
  else if (big && sh < .32) cuts.push({ x0: 0, y0: Math.round(L * .65), x1: Math.round(W * .25), y1: L }, { x0: Math.round(W * .75), y0: Math.round(L * .65), x1: W, y1: L });
  else if (big && sh < .40) { const a = Math.round(Math.min(W, L) * .3); for (let i = 0; i * 4 < a; i++) cuts.push({ x0: W - a + i * 4, y0: 0, x1: W - a + i * 4 + 4, y1: i * 4 + 2 }); }
  const inCut = (x, y) => cuts.some(c => x > c.x0 - 2 && x < c.x1 + 2 && y > c.y0 - 2 && y < c.y1 + 2);
  const doors = [], windows = [], used = [];
  for (let i = 0, n = 1 + Math.floor(rnd() * 2); i < n; i++) { const wall = Math.floor(rnd() * 4), len = wall % 2 ? L : W; if (len < 50) continue; doors.push({ wall, pos: 20 + rnd() * (len - 40), width: 32 }); }
  for (let i = 0, n = Math.floor(rnd() * 4); i < n; i++) { const wall = Math.floor(rnd() * 4), len = wall % 2 ? L : W; if (len < 60) continue; windows.push({ wall, pos: 24 + rnd() * (len - 48), width: 24 + Math.round(rnd() * 36) }); }
  const bases = [...new Set([...type.has, ...(type.has.length ? [] : ['shelf']), 'plant', 'lamp', 'side', 'shelf', 'chair', 'dresser', 'bin', 'other'].filter(b => Ca.CATALOG[b]))];
  const items = [], want = Math.floor(rnd() * Math.min(12, W * L / 2500));
  for (let t = 0; t < want * 6 && items.length < want; t++) {
    const b = bases[Math.min(bases.length - 1, Math.floor(rnd() ** 1.6 * bases.length))], ks = Object.entries(K.KINDS).filter(([, k]) => k.base === b), id = ks.length ? ks[Math.floor(rnd() * ks.length)][0] : b, c = Ca.cat({ type: K.KINDS[id]?.base || id, kind: K.KINDS[id] ? id : undefined });
    if (c.w > W * .7 || c.d > L * .7 || c.w > 200) continue; const r = Math.floor(rnd() * 4), hw = (r % 2 ? c.d : c.w) / 2, hd = (r % 2 ? c.w : c.d) / 2, wallish = (c.wall ?? .5) > .5;
    let x, y; if (wallish) { x = [hw + 1 + rnd() * (W - 2 * hw - 2), W - hw - 1, hw + 1 + rnd() * (W - 2 * hw - 2), hw + 1][r]; y = [hd + 1, hd + 1 + rnd() * (L - 2 * hd - 2), L - hd - 1, hd + 1 + rnd() * (L - 2 * hd - 2)][r]; } else { x = hw + 20 + rnd() * (W - 2 * hw - 40); y = hd + 20 + rnd() * (L - 2 * hd - 40); }
    const R = { x0: x - hw, y0: y - hd, x1: x + hw, y1: y + hd }; if (!(R.x0 >= 0 && R.y0 >= 0 && R.x1 <= W && R.y1 <= L) || used.some(u => R.x0 < u.x1 + 6 && R.x1 > u.x0 - 6 && R.y0 < u.y1 + 6 && R.y1 > u.y0 - 6) || [[R.x0, R.y0], [R.x1, R.y0], [R.x0, R.y1], [R.x1, R.y1], [x, y]].some(p => inCut(...p))) continue;
    used.push(R); items.push(Ca.make(id, { x, y, r }));
  }
  const clutter = []; for (let i = 0, n = rnd() < .5 ? 0 : Math.floor(rnd() * 4); i < n; i++) { const w = 12 + rnd() * 24, d = 10 + rnd() * 20, x = 10 + rnd() * (W - w - 20), y = 10 + rnd() * (L - d - 20), R = { x0: x, y0: y, x1: x + w, y1: y + d }; if (used.some(u => R.x0 < u.x1 + 4 && R.x1 > u.x0 - 4 && R.y0 < u.y1 + 4 && R.y1 > u.y0 - 4) || inCut(x, y) || inCut(x + w, y + d)) continue; used.push(R); clutter.push([x, y, x + w, y + d, 3 + rnd() * 9]); }
  // a standing spot with room to turn
  let s = null; for (let t = 0; t < 400 && !s; t++) { const x = W * (.25 + rnd() * .5), y = L * (.25 + rnd() * .5); if (!inCut(x, y) && !used.some(u => x > u.x0 - 26 && x < u.x1 + 26 && y > u.y0 - 26 && y < u.y1 + 26)) s = { x, y }; }
  if (process.env.MESSY) { // more, varied floor clutter, from its own random stream so default rooms stay the same
    const r2 = random(Math.round(W * 131 + L * 17 + H)), sp = s || { x: W / 2, y: L / 2 }, n = 2 + Math.floor(r2() * (2 + Math.min(8, W * L / 6000)));
    for (let t = 0, got = 0; t < n * 12 && got < n; t++) {
      const w = 10 + r2() * 30, d = 8 + r2() * 22, h = 2 + r2() * 14, nearWall = r2() < .3, x = nearWall ? (r2() < .5 ? 2 + r2() * 4 : W - w - 2 - r2() * 4) : 8 + r2() * (W - w - 16), y = nearWall && r2() < .5 ? 2 + r2() * 4 : 8 + r2() * (L - d - 16);
      const R = { x0: x, y0: y, x1: x + w, y1: y + d }; if (R.x0 < 0 || R.y0 < 0 || R.x1 > W || R.y1 > L) continue;
      if (used.some(u => R.x0 < u.x1 + 4 && R.x1 > u.x0 - 4 && R.y0 < u.y1 + 4 && R.y1 > u.y0 - 4) || inCut(x, y) || inCut(x + w, y + d) || inCut(x + w, y) || inCut(x, y + d) || (sp.x > x - 28 && sp.x < x + w + 28 && sp.y > y - 28 && sp.y < y + d + 28)) continue;
      used.push(R); got++; const c = [x, y, x + w, y + d, h];
      if (r2() < .3 && w > 16) { const ex = [x + w * .3, y + d * .5, x + w * 1.0 + 4, y + d * 1.0 + 4, Math.max(2, h * .6)]; if (ex[2] < W - 1 && ex[3] < L - 1 && !inCut(ex[2], ex[3])) { c[5] = [ex]; c[2] = Math.max(c[2], ex[2]); c[3] = Math.max(c[3], ex[3]); c.irregular = 1; } }
      clutter.push(c);
    }
  }
  return { W, L, H, cuts, doors, windows, items, clutter, s: s || { x: W / 2, y: L / 2 }, type: type.id };
}
