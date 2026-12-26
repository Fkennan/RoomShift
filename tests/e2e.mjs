// Drives the real app in headless Chrome at iPhone size, with a simulated room in front of a fake camera and fake motion
// sensors. The two models are stubbed: labels come from the simulator, names from a fixed script. So this tests the app's
// screens and wiring, not how well the models see. Needs Chrome and playwright-core.
// Usage: node tests/e2e.mjs [scenario...]     PW=<dir with node_modules>  CHROME=<path>  SHOTS=<dir>
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire((process.env.PW || process.cwd()) + '/x.js')('playwright-core');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = process.env.SHOTS || path.join(root, '..', 'e2e-shots'); fs.mkdirSync(OUT, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' };
// the scenario builders live in other test files that run when imported: lift out just the functions
const src = f => fs.readFileSync(path.join(root, 'tests', f), 'utf8');
const hardLib = () => src('hard.mjs').split('\n').filter(l => !/^import fs|score\.mjs/.test(l)).join('\n').split('function run(n, seed)')[0].replace(/await import\('\.\.\/js\/place\.js'\)\.catch\(\(\) => null\)/, 'null') + '\nexport { outdoor, indoor, effects };';
const archLib = () => "import * as Ca from '../js/catalog.js';\nexport " + src('guided.mjs').match(/function addArch[\s\S]*?\n}\n/)[0];
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const lib = { '/tests/_hard.mjs': hardLib, '/tests/_arch.mjs': archLib }[p]; if (lib) { r.writeHead(200, { 'content-type': 'text/javascript' }); return r.end(lib()); }
  const f = path.join(root, p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
await new Promise(ok => srv.listen(0, ok)); const BASE = `http://localhost:${srv.address().port}/`;

// Runs in the page before the app: fake camera, motion sensors and model workers.
function fakes() {
  window.process = { env: {} };
  const F = window.fake = { frames: [], poses: [], t0: 0, seg: 'ok', naming: 'ok', camera: 'ok', motion: 'ok', reqs: [], done: [], askT: 0, speed: 1 };
  const RATE = 10, now = () => F.t0 ? (performance.now() - F.t0) / 1000 : 0; F.now = now;
  F.build = async spec => {
    const B = await import('/tests/bench2.mjs'), rnd = B.random(spec.seed * 7 + 3); let R, P, seg, gray;
    if (spec.kind === 'bench') R = B.rooms[spec.room];
    if (spec.kind === 'patio' || spec.kind === 'dark') {
      const H = await import('/tests/_hard.mjs'); R = spec.kind === 'patio' ? H.outdoor(spec.seed, { W: 180, L: 156, sides: ['house', 'fence', 'fence', 'house'], pave: 3 }) : B.rooms.bedroom;
      P = B.person(R, spec.mode, spec.seed); const fx = H.effects(spec.kind === 'dark' ? { dark: spec.dark || .14, noise: 8 } : {}, P, R, B.segOf(P, R, rnd), B.random(spec.seed)); gray = fx.gray; seg = fx.seg;
    }
    if (spec.kind === 'arch') { const G = await import('/tests/gen.mjs'), A = await import('/tests/_arch.mjs'), Rm = await import('/js/rooms.js');
      for (let t = 0; t < 60 && !R; t++) { const r = B.random(spec.seed + t), x = G.genRoom(r, Rm.ROOM['bedroom']); if (A.addArch(x, B.random(spec.seed + t + 9))) R = x; } }
    P ||= B.person(R, spec.mode, spec.seed); seg ||= B.segOf(P, R, rnd); gray ||= (t, w, h) => P.gray(t, w, h);
    Object.assign(F, { plan: null, B, R, P, segFn: seg, gray, t0: 0, frames: [], poses: [], upto: 0 }); F.render(P.T); return { T: P.T, W: (R.main || R).W, L: (R.main || R).L, camH: P.camH, side: R.arch?.side ?? null };
  };
  F.render = T => { for (let i = F.upto; i <= Math.ceil(T * RATE); i++) { F.poses[i] = F.P.sensed(i / RATE); F.frames[i] = F.gray(i / RATE, 240, 320); F.upto = i + 1; } };
  // the person does what was asked: walk toward a wall, and so on
  F.follow = req => { const P = F.P, start = P.T, last = P.at(start), go = P.go.bind(P); let next;
    if (!F.plan) { const first = []; for (let i = 0; i <= Math.ceil(start * 10); i++) first[i] = P.at(i / 10); F.plan = t => first[Math.max(0, Math.min(first.length - 1, Math.round(t * 10)))]; }
    P.go = fn => next = fn; const T = F.B.obey(P, req, last); P.go = go;
    // one time line for pictures, sensors and labels: the new part comes after the old
    const prev = F.plan; F.plan = t => t <= start ? prev(t) : next(t - start); go(F.plan, start + T); F.upto = Math.ceil(start * RATE) + 1; F.render(P.T); F.t0 = performance.now() - start * 1000; };
  const inv = P => { const x = P.right, y = P.up, z = P.fwd.map(v => -v), D = 180 / Math.PI, up = z[2] >= 0; let b = Math.asin(Math.max(-1, Math.min(1, y[2])));
    const a = up ? Math.atan2(-y[0], y[1]) : Math.atan2(y[0], -y[1]), g = up ? Math.atan2(-x[2], z[2]) : Math.atan2(x[2], -z[2]); if (!up) b = Math.PI - b; return { alpha: (a * D + 360) % 360, beta: b * D, gamma: g * D }; };
  const cv = document.createElement('canvas'); cv.width = 240; cv.height = 320; const g = cv.getContext('2d'), img = g.createImageData(240, 320);
  F.frame = () => Math.min(F.frames.length - 1, Math.floor(now() * RATE));
  const paint = () => { const a = F.frames[Math.max(0, F.frame())]; if (!a) return; for (let i = 0, j = 0; i < a.length; i++, j += 4) { img.data[j] = img.data[j + 1] = img.data[j + 2] = a[i]; img.data[j + 3] = 255; } g.putImageData(img, 0, 0);
    if (F.motion === 'ok' && F.live) dispatchEvent(new DeviceOrientationEvent('deviceorientation', inv(F.poses[Math.max(0, F.frame())]))); };
  setInterval(paint, 66);
  navigator.mediaDevices.getUserMedia = async () => {
    if (F.camera !== 'ok') throw new Error('blocked');
    if (F.pending) { F.follow(F.pending); F.pending = null; } if (!F.t0) F.t0 = performance.now(); paint(); const s = cv.captureStream(30); F.live = true;
    for (const t of s.getTracks()) { const stop = t.stop.bind(t); t.stop = () => { F.live = false; stop(); }; } return s;
  };
  const Real = Worker;
  class Fake { constructor(run) { this.run = run; this.dead = false; } postMessage(d) { this.run(d, (m, ms = 0) => setTimeout(() => { if (!this.dead) this.onmessage?.({ data: m }); }, ms)); } terminate() { this.dead = true; } }
  const seg = () => new Fake((d, send) => {
    if (d.type === 'load') { if (F.seg === 'fail') return send({ type: 'error', text: 'model download failed (offline)' }, 100); if (F.seg === 'slow') return send({ type: 'progress', p: .4 }, 100); return send({ type: 'ready', ms: 50 }, 100); }
    if (d.type === 'measure') send({ type: 'measured', id: d.id, grid: F.segFn(F.askT, d.w / 4, d.h / 4), ms: 250 }, 250);
  });
  const names = () => new Fake((d, send) => {
    if (d.type !== 'start') return; F.targets = d.targets.map(({ crops, ...t }) => ({ ...t, crops: crops.length }));
    if (F.naming === 'fail') return send({ type: 'fail', text: 'download failed (offline)' }, 300);
    if (F.naming === 'hang') return send({ type: 'progress', stage: 'download', p: .2 }, 100);
    const c = (name, base, p) => ({ name, base, store: '', h: 30, family: name, p });
    send({ type: 'progress', stage: 'download', p: .5 }, 100);
    send({ type: 'result', final: true, firstMs: 900, ms: 900, results: d.targets.map((t, i) => { const pile = t.type === 'clutter';
      const choices = pile ? [c('laundry pile', '', .2), c('backpack', '', .15)] : [c('ottoman', 'stool', .2), c('storage bench', 'bench', .15), c('coffee table', 'coffee', .13)];
      return { ref: t.ref, level: i % 3 === 2 ? 'unknown' : 'ask', ...choices[0], choices: i % 3 === 2 ? [] : choices, vec: 'AAAA' }; }) }, 900);
  });
  window.Worker = function (url, o) {
    const u = String(url); if (u.endsWith('/seg.js')) return seg(); if (u.endsWith('/recognise.js')) return names();
    const w = new Real(url, o); if (!u.endsWith('/brain.js')) return w;
    const post = w.postMessage.bind(w); w.postMessage = (d, x) => { if (d.type === 'see' && d.ask) F.askT = F.frame() / RATE; if (d.type === 'start') F.brainStarts = (F.brainStarts || 0) + 1; post(d, x); };
    w.addEventListener('message', ({ data: d }) => { if (d.type === 'done' && !d.views) F.done.push({ ask: d.ask, part: d.part, f: d.f, doubt: d.doubt }); if (d.type === 'oops') console.error('brain: ' + d.text); });
    return w;
  };
}

const br = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const problems = [];
async function open(name, spec, opts = {}) {
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', serviceWorkers: 'block' });
  for (const f of fs.readdirSync(OUT)) if (f.startsWith(name + '-')) fs.rmSync(`${OUT}/${f}`);
  await ctx.addInitScript(fakes); await ctx.addInitScript(() => { window.TEST3D = 1; }); const pg = await ctx.newPage(); let n = 0;
  pg.on('pageerror', e => problems.push(`${name}: pageerror ${e.message}`)); pg.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GL Driver/.test(m.text())) problems.push(`${name}: console ${m.text()}`); });
  const S = {
    pg, name,
    say: (...a) => console.log(`  [${name}]`, ...a),
    bad: s => { problems.push(`${name}: ${s}`); console.log(`  [${name}] PROBLEM ${s}`); },
    shot: async (label, full) => { await pg.waitForTimeout(150); await pg.screenshot({ path: `${OUT}/${name}-${String(++n).padStart(2, '0')}-${label}.png`, fullPage: !!full }); },
    text: sel => pg.evaluate(s => document.querySelector(s)?.innerText || '', sel),
    db: () => pg.evaluate(() => JSON.parse(localStorage.getItem('roomshift.v1') || 'null')),
    build: async () => { S.sim = await pg.evaluate(s => window.fake.build(s), spec); S.say(`sim ${S.sim.W} x ${S.sim.L} in, ${Math.round(S.sim.T)} s, camera height ${S.sim.camH.toFixed(1)}`); return S.sim; },
    // film until the simulated person has got this far, noting each new hint
    film: async (frac = 1, shots = []) => {
      const end = await pg.evaluate(f => window.fake.P.T * f, frac); const seen = []; let k = 0;
      for (;;) {
        const s = await pg.evaluate(() => ({ t: window.fake.now(), hint: document.querySelector('#scan .hint')?.textContent || '' }));
        if (s.hint && s.hint !== seen.at(-1)?.hint) { seen.push(s); if (seen.length < 9) await S.shot('scan-hint'); }
        if (k < shots.length && s.t > end * shots[k]) { await S.shot('scan-' + Math.round(shots[k] * 100)); k++; }
        if (s.t >= end) break; await pg.waitForTimeout(400);
      }
      for (const x of seen) if (/\[object|undefined|NaN/.test(x.hint)) S.bad(`hint reads "${x.hint}"`);
      S.say('hints: ' + seen.map(s => `${s.t.toFixed(0)}s "${s.hint}"`).join(' | '));
    },
    // wait for either the next question or the finished room
    next: async () => {
      for (;;) {
        await pg.waitForFunction(() => { const s = document.querySelector('#scan'); return !s.open || !!s.querySelector('[data-a],[data-r=done]'); }, null, { timeout: 200000 }); if (!await pg.$('#scan[open] [data-r=done]')) break;
        // the photos with everything drawn on them: look, let a scenario touch it, then say it is right
        await pg.waitForTimeout(700); await S.shot('photos'); S.checked = (S.checked || 0) + 1; await S.onPhotos?.(); await pg.click('#scan [data-r=done]'); await pg.waitForFunction(() => !document.querySelector('#scan').open, null, { timeout: 20000 });
      }
      return pg.evaluate(() => document.querySelector('#scan').open ? { ask: window.fake.done.at(-1).ask, doubt: window.fake.done.at(-1).doubt, text: document.querySelector('#scan').innerText } : null);
    },
    // answer the check round as the person would. Returns what was typed for each tape question.
    answer: async (o = {}) => {
      const typed = {};
      for (let i = 0; i < 12; i++) {
        const q = await S.next(); if (!q) break; const a = q.ask; S.say(`question ${a.id}: ${q.text.replace(/\n+/g, ' / ')}`); await S.shot('ask-' + a.kind);
        if (o.stop === a.kind) { await pg.click('#scan [data-a="done"]'); await pg.waitForTimeout(300); await S.next(); break; }
        if (a.kind === 'yesno') { const yes = o.yes ?? await pg.evaluate(az => { const R = window.fake.R, dx = Math.sin(az), dy = -Math.cos(az), k = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0); return !(R.arch && k === R.arch.side); }, a.az); S.say('answer ' + (yes ? 'Yes' : 'No')); await pg.click(`#scan [data-a="${yes ? 'yes' : 'no'}"]`); }
        else if (a.kind === 'tape') {
          const v = await pg.evaluate(az => { const R = window.fake.R, M = R.main || R; return Math.abs(Math.sin(az)) > Math.abs(Math.cos(az)) ? M.W : M.L; }, a.az), val = o.typo && !i ? v * 3 : v;
          await pg.fill('#tape [name="ft"]', String(Math.floor(val / 12))); await pg.fill('#tape [name="in"]', String(+(val % 12).toFixed(2))); typed[a.axis] = v; S.say(`tape ${a.axis}: ${Math.floor(val / 12)} ft ${+(val % 12).toFixed(2)} in`); await pg.click('#tape .main');
          if (o.typo && !i) { const q2 = await S.next(); if (!q2?.doubt) S.bad('a tape number three times too big was accepted without a second look'); else { await S.shot('ask-doubt'); await pg.fill('#tape [name="ft"]', String(Math.floor(v / 12))); await pg.fill('#tape [name="in"]', String(+(v % 12).toFixed(2))); await pg.click('#tape .main'); } }
        } else if (o.skip) await pg.click('#scan [data-a="skip"]');
        else { await pg.evaluate(a => window.fake.pending = a, a); await pg.click('#scan [data-a="more"]'); await pg.waitForTimeout(1500); await S.shot('walk-camera'); await S.film(1); await pg.click('#scan .off'); }
        await pg.waitForTimeout(800);
      }
      return typed;
    },
    room: async () => { const d = await S.db(); return d?.rooms.find(r => r.id === d.cur); },
    check: async typed => {
      const r = await S.room(), sim = S.sim; if (!r) return S.bad('no room was saved');
      const M = { W: sim.W, L: sim.L }, e = Math.min(Math.max(Math.abs(r.W / M.W - 1), Math.abs(r.L / M.L - 1)), Math.max(Math.abs(r.W / M.L - 1), Math.abs(r.L / M.W - 1)));
      S.say(`room "${r.name}" ${r.W} x ${r.L} (true ${M.W} x ${M.L}, ${(e * 100).toFixed(1)}% off), ${r.items.length} pieces [${r.items.map(i => i.type)}], ${r.clutter?.length || 0} piles, ${r.doors.length} doors, ${r.windows.length} windows${r.outdoor ? ', outdoor' : ''}`);
      for (const [axis, v] of Object.entries(typed)) if (![r.W, r.L].some(x => Math.abs(x - v) < .51)) S.bad(`typed ${v} in by tape (${axis}) but the plan is ${r.W} x ${r.L}`);
      if (typed.W && typed.L && /best guess|off by more/.test(await S.text('#view .note'))) S.bad('both lengths were taped but the size is still called a guess');
      return r;
    },
    // text that runs off the side, and buttons smaller than a finger
    layout: async label => { const x = await pg.evaluate(() => { const top = [...document.querySelectorAll('dialog[open]')].pop() || document.body, out = [];
      for (const e of top.querySelectorAll('*')) { const r = e.getBoundingClientRect(); if (!r.width || !r.height || e.closest('svg') !== null && e.tagName !== 'svg' || e.closest('.shelf,.styles,video,.ov,.vh')) continue; if (r.right > innerWidth + 1 || r.left < -1) out.push(`off screen: ${e.tagName}.${e.className} ${(e.innerText || '').slice(0, 30)}`); if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX === 'hidden' && e.innerText) out.push(`cut off: ${e.tagName}.${e.className} ${e.innerText.slice(0, 30)}`); }
      return [...new Set(out)].slice(0, 6); }); for (const s of x) S.bad(`${label}: ${s}`); },
    end: async () => { await ctx.close(); },
  };
  await pg.goto(BASE + (opts.front ? '' : '?flat')); await pg.waitForTimeout(500);
  if (opts.db) { await pg.evaluate(d => localStorage.setItem('roomshift.v1', JSON.stringify(d)), opts.db); await pg.reload(); await pg.waitForTimeout(500); }
  return S;
}
const settled = S => S.pg.waitForFunction(() => !document.querySelector('.busy'), null, { timeout: 200000 });
const skipHeight = { rooms: [], cur: null, saved: [], askedH: 1, scanner6: 1 };
// camera on, film, off, questions, result
async function scan(S, o = {}) {
  await S.pg.click('[data-do="on"]');
  if (o.height) { await S.shot('height-sheet'); await S.layout('height sheet'); await S.pg.fill('#h1', o.height); await S.pg.click('#hgo'); }
  await S.film(o.frac || 1, o.shots || [.3, .7]); await S.layout('scanning'); await S.pg.click('#scan .off'); if (!/Working out|\?|tape/.test(await S.text('#scan'))) S.bad('nothing on screen says the app is working after Camera off'); await S.shot('working');
  const typed = await S.answer(o); await S.pg.waitForTimeout(600); await S.shot('after-scan'); await settled(S); await S.pg.waitForTimeout(1500); await S.shot('result'); await S.shot('result-full', true); await S.layout('result');
  return typed;
}

