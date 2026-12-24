// Scan, then do what the app asks, then give the tape numbers it asks for. Three results per room, never mixed:
//   a  the scan on its own
//   b  after the rescans and questions the app asked for
//   c  after the tape measurements it asked for
// Usage: node tests/guided.mjs <rooms> <seed> <out.jsonl>   (rooms already in the file are skipped, so it can run in parts)
//        node tests/guided.mjs report <out.jsonl> [...]
import fs from 'node:fs'; import v8 from 'node:v8';
import { person, segOf, random, obey, setTilt } from './bench2.mjs';
import { genRoom } from './gen.mjs';
const A = await import('../js/scan.js'), C = await import('../js/path.js'), Rm = await import('../js/rooms.js'), Ca = await import('../js/catalog.js');
const KINDS = ['small', 'normal', 'big', 'arch'], TAPE_SD = .125, DT = .4;

function setup(i, seed0) {
  const kind = KINDS[i % 4];
  for (let t = 0; t < 60; t++) {
    const seed = seed0 + i * 1009 + t, rnd = random(seed), type = Rm.ROOM_TYPES[Math.floor(random(seed + 1)() * Rm.ROOM_TYPES.length)];
    process.env.FILTER = kind === 'arch' ? 'normal' : kind; if (random(seed + 5)() < .4) process.env.MESSY = '1'; else delete process.env.MESSY;
    const R = genRoom(rnd, type); if (kind === 'arch' && !addArch(R, random(seed + 9))) continue;
    const P = person(R, ['walk', 'still', 'drift'][(i + (i >> 2)) % 3], seed), M = R.main || R; let bad = 0, all = 0;
    for (let q = 0; q < P.T; q += .5) { all++; const [x, y] = P.at(q).o; if (x < 2 || y < 2 || x > M.W - 2 || y > M.L - 2) bad++; }
    if (bad <= all * .1) return { kind, seed, R, P, type: type.name };
  }
  return null;
}
// A wide opening in one wall into a second space. The room being measured is the first part only (R.main).
function addArch(R, rnd) {
  if (R.cuts.length) return false; const side = rnd() < .5 ? 2 : 1, len = side === 2 ? R.W : R.L; if (len < 130) return false;
  const gap = Math.round(60 + rnd() * Math.min(120, len - 108)), a = Math.round(24 + rnd() * (len - gap - 48)), deep = Math.round(80 + rnd() * 120), main = { W: R.W, L: R.L }, at = side === 2 ? R.L : R.W;
  const stub = (u0, u1) => side === 2 ? { x0: u0, x1: u1, y0: at, y1: at + 4 } : { x0: at, x1: at + 4, y0: u0, y1: u1 };
  R.cuts = [stub(0, a), stub(a + gap, len)]; R.doors = R.doors.filter(d => d.wall !== side); R.windows = R.windows.filter(d => d.wall !== side);
  if (side === 2) R.L += deep + 4; else R.W += deep + 4;
  if (deep > 100) R.items.push(Ca.make('shelf', side === 2 ? { x: a + gap / 2, y: R.L - 8, r: 2 } : { x: R.W - 8, y: a + gap / 2, r: 1 }));
  R.main = main; R.arch = { side, gap, a, deep }; return true;
}
async function room(i, seed0) {
  const S = setup(i, seed0); if (!S) return { i, unplaced: 1 };
  const { kind, seed, R, P, type } = S, M = R.main || R, rnd = random(seed + 11), dark = rnd() < .15, typed = rnd() < .75, herr = (rnd() - .5) * .14, seg = segOf(P, R, random(seed * 7 + 3));
  C.cam.f = .76; const s = new A.Scan(typed ? { height: { h: P.camH * (1 + herr), sd: .05 } } : {}); let lit = false, tilt = 0; setTilt(() => tilt);
  const film = first => {
    let job = null, done = 0, tt = 0;
    for (let t = 0; t < P.T; t += .1) {
      if (first) { const want = s.dark > 1 ? -.42 : s.dark === 0 ? (tt += .1, tt > 3 ? 0 : tilt) : tilt; if (s.dark > 1) tt = 0; tilt += Math.max(-.04, Math.min(.04, want - tilt)); }
      s.see(P.gray(t, 240, 320), 240, 320, P.sensed(t)); if (job && t >= done) { s.measured(job, job.r, 960, 1280); job = null; }
      if (!job) { job = s.take(); if (job) { const g = seg(t, 48, 64); if (dark && !lit && Math.sin(t * 1.3) > .6) for (let k = 0; k < g.cls.length; k++) if (rnd() < .5) g.cls[k] = Math.floor(rnd() * 150); job.r = g; done = t + DT; } }
    }
    if (job) s.measured(job, job.r, 960, 1280); tilt = 0;
  };
  const measure = f => {
    if (!f) return { fail: 1, err: 1 };
    const opts = [[f.W / M.W - 1, f.L / M.L - 1, false], [f.W / M.L - 1, f.L / M.W - 1, true]].sort((a, b) => Math.max(Math.abs(a[0]), Math.abs(a[1])) - Math.max(Math.abs(b[0]), Math.abs(b[1])));
    const [eW, eL] = opts[0], u = s.fit.uncertainty(f), r = v => Math.round(v * 1e5) / 1e5;
    return { err: r(Math.max(Math.abs(eW), Math.abs(eL))), eW: r(eW), eL: r(eL), uW: r(u.W), uL: r(u.L), scale: r(u.scale), sides: u.sides.map(x => [x.n, r(x.se), r(x.spread || 0), r(x.share)]), ext: [0, 1, 2, 3].map(k => r(f.d[k] + f.d[(k + 2) % 4])), feat: u.feat, W: f.W, L: f.L };
  };
  const o = { i, seed, kind, type, TW: M.W, TL: M.L, arch: R.arch || null, dark, typed, asks: [] }, t0 = Date.now();
  film(true); let f = s.finish(); o.a = measure(f);
  if (process.env.DUMP && f) fs.writeFileSync(`${process.env.DUMP}/${seed0}-${i}.bin`, v8.serialize({ fit: { ...s.fit, frames: s.fit.frames.map(({ key, ...r }) => r), loops: s.fit.loops }, M, arch: R.arch || null })); let n = 0, req;
  while (f && n < 5 && (req = s.ask(false)) && req.kind !== 'tape') {
    n++; o.asks.push(req.id);
    if (req.kind === 'yesno') {
      // the person knows their room: an opening is "not part of it" when the wall it is in is the one with the archway
      const dx = Math.sin(req.az), dy = -Math.cos(req.az), facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0), yes = !(R.arch && facing === R.arch.side);
      o.asks[o.asks.length - 1] += yes ? '=yes' : '=no'; s.reply(req, yes);
    } else { if (req.kind === 'light') lit = true; const last = P.at(P.T); s.resume(); obey(P, req, last); s.reply(req, true); film(false); }
    f = s.finish() || null;
  }
  o.b = measure(f); o.b.asks = n;
  let tapes = 0;
  while (f && (req = s.ask(false)) && tapes < 2) {
    if (req.kind !== 'tape') { s.asked.push(req.id); continue; }
    const dx = Math.sin(req.az), dy = -Math.cos(req.az), truth = Math.abs(dx) > Math.abs(dy) ? M.W : M.L, g = Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
    // a number the app doubts is measured again and given a second time
    tapes++; o.asks.push(req.id); if (!s.reply(req, truth + TAPE_SD * g)) { o.asks[o.asks.length - 1] += '=twice'; s.reply(req, truth + TAPE_SD * g); }
    f = s.finish();
  }
  o.c = measure(f); o.c.asks = n + tapes; o.c.tapes = tapes; o.secs = Math.round((Date.now() - t0) / 1000);
  return o;
}
function report(files) {
  const R = files.flatMap(f => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))).filter(o => o.a);
  const q = (v, f) => [...v].sort((a, b) => a - b)[Math.min(v.length - 1, Math.floor(v.length * f))], pc = v => (v * 100).toFixed(2) + '%', sh = (v, t) => Math.round(v.filter(x => x <= t).length / v.length * 100) + '%';
  const NAME = { a: '(a) scan alone      ', b: '(b) after rescans   ', c: '(c) after tape      ' };
  console.log('room  kind    true size     a        b        c      asks');
  for (const o of R) console.log(String(o.i).padStart(3), o.kind.padEnd(7), `${o.TW}x${o.TL}`.padEnd(10), ['a', 'b', 'c'].map(k => (o[k].fail ? 'none' : pc(o[k].err)).padStart(8)).join(' '), ' ', o.asks.join(' '));
  for (const kind of ['all', ...KINDS]) {
    const S = R.filter(o => kind === 'all' || o.kind === kind); if (!S.length) continue; console.log(`\n${kind} (${S.length} rooms)`);
    for (const k of ['a', 'b', 'c']) {
      const v = S.map(o => o[k].err), dims = S.filter(o => !o[k].fail).flatMap(o => [[o[k].eW, o[k].uW], [o[k].eL, o[k].uL]]);
      console.log(`${NAME[k]} median ${pc(q(v, .5))}  p90 ${pc(q(v, .9))}  max ${pc(Math.max(...v))}  within 0.5% ${sh(v, .005)}  1% ${sh(v, .01)}  5% ${sh(v, .05)}  requests ${(S.reduce((t, o) => t + (k === 'a' ? 0 : o[k].asks), 0) / S.length).toFixed(1)}  | true error within 2x the stated +-: ${Math.round(dims.filter(([e, u]) => Math.abs(e) <= 2 * u).length / dims.length * 100)}% of lengths, stated median ${pc(q(dims.map(x => x[1]), .5))}`);
    }
  }
  console.log('\nfailed scans', R.filter(o => o.a.fail).length, ' openings asked', R.filter(o => o.asks.some(a => a.startsWith('open'))).length, ' archway rooms where the opening was found', R.filter(o => o.arch && o.asks.some(a => a.endsWith('=no'))).length, 'of', R.filter(o => o.arch).length, ' plain rooms asked about an opening', R.filter(o => !o.arch && o.asks.some(a => a.startsWith('open'))).length);
}
if (process.argv[2] === 'report') report(process.argv.slice(3));
else {
  const [N, seed0] = process.argv.slice(2, 4).map(Number), OUT = process.argv[4], ONLY = process.env.ONLY?.split(',').map(Number);
  const have = new Set(fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l).i) : []);
  for (let i = 0; i < N; i++) { if (have.has(i) || (ONLY && !ONLY.includes(i))) continue; let o; try { o = await room(i, seed0); } catch (e) { o = { i, crash: String(e.stack || e).split('\n').slice(0, 4).join(' | ') }; console.log(o.crash); } fs.appendFileSync(OUT, JSON.stringify(o) + '\n'); console.log(i, o.kind, o.a?.err, o.b?.err, o.c?.err, o.asks?.join(' '), o.secs + 's'); }
}
