// Robustness test: random rooms of every type and shape, random people and phones, run through the whole pipeline
// (scan -> room -> furniture -> layouts -> decor -> plan drawing). Reports crashes, bad numbers and accuracy.
import { person, segOf, random, _int, setTilt } from './bench2.mjs';
// Usage: node tests/fuzz.mjs <rooms> <seed> [v]   env: FILTER=small|normal|big, HEIGHT=1 (user typed height), JSON=1, ONLY=3,5, DBGF=1
const A = await import('../js/scan.js'), C = await import('../js/path.js'), E = await import('../js/engine.js'), Rm = await import('../js/rooms.js'), K = await import('../js/furniture.js'), Ca = await import('../js/catalog.js'), D = await import('../js/decor.js'), Pr = await import('../js/prompt.js');
// 'Yard' was added after these random rooms were first drawn: leaving it out keeps every seed's rooms as they were
const INDOOR = Rm.ROOM_TYPES.filter(r => r.id !== 'yard');
const N = +(process.argv[2] || 20), S0 = +(process.argv[3] || 1), V = process.argv[4];
const SIZE = { sleep: [110, 190], kids: [100, 170], living: [140, 280], kitchen: [90, 220], dining: [110, 200], bath: [60, 130], utility: [60, 140], entry: [48, 140], storage: [36, 120], work: [96, 260], hobby: [100, 220], fitness: [120, 400], play: [130, 300], outdoor: [100, 260], hospitality: [150, 420], health: [110, 200], retail: [180, 500], education: [200, 420], worship: [250, 600], public: [250, 600], industrial: [250, 600], arts: [200, 400] };
const pc = (a, f) => a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * f))] : NaN;
function genRoom(rnd, type) {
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
import { score as scoreOne, SCORE, summary } from './score.mjs';
const clean = v => typeof v === 'function' ? undefined : Array.isArray(v) ? v.map(clean) : ArrayBuffer.isView(v) ? v : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x !== 'function').map(([k2, x]) => [k2, clean(x)])) : v;
const score = (R, f, k, out) => scoreOne(R, f, k, out, E);
const SH = [], SC = [], rows = [], fails = [], E2 = [], IOU = [], times = [], groups = {}; let crashes = 0, noroom = 0, ok = 0, skipped = 0;
const ONLY = process.env.ONLY ? process.env.ONLY.split(',').map(Number) : null;
for (let n = 0; n < N; n++) {
  if (ONLY && !ONLY.includes(n)) continue;
  const seed = S0 * 1000 + n, rnd = random(seed), type = INDOOR[Math.floor(rnd() * INDOOR.length)], R = genRoom(rnd, type), mode = ['still', 'walk', 'drift'][Math.floor(rnd() * 3)];
  const tag = `${n} ${type.name} ${R.W}x${R.L} h${R.H} ${R.cuts.length ? 'cuts' + R.cuts.length : 'rect'} items ${R.items.length} ${mode}`;
  try {
    const P = person(R, mode, seed); { let bad = 0, all = 0; for (let t = 0; t < P.T; t += .5) { all++; const [x, y] = P.at(t).o; if (x < 2 || y < 2 || x > R.W - 2 || y > R.L - 2 || R.cuts.some(c => x > c.x0 && x < c.x1 && y > c.y0 && y < c.y1) || R.items.some(i => { const r = E.rect(i); return x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1; })) bad++; } if (bad > all * .1) { skipped++; continue; } }
    const seg0 = segOf(P, R, random(seed * 7 + 3)), dark = rnd() < .15, people = rnd() < .2;
    const seg = (t, gw, gh) => { const g = seg0(t, gw, gh); if (dark && Math.sin(t * 1.3) > .6) for (let i = 0; i < g.cls.length; i++) if (rnd() < .5) g.cls[i] = Math.floor(rnd() * 150); if (people && Math.abs(Math.sin(t * .4)) > .8) { const x0 = Math.floor(rnd() * gw * .7); for (let y = Math.floor(gh * .2); y < gh; y++) for (let x = x0; x < x0 + gw * .2; x++) g.cls[y * gw + x] = 12; } return g; };
    C.cam.f = .76; const s = new A.Scan(process.env.HEIGHT ? { height: { h: P.camH * (1 + (rnd() - .5) * .14), sd: .05 } } : {}); let tilt = 0, tt = 0; setTilt(t => tilt); const follow = rnd() < .85; let job = null, done = 0; const DT = .2 + rnd() * .4, q0 = performance.now();
    for (let t = 0; t < P.T; t += .1) { if (follow) { const want = s.dark > 1 ? -.42 : s.dark === 0 ? (tt += .1, tt > 3 ? 0 : tilt) : tilt; if (s.dark > 1) tt = 0; tilt += Math.max(-.04, Math.min(.04, want - tilt)); } s.see(P.gray(t, 240, 320), 240, 320, P.sensed(t)); if (job && t >= done) { s.measured(job, job.r, 960, 1280); job = null; } if (!job) { job = s.take(); if (job) { job.r = seg(t, 48, 64); done = t + DT; } } }
    const q1 = performance.now(), f = s.finish(); times.push(performance.now() - q1);
    if (process.env.DBGF) console.log('noisy', s.fit.frames.filter(r => r.noisy).length, 'changes', s.fit.frames.map(r => r.changes.toFixed(0)).join(' '), 'dark', dark, 'people', people, 'pitch', P.at(5).p.toFixed(2));
    if (!f) { noroom++; fails.push(tag + ' -> no room (' + s.fit.frames.length + ' views, ' + s.fit.frames.filter(r => r.ok).length + ' with floor)'); continue; }
    if (process.env.DBGF) { console.log('fit n', f.n.map(v => v.toFixed(2)).join(' '), 'd', f.d.map(v => v.toFixed(2)).join(' '), 'camH', f.camH.toFixed(1), P.camH.toFixed(1), 'guessed', f.guessed, 'poly', JSON.stringify(f.poly)); const fr = s.fit.frames; console.log('frames', fr.length, 'ok', fr.filter(r => r.ok).length, 'pts/frame', fr.map(r => r.pts.length).join(' ')); console.log('true path?', 'start', R.s, 'mode', mode); }
    const out = s.things.result(), num = v => Number.isFinite(v);
    if (![f.W, f.L, f.camH].every(num) || f.W < 20 || f.L < 20 || f.W > 3000 || f.L > 3000) throw new Error('bad room numbers ' + JSON.stringify([f.W, f.L, f.camH]));
    for (const i of out.items) if (![i.x, i.y, i.w, i.d, i.h].every(num)) throw new Error('bad item ' + JSON.stringify(i));
    if (f.poly && f.poly.some(p => !p.every(num))) throw new Error('bad outline');
    // the rest of the app on this room
    const room = { W: f.W, L: f.L, cuts: f.cuts, poly: f.poly, ...s.fit.openings(), items: await E.settle({ W: f.W, L: f.L, cuts: f.cuts, poly: f.poly, doors: [], windows: [] }, out.items), clutter: out.clutter, kind: Rm.guessRoom(out.items.map(i => i.type))?.id || type.id };
    const plan = Pr.parse('more open space'); const res = await E.layouts(room, plan); if (!res || !Array.isArray(res.options ?? res)) throw new Error('layouts returned nothing');
    const adv = D.advice(room); if (!adv.length || adv.some(a => !a.n || /NaN|undefined/.test(a.n + a.why))) throw new Error('bad decor advice ' + JSON.stringify(adv.find(a => /NaN|undefined/.test(a.n + a.why))));
    const k = P.camH / f.camH, e = Math.max(Math.abs(f.W * k / (f.th && Math.abs(Math.sin(f.th)) > .7 ? R.L : R.W) - 1), Math.abs(f.L * k / (Math.abs(Math.sin(f.th)) > .7 ? R.W : R.L) - 1)), sc = Math.max(Math.abs(f.W / R.W - 1), Math.abs(f.L / R.L - 1), Math.abs(f.W / R.L - 1) < Math.abs(f.W / R.W - 1) ? Math.max(Math.abs(f.W / R.L - 1), Math.abs(f.L / R.W - 1)) : 0);
    const err = Math.min(Math.max(Math.abs(f.W / R.W - 1), Math.abs(f.L / R.L - 1)), Math.max(Math.abs(f.W / R.L - 1), Math.abs(f.L / R.W - 1)));
    score(R, f, P.camH / f.camH, out); if (process.env.DUMP) { const v8 = await import('node:v8'), fs = await import('node:fs'); fs.mkdirSync(process.env.DUMP, { recursive: true }); fs.writeFileSync(`${process.env.DUMP}/${S0}_${n}.bin`, v8.serialize({ R, k: P.camH / f.camH, fit: clean({ fit: { camH: f.camH, W: f.W, L: f.L, th: f.th, d: f.d, cuts: f.cuts }, frames: s.fit.frames.map(r => ({ pos: r.pos, free: r.free, obs: r.obs })) }), f: { W: f.W, L: f.L, camH: f.camH } })); }
    E2.push(err); (groups[type.group] ||= []).push(err); ok++; const kk = P.camH / f.camH, shp = Math.min(Math.max(Math.abs(f.W * kk / R.W - 1), Math.abs(f.L * kk / R.L - 1)), Math.max(Math.abs(f.W * kk / R.L - 1), Math.abs(f.L * kk / R.W - 1))), scl = f.camH / P.camH - 1; SH.push(shp); SC.push(Math.abs(scl)); rows.push({ n, H: R.H, scl, shp, err, area: R.W * R.L, mode, g: type.group }); void e; void sc;
    if (V) console.log(tag, `scale ${(scl * 100).toFixed(1)}% shape ${(shp * 100).toFixed(1)}% -> ${f.W}x${f.L}${f.poly ? ' poly' + f.poly.length : ''} err ${(err * 100).toFixed(1)}% items ${out.items.length}/${R.items.length} clutter ${out.clutter.length}/${R.clutter.length} ${Math.round(times.at(-1))}ms ${Math.round(q1 - q0)}ms scan`);
    if (err > .25) fails.push(tag + ` -> size off ${(err * 100).toFixed(0)}% (${f.W}x${f.L})`);
  } catch (x) { crashes++; fails.push(tag + ' -> CRASH ' + (x.stack || x).toString().split('\n').slice(0, 3).join(' | ')); }
}
console.log(`rooms ${N - skipped} (${skipped} skipped: simulated phone walked through furniture or walls): measured ${ok}, no room ${noroom}, crashes ${crashes} | size error median ${(pc(E2, .5) * 100).toFixed(1)}% p90 ${(pc(E2, .9) * 100).toFixed(1)}% max ${(pc(E2, 1) * 100).toFixed(1)}% | finish ms median ${Math.round(pc(times, .5))} max ${Math.round(pc(times, 1))}`);
console.log(`scale error median ${(pc(SC, .5) * 100).toFixed(1)}% p90 ${(pc(SC, .9) * 100).toFixed(1)}% | shape error median ${(pc(SH, .5) * 100).toFixed(1)}% p90 ${(pc(SH, .9) * 100).toFixed(1)}%`); for (const H of [84, 96, 102, 108, 120, 150]) { const a = rows.filter(r => r.H === H); if (a.length) console.log(` ceiling ${H}: n ${a.length} scale ${(pc(a.map(r => Math.abs(r.scl)), .5) * 100).toFixed(1)}% bias ${(pc(a.map(r => r.scl), .5) * 100).toFixed(1)}% shape ${(pc(a.map(r => r.shp), .5) * 100).toFixed(1)}%`); }
console.log('by group:', Object.entries(groups).map(([g, a]) => `${g} ${a.length}:${(pc(a, .5) * 100).toFixed(0)}%`).join(' '));
const SM = summary();
console.log(`furniture precision ${SM.furnPrec}% recall ${SM.furnRecall}% (${SCORE.fTP}/${SCORE.fi} found, ${SCORE.fCov}/${SCORE.ft} true) | clutter precision ${SM.clutPrec}% recall ${SM.clutRecall}% (${SCORE.cTP}/${SCORE.ci} found, ${SCORE.cCov}/${SCORE.ct} true) | clutter mistaken for furniture ${SM.clutAsFurn} found (${SM.clutAsFurnMissed} true piles missed that way, ${SM.clutAsFurnPct}%) | furniture mistaken for clutter ${SM.furnAsClut} found (${SM.furnAsClutMissed} true pieces missed that way, ${SM.furnAsClutPct}%)`);
for (const f of fails) console.log('  ' + f);
if (process.env.JSON) console.log('JSON ' + JSON.stringify({ rooms: N - skipped, measured: ok, noroom, crashes, median: +(pc(E2, .5) * 100).toFixed(1), p90: +(pc(E2, .9) * 100).toFixed(1), max: +(pc(E2, 1) * 100).toFixed(1), scaleP90: +(pc(SC, .9) * 100).toFixed(1), shapeP90: +(pc(SH, .9) * 100).toFixed(1), shapeMax: +(pc(SH, 1) * 100).toFixed(1), ...SM }));

if (crashes) process.exitCode = 1;