const SCEN = {
  // the 3D front: camera on the shelf, a scan, and the room that comes back
  async front() {
    const S = await open('front', { kind: 'bench', room: 'bedroom', mode: 'walk', seed: 1 }, { front: true }), pg = S.pg, up = () => pg.waitForSelector('#stage.up', { timeout: 120000 }), rest = () => pg.waitForFunction(() => front3d._.springs().every(s => s.x === s.to), null, { timeout: 120000 });
    await up(); await rest(); await S.shot('shelf'); const sim = await S.build(), h = Math.round(sim.camH / .84); await pg.mouse.click(290, 520); await pg.waitForSelector('#h1'); await S.shot('height'); await pg.fill('#h1', `${Math.floor(h / 12)} ft ${h % 12} in`); await pg.click('#hgo');
    await pg.waitForTimeout(900); await S.shot('through-the-lens'); await S.film(1, [.5]); if (await pg.evaluate(() => !!document.querySelector('#stage.up'))) S.bad('the 3D view kept its memory during the scan'); await pg.click('#scan .off'); await S.shot('working'); const typed = await S.answer({}); await up(); await pg.waitForFunction(() => front3d.state.at === 'room', null, { timeout: 60000 }); await S.shot('back'); await pg.waitForSelector('#hud [data-h=use], #toast.on', { timeout: 200000 }); await rest(); await pg.waitForTimeout(800); await S.shot('room'); await S.check(typed); await pg.click('#hud [data-h=now]'); await rest(); await S.shot('now'); await pg.click('#hud [data-h=panel]'); await S.shot('details'); if (!await pg.$('#view [data-names]')) S.bad('the names download was not offered'); await S.end();
    // leaving a scan goes back to the shelf
    const Q = await open('front2', { kind: 'bench', room: 'bedroom', mode: 'walk', seed: 1 }, { front: true, db: skipHeight }); await Q.pg.waitForSelector('#stage.up', { timeout: 120000 }); await Q.pg.waitForFunction(() => front3d._.springs().every(s => s.x === s.to), null, { timeout: 120000 }); await Q.build(); await Q.pg.mouse.click(290, 520); await Q.pg.waitForTimeout(2600); await Q.pg.keyboard.press('Escape'); await Q.pg.waitForSelector('#stage.up', { timeout: 120000 }); await Q.shot('left'); if (await Q.pg.evaluate(() => front3d.state.at) !== 'home') Q.bad('leaving a scan did not return to the shelf'); await Q.end();
  },
  async main() {
    const S = await open('main', { kind: 'bench', room: 'bedroom', mode: 'walk', seed: 1 }); await S.shot('home'); await S.shot('home-full', true); await S.layout('home');
    const sim = await S.build(), h = Math.round(sim.camH / .84), typed = await scan(S, { height: `${Math.floor(h / 12)} ft ${h % 12} in`, typo: true }); await S.check(typed);
    const pg = S.pg;
    await pg.waitForFunction(() => !window.making() && document.querySelector('#view [data-names]'), null, { timeout: 60000 }).catch(() => {}); // it comes once the furniture is built
    if (await pg.$('#view [data-names]')) { await S.shot('naming-offer'); await pg.click('#view [data-names="yes"]'); await pg.waitForTimeout(2500); } else S.bad('the download was not offered first');
    // naming questions, one at a time
    for (let i = 0; i < 6; i++) { if (!await pg.$('#view .note h3')) break; await pg.evaluate(() => document.querySelector('#view .note h3').scrollIntoView()); await S.shot('naming'); S.say('naming: ' + (await S.text('#view .note:has(h3)')).replace(/\n+/g, ' / '));
      if (i === 0) await pg.click('#view .note [data-say] >> nth=0'); else if (i === 1) { await pg.click('#view .note [data-other]'); await S.shot('naming-other'); await pg.fill('#sheet [name="what"]', 'Piano'); await pg.click('#sheet .main'); } else { await pg.evaluate(() => scrollTo(0, 120)); await pg.click('#view .note [data-say][data-name=""]'); if (await pg.$('.busy')) S.bad('Skip on a naming question started the planner again'); } await pg.waitForTimeout(700); await settled(S); }
    await S.shot('named-full', true);
    if (await pg.$('[data-do="more"]')) { await pg.click('[data-do="more"]'); await pg.waitForTimeout(300); await S.shot('more-busy'); await pg.waitForFunction(() => !document.querySelector('[data-do="more"][disabled]'), null, { timeout: 200000 }); await S.shot('more-done', true); }
    if (await pg.$('[data-do="use"]')) { await pg.click('[data-do="use"]'); await pg.waitForTimeout(500); await S.shot('used', true); }
    if (await pg.$('[data-imore]')) { await pg.click('[data-imore]'); await pg.waitForTimeout(400); await S.shot('ideas-all', true); await S.layout('ideas'); if (await pg.$('[data-iadd]')) { await pg.click('[data-iadd] >> nth=0'); await pg.waitForTimeout(500); await S.shot('idea-added'); } }
    await pg.click('[data-tab="decor"]'); await S.shot('decor', true); await S.layout('decor');
    await pg.click('[data-tab="books"]'); await pg.waitForTimeout(800); await S.shot('books'); await pg.click('[data-tab="room"]');
    // saved rooms survive a reload
    const before = await S.db(); await pg.reload(); await pg.waitForTimeout(800); await S.shot('reloaded', true); const after = await S.db();
    if (JSON.stringify(before.rooms) !== JSON.stringify(after.rooms)) S.bad('rooms changed on reload');
    await pg.click('[data-do="rooms"]'); await S.shot('rooms-sheet'); await pg.keyboard.press('Escape');
    await S.end();
  },
  // stopping in the middle of a scan to put something right, then carrying on; and the same on the photos afterwards
  async fix() {
    const S = await open('fix', { kind: 'bench', room: 'living', mode: 'walk', seed: 3 }, { db: skipHeight }), pg = S.pg, mid = b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; await S.build(); await pg.click('[data-do="on"]');
    const spots = () => pg.evaluate(() => window.hotspots?.() || []), wait = async (test, what) => { for (let i = 0; i < 150; i++) { const h = (await spots()).find(test); if (h) return h; await pg.waitForTimeout(150); } S.bad('never saw ' + what); return null; };
    await S.film(.5, []);
    // every kind of label, one tap each, straight from the moving picture; filming must go on by itself after each
    const tap = async (test, what, name, fill) => {
      const h = await wait(test, what); if (!h) return null; const p = h.key ? [h.box[0] + (h.box[2] - h.box[0]) * h.key, h.box[1] + (h.box[3] - h.box[1]) * .75] : h.two ? [mid(h.box)[0], h.box[1] + 10] : mid(h.box); await pg.mouse.click(...p); await pg.waitForTimeout(200);
      if (!await pg.$('#sheet[open]')) { S.bad(`one tap on ${what} did not open it`); await S.shot('missed'); if (await pg.$('#scan [data-s=thaw]')) await pg.click('#scan [data-s=thaw]'); return null; } await S.shot('tap-' + name); for (const [k, v] of Object.entries(fill)) await pg.fill(`#sheet [name=${k}]`, v); await pg.click('#sheet .main'); await pg.waitForTimeout(350);
      if (await pg.$('#scan [data-s=thaw]')) S.bad('filming did not go on after ' + what); await S.shot('after-' + name); return h; };
    const nm = h => h.kind === 'name' && h.pile === undefined && h.two; let h = await tap(nm, 'a name', 'name', { name: 'Grandma chair' });
    await tap(q => nm(q) && q.id === h?.id && (q.key = .85), 'a size', 'size', { h: '41' });
    await tap(q => q.kind === 'ceiling', 'the ceiling height', 'ceiling', { hf: '9', hi: '1' });
    await tap(q => q.kind === 'length', 'a wall length', 'wall', { wi: '7' });
    await pg.click('#scan .map'); await pg.waitForTimeout(200); await S.shot('tap-room'); await pg.fill('#sheet [name=wf]', '17'); await pg.fill('#sheet [name=wi]', '1'); await pg.fill('#sheet [name=lf]', '14'); await pg.fill('#sheet [name=li]', '2'); await pg.click('#sheet .main'); await pg.waitForTimeout(500);
    const g = await wait(q => q.kind === 'item' || q.kind === 'wall', 'a film to hold'); const f = g.P.reduce((s, p) => [s[0] + p[0] / g.P.length, s[1] + p[1] / g.P.length], [0, 0]); await pg.mouse.click(Math.max(30, Math.min(360, f[0])), Math.max(200, Math.min(560, f[1]))); await pg.waitForTimeout(400); await S.shot('held'); if (await pg.$('#sheet[open]')) await pg.click('#sheet .main'); await pg.waitForTimeout(500); if (await pg.$('#scan [data-s=thaw]')) await pg.click('#scan [data-s=thaw]');
    if (await pg.evaluate(() => JSON.parse(localStorage.getItem('roomshift.v1')).rooms.length)) S.bad('a change while filming saved a room');
    await pg.evaluate(() => { const F = window.fake; F.t0 = performance.now() - F.P.T * .5 * 1000; });
    await S.film(1, [.8]); await pg.click('#scan .off'); await S.answer({ stop: 'tape' }); await settled(S); const r = await S.room(), it = r.items.find(i => i.name === 'Grandma chair'); S.say('kept: ' + JSON.stringify(it && [it.type, it.name, it.h])); if (h && (!it || it.h !== 41)) S.bad('a change made while filming was lost'); S.say(`typed 205 x 170, ceiling 109: ${r.W} x ${r.L}, ${r.H}`); if (r.W !== 205 || r.L !== 170) S.bad('a typed room size was not exact in the end'); if (r.H !== 109) S.bad('a typed ceiling height was lost'); if (!r.photos) S.bad('no photos were kept'); if (!S.checked) S.bad('the photo check never opened');
    await pg.waitForFunction(() => !window.making(), null, { timeout: 200000 }); S.say('log: ' + (await S.db()).log.filter(l => /model|built|photo/.test(l)).join(' | ')); if (!await pg.$('[data-do=photos]') && await pg.$('[data-do=back]')) await pg.click('[data-do=back]'); await pg.click('[data-do=photos]'); await pg.waitForSelector('.rvp canvas'); await pg.keyboard.press('Escape'); await pg.waitForTimeout(400); if (await pg.evaluate(() => document.querySelector('#scan').open)) S.bad('Escape did not close the photo check'); await S.end();
  },
  async arch() {
    const S = await open('arch', { kind: 'arch', mode: 'walk', seed: +process.env.SEED || 13 }, { db: skipHeight }); await S.build(); await S.check(await scan(S, {})); await S.end();
  },
  async walk() {
    // stopped half way round, so the app has walls to ask about
    const S = await open('walk', { kind: 'bench', room: 'living', mode: 'still', seed: 3 }, { db: skipHeight }); await S.build(); await S.check(await scan(S, { frac: +process.env.FRAC || .5, shots: [] })); await S.end();
  },
  async patio() {
    const S = await open('patio', { kind: 'patio', mode: 'walk', seed: 2 }, { db: skipHeight }); await S.build(); await S.check(await scan(S, {}));
    await S.pg.click('[data-tab="decor"]'); await S.shot('decor', true); await S.end();
  },
  async dark() {
    const S = await open('dark', { kind: 'dark', mode: 'walk', seed: 1 }, { db: skipHeight }); await S.build(); await scan(S, { skip: true }); if (await S.room()) await S.check({}); else S.say('no room; notice: ' + await S.text('#view .note')); await S.end();
  },
  async stop() {
    // leaving at each stage
    const S = await open('stop', { kind: 'bench', room: 'bedroom', mode: 'walk', seed: 1 }), pg = S.pg; await S.build();
    const open_ = () => pg.evaluate(() => ({ scan: document.querySelector('#scan').open, sheet: document.querySelector('#sheet').open, live: window.fake.live }));
    await pg.click('[data-do="on"]'); await pg.keyboard.press('Escape'); await pg.waitForTimeout(300); let s = await open_(); if (s.sheet || s.scan) S.bad('Escape on the height sheet did not return home'); await S.shot('height-cancelled');
    await pg.click('[data-do="on"]'); await pg.click('#hskip'); await pg.waitForTimeout(600); await S.shot('start'); await pg.click('#scan .off'); await S.next().then(async q => { if (q) await pg.click('#scan [data-a="done"]'); }); await pg.waitForTimeout(800); await S.shot('off-at-once'); const early = await S.text('#view .note'); S.say('off at once: ' + early); if (/too slow/.test(early)) S.bad('stopping at once is blamed on a slow phone');
    await pg.evaluate(() => { window.fake.t0 = 0; }); await pg.click('[data-do="on"]'); await pg.waitForTimeout(1500); await pg.keyboard.press('Escape'); await pg.waitForTimeout(500); s = await open_(); if (s.scan || s.live) S.bad('Escape while scanning left the camera or screen on'); await S.shot('escaped');
    // too little seen
    await pg.evaluate(() => { window.fake.t0 = 0; }); await pg.click('[data-do="on"]'); await S.film(.12, []); await pg.click('#scan .off'); const q = await S.next(); if (q) { await S.shot('short-ask'); await pg.click('#scan [data-a="done"]'); } await pg.waitForTimeout(800); await S.shot('too-short'); S.say('short: ' + await S.text('#view .note'));
    // show my room now, at the first question; then leave while layouts are being worked out
    await pg.evaluate(() => { window.fake.t0 = 0; }); await pg.click('[data-do="on"]'); await S.film(1, []); await pg.click('#scan .off'); const q1 = await S.next(); if (q1) { S.say('first question ' + q1.ask.id); await pg.click('#scan [data-a="done"]'); await pg.waitForTimeout(300); await S.next(); }
    await pg.waitForTimeout(400); await S.shot('show-now'); if (await pg.$('.busy')) { await S.shot('planning'); await pg.click('[data-do="back"]'); await pg.waitForTimeout(3000); await S.shot('planning-left'); if (await pg.$('.busy')) S.bad('Back during planning did not leave it'); }
    await S.check({}); await S.end();
  },
  async offline() {
    const S = await open('offline', { kind: 'bench', room: 'bedroom', mode: 'walk', seed: 1 }, { db: skipHeight }), pg = S.pg; await S.build();
    await pg.evaluate(() => window.fake.seg = 'fail'); await pg.click('[data-do="on"]'); await pg.waitForTimeout(1000); await S.shot('model-failed'); S.say(await S.text('#scan')); if (/Getting ready/.test(await S.text('#scan .hint'))) S.bad('still says Getting ready after the scanner failed'); await pg.click('#scan [data-s="reload"]'); await pg.waitForTimeout(1000); await S.shot('model-failed-again'); await pg.click('#scan [data-s="close"]');
    await pg.evaluate(() => { window.fake.seg = 'slow'; window.fake.t0 = 0; }); await pg.click('[data-do="on"]'); await pg.waitForTimeout(1000); await S.shot('model-loading'); S.say(await S.text('#scan')); await pg.click('#scan .off'); await pg.waitForTimeout(500); if (await pg.evaluate(() => document.querySelector('#scan').open)) S.bad('Camera off while downloading did not close');
    await pg.evaluate(() => { window.fake.camera = 'no'; window.fake.seg = 'ok'; }); await pg.click('[data-do="on"]'); await pg.waitForTimeout(1000); await S.shot('camera-blocked'); S.say(await S.text('#scan')); await pg.click('#scan [data-s="close"]');
    await pg.evaluate(() => { window.fake.camera = 'ok'; window.fake.motion = 'no'; }); await pg.click('[data-do="on"]'); await pg.waitForTimeout(3500); await S.shot('no-motion'); S.say(await S.text('#scan')); await pg.click('#scan [data-s="close"]');
    // naming cannot be downloaded: the room must still be complete and nothing asked
    await pg.reload(); await pg.waitForTimeout(500); await S.build(); await pg.evaluate(() => window.fake.naming = 'fail'); await scan(S, { stop: 'tape', shots: [] }); await S.check({}); await pg.waitForTimeout(2000);
    if (await pg.$('#view [data-names]')) { await pg.click('#view [data-names="yes"]'); await pg.waitForTimeout(2500); }
    if (await pg.$('#view .note [data-say]')) S.bad('a naming question with no naming model'); S.say('log: ' + (await S.db()).log.filter(l => /nam/.test(l)).join(' | ')); await S.end();
  },
};
const want = process.argv.slice(2);
for (const [name, fn] of Object.entries(SCEN)) { if (want.length && !want.includes(name)) continue; console.log('== ' + name); const t = Date.now(); try { await fn(); } catch (e) { problems.push(`${name}: FAILED ${e.message.split('\n')[0]}`); console.log('  FAILED', e.message.split('\n').slice(0, 4).join(' | ')); } console.log(`  ${Math.round((Date.now() - t) / 1000)} s`); for (const c of br.contexts()) await c.close(); }
console.log(problems.length ? 'PROBLEMS\n' + [...new Set(problems)].join('\n') : 'no problems found');
await br.close(); srv.close();
