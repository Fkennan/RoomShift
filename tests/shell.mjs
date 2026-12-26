// The 3D front in a real browser: opens the app, taps what stands on the shelf, pulls back to the room, moves a piece, tries a
// new layout, and checks the panels and the way back. Software drawing is slow, so time is stepped by hand where it can be.
// Usage: node tests/shell.mjs     PW=<dir with node_modules>  CHROME=<path>  SHOTS=<dir>
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire((process.env.PW || process.cwd()) + '/x.js')('playwright-core');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = process.env.SHOTS || path.join(root, '..', 'shell-shots'); fs.mkdirSync(OUT, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
let broken = null; const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(root, p); if (!fs.existsSync(f) || broken?.test(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(ok => srv.listen(0, ok)); const BASE = `http://localhost:${srv.address().port}/`;
const br = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const bad = []; let shots = 0; const fail = s => { bad.push(s); console.log('  PROBLEM ' + s); };
async function start(db, vp = { width: 390, height: 844 }) {
  const ctx = await br.newContext({ viewport: vp, deviceScaleFactor: +(process.env.DPR || 1), hasTouch: true, serviceWorkers: 'block' }), pg = await ctx.newPage();
  pg.on('pageerror', e => fail('page error: ' + e.message)); pg.on('console', m => { if (m.type() === 'error' && !/ERR_|404|Failed to load/.test(m.text())) fail('console: ' + m.text().slice(0, 300)); });
  await pg.addInitScript(d => { if (d && !localStorage.getItem('roomshift.v1')) localStorage.setItem('roomshift.v1', JSON.stringify(d)); window.TEST3D = 1; }, db); await pg.goto(BASE); return { ctx, pg };
}
const up = pg => pg.waitForSelector('#stage.up', { timeout: 120000 }), hand = async pg => { await up(pg); await pg.evaluate(() => { front3d._.stop(); window.adv = s => { for (let i = 0; i < s * 60; i++) front3d._.step(1 / 60); front3d._.draw(); }; adv(5); }); };
const shot = async (pg, n) => { await pg.waitForTimeout(700); await pg.screenshot({ path: `${OUT}/${String(++shots).padStart(2, '0')}-${n}.png` }); };
const adv = (pg, s) => pg.evaluate(s => adv(s), s), at = pg => pg.evaluate(() => front3d.state.at), is = async (pg, want, what) => { const a = await at(pg); if (a !== want) fail(`${what}: expected ${want}, got ${a}`); };
const tap = async (pg, x, y, s = 4) => { await pg.mouse.click(x, y); await adv(pg, s); };
const drag = async (pg, x, y, X, Y, s = 4) => { await pg.mouse.move(x, y); await pg.mouse.down(); for (let i = 1; i <= 8; i++) await pg.mouse.move(x + (X - x) * i / 8, y + (Y - y) * i / 8); await pg.mouse.up(); await adv(pg, s); };
export { start, up, hand, shot, adv, at, is, tap, drag, fail, bad, br, srv, BASE };
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  { // first visit: no rooms
    const { ctx, pg } = await start(); await hand(pg); await shot(pg, 'shelf'); await is(pg, 'home', 'opening');
    await tap(pg, 66, 190); await is(pg, 'books', 'tap a book'); await shot(pg, 'book'); await tap(pg, 300, 420, 2); if (!await pg.$('[data-h=save]')) fail('no Save on a book page'); else { await pg.click('[data-h=save]'); if (!/Saved/.test(await pg.innerText('#hud'))) fail('Save did nothing'); } await shot(pg, 'book-page'); await drag(pg, 200, 250, 205, 640); await is(pg, 'home', 'pull a book down');
    await tap(pg, 290, 370); await is(pg, 'news', 'tap the newspaper'); await shot(pg, 'news'); await pg.click('[data-h=panel]'); await shot(pg, 'news-panel'); if (!await pg.$('.story')) fail('the news panel is empty'); await pg.click('[data-h=done]'); await pg.click('[data-h=home]'); await adv(pg, 4); await is(pg, 'home', 'back from news');
    await tap(pg, 150, 510); await is(pg, 'decor', 'tap the fan'); await tap(pg, 215, 640, 6); await shot(pg, 'decor'); const c = await pg.evaluate(() => JSON.parse(localStorage.getItem('roomshift.v1'))?.paint); if (!c) fail('no paint was saved'); await pg.click('[data-h=home]'); await adv(pg, 4);
    await tap(pg, 290, 650, 5); await is(pg, 'room', 'tap the picture'); await pg.waitForTimeout(4000); await adv(pg, 3); await shot(pg, 'sample-room'); if (!/sample room/.test(await pg.innerText('#say'))) fail('nothing says this is a sample');
    const pos = () => pg.evaluate(() => { const r = JSON.parse(localStorage.getItem('roomshift.v1')).rooms[0]; return r.items.map(i => [i.id, i.x, i.y]).join('|'); }), a = await pos(), xy = await pg.evaluate(() => { const q = [...front3d._.items.values()].find(q => q.it.type === 'armchair'), v = q.g.position.clone(); v.y = .4; q.g.parent.localToWorld(v); v.project(front3d._.cam); return [(v.x + 1) * innerWidth / 2, (1 - v.y) * innerHeight / 2]; });
    await drag(pg, ...xy, xy[0] - 40, xy[1] - 30); if (a === await pos()) fail('dragging the armchair did not move it'); await tap(pg, ...await pg.evaluate(() => { const q = [...front3d._.items.values()].find(q => q.it.type === 'bed'), v = q.g.position.clone(); v.y = .4; q.g.parent.localToWorld(v); v.project(front3d._.cam); return [(v.x + 1) * innerWidth / 2, (1 - v.y) * innerHeight / 2]; }), 1); if (!await pg.$('#sheet[open]')) fail('tapping the bed did not open its sheet'); else { await shot(pg, 'piece-sheet'); await pg.keyboard.press('Escape'); }
    await pg.click('[data-h=ok]'); await pg.click('[data-h=new]'); await pg.waitForSelector('#hud [data-h=use], #toast.on', { timeout: 120000 }); await pg.waitForTimeout(900); await adv(pg, 4); await shot(pg, 'new-layout'); if (await pg.$('#hud [data-h=next]')) { await pg.click('#hud [data-h=next]'); await adv(pg, 4); await shot(pg, 'next-layout'); } if (await pg.$('#hud [data-h=use]')) { await pg.click('#hud [data-h=use]'); await adv(pg, 2); if (await pg.$('#hud [data-h=use]')) fail('Use it did not take'); }
    await pg.click('[data-h=panel]'); await shot(pg, 'details'); await pg.evaluate(() => document.querySelectorAll('details.fix').forEach(d => { d.open = true; })); await pg.click('[data-do=size]'); await pg.fill('[name=wf]', '15'); await pg.click('#sheet .main'); await pg.click('[data-h=done]'); await pg.evaluate(() => document.querySelector('#toast').classList.remove('on')); await adv(pg, 4); await shot(pg, 'resized'); await drag(pg, 60, 700, 170, 690); await shot(pg, 'turned'); await pg.click('[data-h=home]'); await adv(pg, 5); await is(pg, 'home', 'back to the shelf'); await shot(pg, 'shelf-again');
    await drag(pg, 200, 650, 200, 300, 5); await is(pg, 'room', 'swipe'); await ctx.close();
  }
  { // files that will not load: the simple view takes over and still works
    broken = /assets\/3d/; const { ctx, pg } = await start(); await pg.waitForSelector('html:not(.shell)', { timeout: 60000 }); await shot(pg, 'fallback'); if (!await pg.isVisible('[data-do=on]') || !await pg.isVisible('#tabs')) fail('the simple view is not usable'); broken = null; await ctx.close();
  }
  await br.close(); srv.close(); console.log(bad.length ? `${bad.length} problems` : 'no problems found'); process.exitCode = bad.length ? 1 : 0;
}
