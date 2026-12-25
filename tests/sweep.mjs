// Large sweep: one simulated scan per line of output, with everything needed to say what limited that scan.
// Usage: node tests/sweep.mjs <count> <worker> <workers> <out.jsonl>
import fs from 'node:fs';
import { person, segOf, random, _int, setTilt } from './bench2.mjs';
import { genRoom } from './gen.mjs';
import { score } from './score.mjs';
const A = await import('../js/scan.js'), C = await import('../js/path.js'), E = await import('../js/engine.js'), Rm = await import('../js/rooms.js'), D = await import('../js/decor.js'), Pr = await import('../js/prompt.js'), Ca = await import('../js/catalog.js');
const [N, me, of] = process.argv.slice(2, 5).map(Number), OUT = process.argv[5], T = Rm.ROOM_TYPES.filter(r => r.id !== 'yard');
const have = new Set(fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l).i) : []);
const GOALS = ['more open space', 'more counter space', 'better flow', 'more storage', 'a better place to work', 'room for guests'];
const r1 = (v, k = 10) => Math.round(v * k) / k, inCut = (R, x, y) => R.cuts.some(c => x > c.x0 && x < c.x1 && y > c.y0 && y < c.y1);
function setup(i) {
  const type = T[i % T.length], pass = Math.floor(i / T.length), band = pass === 0 ? 'native' : pass === 1 ? ['small', 'normal', 'big'][i % 3] : ['big', 'normal', 'native'][i % 3];
  const mode = ['walk', 'still', 'drift'][(i + pass) % 3];
  for (let t = 0; t < 60; t++) {
    const seed = 7000000 + i * 100 + t, rnd = random(seed); if (band === 'native') delete process.env.FILTER; else process.env.FILTER = band;
    const messy = random(seed + 5)() < .4; if (messy) process.env.MESSY = '1'; else delete process.env.MESSY;
    const R = genRoom(rnd, type), P = person(R, mode, seed); let bad = 0, all = 0;
    for (let q = 0; q < P.T; q += .5) { all++; const [x, y] = P.at(q).o; if (x < 2 || y < 2 || x > R.W - 2 || y > R.L - 2 || inCut(R, x, y) || R.items.some(it => { const r = E.rect(it); return x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1; })) bad++; }
    if (bad <= all * .1) return { type, band, mode, seed, rnd, messy, R, P, tries: t };
  }
  return null;
}
async function sim(i) {
  const S0 = setup(i); if (!S0) return { i, unplaced: 1, type: T[i % T.length].name };
  const { type, band, mode, seed, rnd, messy, R, P } = S0, S = _int.scene(R);
  const seg0 = segOf(P, R, random(seed * 7 + 3)), dark = rnd() < .15, people = rnd() < .2, follow = rnd() < .85, typed = rnd() < .75, herr = (rnd() - .5) * .14;
  const o = { i, seed, type: type.name, group: type.group, band, mode, messy, dark, people, follow, typed, herr: typed ? r1(herr, 1000) : null, W: R.W, L: R.L, H: R.H, cuts: R.cuts.length, nItems: R.items.length, nClut: R.clutter.length };
  const seg = (t, gw, gh) => { const g = seg0(t, gw, gh); if (dark && Math.sin(t * 1.3) > .6) for (let k = 0; k < g.cls.length; k++) if (rnd() < .5) g.cls[k] = Math.floor(rnd() * 150); if (people && Math.abs(Math.sin(t * .4)) > .8) { const x0 = Math.floor(rnd() * gw * .7); for (let y = Math.floor(gh * .2); y < gh; y++) for (let x = x0; x < x0 + gw * .2; x++) g.cls[y * gw + x] = 12; } return g; };
  // what each labelled view could really see: pixels per thing, and how far away each wall's floor line was
  const seen = R.items.concat(R.clutter).map(() => ({ px: 0, max: 0, views: 0, near: 1e9 })), foot = [0, 1, 2, 3].map(() => ({ n: 0, near: 1e9 })); let floorViews = 0, cutFoot = 0; const poses = [];
  const look = t => { const a = P.at(t), Q = _int.poseOf(a.h, a.p, a.r), F = P.f * 1280, cnt = new Map(); let fl = 0; const prev = new Array(48).fill(null);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 48; x++) { const u = ((x + .5) / 48 * 960 - 480) / F, v = (640 - (y + .5) / 64 * 1280) / F, d = [0, 1, 2].map(k => Q.fwd[k] + u * Q.right[k] + v * Q.up[k]), [l, k, id] = _int.cast(R, S, a.o, d[0], -d[1], d[2]);
      if (id >= 10 && id < 50 || id >= 1010) { const n = id >= 1010 ? R.items.length + id - 1010 : id - 10, c = cnt.get(n) || [0, 1e9]; c[0]++; c[1] = Math.min(c[1], k); cnt.set(n, c); }
      if (l === 2) { fl++; if (prev[x] && prev[x][0] === 1) { const px = a.o[0] + k * d[0], py = a.o[1] - k * d[1], e = [py, R.W - px, R.L - py, px], w = e.indexOf(Math.min(...e)), dist = Math.hypot(px - a.o[0], py - a.o[1]); if (e[w] < 14 + dist * .12) { foot[w].n++; foot[w].near = Math.min(foot[w].near, dist); } else cutFoot++; } }
      prev[x] = [l]; }
    for (const [n, [c, k]] of cnt) if (seen[n]) { seen[n].px += c; seen[n].max = Math.max(seen[n].max, c); if (c > 5) seen[n].views++; seen[n].near = Math.min(seen[n].near, k); } if (fl > 30) floorViews++; };
  C.cam.f = .76; const s = new A.Scan(typed ? { height: { h: P.camH * (1 + herr), sd: .05 } } : {}); let tilt = 0, tt = 0, darkT = 0, job = null, done = 0; setTilt(() => tilt); const DT = .2 + rnd() * .4;
  for (let t = 0; t < P.T; t += .1) {
    if (follow) { const want = s.dark > 1 ? -.42 : s.dark === 0 ? (tt += .1, tt > 3 ? 0 : tilt) : tilt; if (s.dark > 1) tt = 0; tilt += Math.max(-.04, Math.min(.04, want - tilt)); } if (s.dark > 1) darkT += .1;
    s.see(P.gray(t, 240, 320), 240, 320, P.sensed(t)); if (job && t >= done) { s.measured(job, job.r, 960, 1280); job = null; } if (!job) { job = s.take(); if (job) { job.r = seg(t, 48, 64); poses.push([job.key, P.at(t).o.slice(0, 2)]); look(t); done = t + DT; } }
  }
  const FR = s.fit.frames; o.views = FR.length; o.floorViews = FR.filter(f => f.ok).length; o.trueFloorViews = floorViews; o.noisy = FR.filter(f => f.noisy).length; o.hintSecs = r1(darkT); o.foot = foot.map(f => [f.n, f.n ? Math.round(f.near) : null]); o.cutFoot = cutFoot;
  const q1 = performance.now(), f = s.finish(); o.finishMs = Math.round(performance.now() - q1);
  if (!f) { o.noroom = 1; return o; }
  const out = s.things.result(), k = P.camH / f.camH; o.fW = f.W; o.fL = f.L; o.guessed = f.guessed; o.sd = r1(f.sd, 1000); o.fCuts = f.cuts.length; o.poly = f.poly ? f.poly.length : 0; o.camErr = r1(f.camH / P.camH - 1, 1000);
  o.warned = !!(f.guessed || o.floorViews < o.views * .3 || f.sd > .08);
  const E4 = (w, l) => { const a = Math.max(Math.abs(w / R.W - 1), Math.abs(l / R.L - 1)), b = Math.max(Math.abs(w / R.L - 1), Math.abs(l / R.W - 1)); return Math.min(a, b); };
  o.err = r1(E4(f.W, f.L), 1000); o.shape = r1(E4(f.W * k, f.L * k), 1000);
  const turned = Math.max(Math.abs(f.W * k / R.W - 1), Math.abs(f.L * k / R.L - 1)) > Math.max(Math.abs(f.W * k / R.L - 1), Math.abs(f.L * k / R.W - 1)); o.shW = r1((turned ? f.L : f.W) * k / R.W - 1, 1000); o.shL = r1((turned ? f.W : f.L) * k / R.L - 1, 1000);
  // walking path: measured against true
  const tr = new Map(poses), pr = FR.map(r => [r.pos, tr.get(r.key)]).filter(p => p[1]); let a = 0, b = 0; for (let n = 1; n < pr.length; n++) { a += Math.hypot(pr[n][0][0] - pr[n - 1][0][0], pr[n][0][1] - pr[n - 1][0][1]) * P.camH; b += Math.hypot(pr[n][1][0] - pr[n - 1][1][0], pr[n][1][1] - pr[n - 1][1][1]); }
  o.pathTrue = Math.round(b); o.pathRatio = r1(b ? a / b : 1, 1000);
  { const m = q => [0, 1].map(d => pr.reduce((z, p) => z + p[q][d], 0) / pr.length), ma = m(0), mb = m(1); let se = 0; for (const [p, q] of pr) se += ((p[0] - ma[0]) * P.camH - (q[0] - mb[0])) ** 2 + ((p[1] - ma[1]) * P.camH + (q[1] - mb[1])) ** 2; o.pathRms = r1(Math.sqrt(se / pr.length)); }
  const sc = score(R, f, k, out, E);
  if (sc) {
    const { map, T: TT } = sc, inP = (x, y) => { if (f.poly) { let z = false; for (let a2 = 0, b2 = f.poly.length - 1; a2 < f.poly.length; b2 = a2++) { const [xa, ya] = f.poly[a2], [xb, yb] = f.poly[b2]; if (ya > y !== yb > y && x < (xb - xa) * (y - ya) / (yb - ya) + xa) z = !z; } return z; } return x > 0 && y > 0 && x < f.W && y < f.L && !f.cuts.some(c => x > c.x0 && x < c.x1 && y > c.y0 && y < c.y1); };
    let I = 0, U = 0, extra = 0, miss = 0; const st = 4, key = (x, y) => Math.round(x / st) * 4096 + Math.round(y / st), G = new Set(); for (let x = 1; x < f.W * k; x += st) for (let y = 1; y < f.L * k; y += st) if (inP(x / k, y / k)) { const [X, Y] = map(x, y); G.add(key(X, Y)); if (!(X > 0 && Y > 0 && X < R.W && Y < R.L && !inCut(R, X, Y))) extra++; }
    for (let x = 1; x < R.W; x += st) for (let y = 1; y < R.L; y += st) if (!inCut(R, x, y)) { let h = false; for (let dx = -1; dx < 2 && !h; dx++) for (let dy = -1; dy < 2 && !h; dy++) h = G.has(key(x, y) + dx * 4096 + dy); if (!h) miss++; } const full = Math.max(1, (R.W * R.L - R.cuts.reduce((z, c) => z + (c.x1 - c.x0) * (c.y1 - c.y0), 0)) / st / st); o.extra = r1(extra / full, 1000); o.missing = r1(miss / full, 1000); void I; void U;
    const hits = new Map(); for (const [n, g] of sc.found.entries()) if (g.hit >= 0) hits.set(g.hit, [...(hits.get(g.hit) || []), [g.cat, n]]);
    o.things = TT.map((t, n) => { const it = R.items[n], v = seen[n] || {}, h = hits.get(n) || [], fi = h.filter(z => z[0] === 'f').map(z => out.items[z[1]]), c = R.clutter[n - R.items.length]; const z = { c: t.cat, t: it ? it.type : 'clutter', nm: it ? Ca.cat(it).label : 'floor pile', w: Math.round(t.b.x1 - t.b.x0), d: Math.round(t.b.y1 - t.b.y0), h: Math.round(it ? it.h : c[4]), max: v.max, views: v.views, near: v.near < 1e8 ? Math.round(v.near) : null };
      if (t.cat === 'f') { if (fi.length) { z.f = 1; z.as = fi[0].type; const big = Math.max(fi[0].w, fi[0].d) * k; z.szErr = r1(big / Math.max(z.w, z.d) - 1, 100); z.dup = fi.length; } else if (h.length) z.asClutter = 1; } else { if (sc.covC.includes(n) || h.some(y => y[0] === 'c')) z.f = 1; else if (fi.length) { z.asFurn = 1; z.as = fi[0].type; } } return z; });
    o.ghosts = sc.found.map((g, n) => [g, n]).filter(([g]) => g.hit < 0).map(([g, n]) => g.cat === 'f' ? { c: 'f', t: out.items[n].type, w: Math.round(out.items[n].w), d: Math.round(out.items[n].d), h: Math.round(out.items[n].h) } : { c: 'c' });
    const op = s.fit.openings(), at = (r, W, L, w) => w.wall % 2 ? [w.wall === 1 ? W : 0, w.pos] : [w.pos, w.wall === 2 ? L : 0]; o.open = {};
    for (const kd of ['doors', 'windows']) { const fp = op[kd].map(w => map(...at(0, f.W, f.L, w).map(v => v * k))), used = new Set(); let hit = 0; for (const w of R[kd]) { const [x, y] = at(0, R.W, R.L, w); if (inCut(R, x + (w.wall === 1 ? -3 : w.wall === 3 ? 3 : 0), y + (w.wall === 2 ? -3 : w.wall === 0 ? 3 : 0))) continue; o.open[kd + 'True'] = (o.open[kd + 'True'] || 0) + 1; const j = fp.findIndex((p, n) => !used.has(n) && Math.hypot(p[0] - x, p[1] - y) < 24 + .06 * Math.max(R.W, R.L)); if (j >= 0) { used.add(j); hit++; } } o.open[kd] = hit; o.open[kd + 'Ghost'] = fp.length - used.size; }
  } else o.unmatched = 1;
  // the rest of the app
  const goal = GOALS[Math.floor(i / 3) % GOALS.length], room = { W: f.W, L: f.L, cuts: f.cuts, poly: f.poly, ...s.fit.openings(), items: await E.settle({ W: f.W, L: f.L, cuts: f.cuts, poly: f.poly, doors: [], windows: [] }, out.items), clutter: out.clutter }; room.kind = Rm.guessRoom(out.items.map(x => x.type))?.id; o.kindOk = room.kind === type.id; o.kindGroupOk = Rm.ROOM[room.kind]?.group === type.group; o.kindAs = Rm.ROOM[room.kind]?.name || null;
  const c0 = process.cpuUsage(), res = await E.layouts(room, Pr.parse(goal)); const c1 = process.cpuUsage(c0); o.goal = goal; o.layoutMs = Math.round((c1.user + c1.system) / 1000); const op2 = res.options || []; o.options = op2.length;
  const adv = D.advice(room); o.advice = adv.length; o.badAdvice = adv.some(x => !x.n || /NaN|undefined/.test(x.n + x.why)) ? 1 : 0;
  // what if the phone's movement had been followed perfectly? Same views, same labels, true positions.
  try { for (let n = 0; n < FR.length; n++) { const p = tr.get(FR[n].key), p0 = tr.get(FR[0].key); if (!p) continue; FR[n].pos = [(p[0] - p0[0]) / P.camH, -(p[1] - p0[1]) / P.camH]; if (n) { const b2 = tr.get(FR[n - 1].key); if (b2) FR[n].move = { x: (p[0] - b2[0]) / P.camH, y: -(p[1] - b2[1]) / P.camH, s: .01 }; } FR[n].f = 0; } const g = s.fit.solve(true); if (g) { const kk = P.camH / g.camH; o.shapeTracked = r1(E4(g.W * kk, g.L * kk), 1000); } } catch (x) { o.oracleFail = String(x).slice(0, 80); }
  return o;
}
// 'openings' mode: how well could each door and window really be seen (most pixels in one view, and how many views)? Fast, no scan.
if (process.argv[6] === 'openings') {
  const L = _int; for (let i = me; i < N; i += of) {
    const S0 = setup(i); if (!S0) continue; const { R, P } = S0, S = L.scene(R), all = [...R.doors.map(d => ['doors', d]), ...R.windows.map(d => ['windows', d])], best = all.map(() => 0), views = all.map(() => 0); setTilt(() => 0);
    for (let t = 0; t < P.T; t += .5) { const a = P.at(t), Q = L.poseOf(a.h, a.p, a.r), F = P.f * 1280, c = all.map(() => 0);
      for (let y = 0; y < 64; y++) for (let x = 0; x < 48; x++) { const u = ((x + .5) / 48 * 960 - 480) / F, v = (640 - (y + .5) / 64 * 1280) / F, d = [0, 1, 2].map(k => Q.fwd[k] + u * Q.right[k] + v * Q.up[k]), [l, k] = L.cast(R, S, a.o, d[0], -d[1], d[2]); if (l !== 4 && l !== 5) continue;
        const px = a.o[0] + k * d[0], py = a.o[1] - k * d[1]; all.forEach(([kd, w], n) => { if ((kd === 'doors') !== (l === 5)) return; const [on, along] = w.wall % 2 ? [Math.abs(px - (w.wall === 1 ? R.W : 0)), py] : [Math.abs(py - (w.wall === 2 ? R.L : 0)), px]; if (on < 1 && Math.abs(along - w.pos) <= w.width / 2) c[n]++; }); }
      c.forEach((v, n) => { best[n] = Math.max(best[n], v); if (v >= 40) views[n]++; }); }
    const ok = all.map(([kd, w], n) => best[n] >= 60 && views[n] >= 2); fs.appendFileSync(OUT, JSON.stringify({ i, doorsSeen: all.filter(([kd], n) => kd === 'doors' && ok[n]).length, windowsSeen: all.filter(([kd], n) => kd === 'windows' && ok[n]).length }) + '\n');
  } process.exit(0);
}
for (let i = me; i < N; i += of) { if (have.has(i)) continue; const t = performance.now(); let o; try { o = await sim(i); } catch (x) { o = { i, crash: (x.stack || String(x)).split('\n').slice(0, 3).join(' | '), type: T[i % T.length].name }; } o.secs = r1((performance.now() - t) / 1000); fs.appendFileSync(OUT, JSON.stringify(o) + '\n'); }
