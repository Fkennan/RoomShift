import { CATALOG, make, cat, uid } from './catalog.js';
import { CLUTTER_NAME } from './classes.js';
import { kindFor, kindOf, searchKinds, browse, groups, axesOf, buildId, variant, kindCount, namedCount, ensure as growKinds } from './furniture.js';
import { ROOM, ROOM_TYPES, guessRoom, findRooms } from './rooms.js';
import { outdoorKind } from './place.js';
import { advice, stylesFor, STYLES, feetInches } from './decor.js';
import { layouts, moreLayouts, metrics, settle, keepIn, cost, rect } from './engine.js';
import { parse, chips, tips } from './prompt.js';
import { draw, slide, esc, feet } from './plan.js';
import { poseFrom, heading, project } from './live.js';
import { cam } from './path.js';
import * as news from './news.js';
import { BOOKS, TOPIC, deal } from './books.js';
import { Shots, nameRoom as nameThings, stopNaming, answer, askBlock } from './naming.js';
import { MODELS } from './recognise.js';
import { ideas, FILTERS } from './ideas.js';
import { editor, place, lensOf } from './editor.js';
import { setLength, moveEdge, heightOf } from './fix.js';
import { edgesOf } from './ring.js';
import { lay, inches } from './marks.js';
import { fixesOf, withFixes, pickPhotos, viewsFor } from './scanfix.js';
import * as keep from './keep.js';

const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const view = $('#view'), sheet = $('#sheet'), scanner = $('#scan');
const KEY = 'roomshift.v1';
let db = { rooms: [], cur: null, saved: [] };
try { const d = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(d?.rooms)) db = { ...db, ...d }; } catch { /* first run or private mode */ }
// The scanner was rebuilt around one small model: settings stepped down after crashes of the old one start over.
if (!db.scanner6) { delete db.mode; db.scanner6 = 1; try { localStorage.removeItem('roomshift.scanning'); localStorage.removeItem('roomshift.warm'); } catch { /* private mode */ } }
let warned = false;
function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { if (!warned) { warned = true; toast('This phone is not letting the app save. Private browsing can cause that.'); } } }
// A short record of what the scanner did, shown under Scanner details so problems can be reported.
// "5 ft 10 in", 5'10", "5 10", "70", "178 cm" -> inches
const readHeight = t => { t = t.toLowerCase().trim(); if (!t) return 0; let m = t.match(/([\d.]+)\s*cm/); if (m) return +m[1] / 2.54; m = t.match(/^(\d)\s*(?:ft|feet|'|\s)\s*(\d{1,2}(?:\.\d)?)?/); if (m) return +m[1] * 12 + (+m[2] || 0); m = t.match(/^([\d.]+)/); if (!m) return 0; const v = +m[1]; return v > 100 ? v / 2.54 : v < 8 ? v * 12 : v; };
// What the scan starts out believing about the phone's height above the floor.
const phonePrior = () => { const a = db.phone, b = db.me > 48 && db.me < 90 ? { h: db.me * .84, sd: .05 } : null; return a && b ? (a.sd < b.sd ? a : b) : a || b || undefined; };
function log(msg) { const t = new Date(); (db.log ||= []).push(`${t.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ${t.toTimeString().slice(0, 8)} ${String(msg).slice(0, 300)}`); if (db.log.length > 40) db.log.splice(0, db.log.length - 40); save(); }
addEventListener('error', e => log('error: ' + (e.message || e.type) + (e.filename ? ` (${e.filename.split('/').pop()}:${e.lineno})` : '')));
addEventListener('unhandledrejection', e => log('error: ' + (e.reason?.message || e.reason)));
const PHONE = /iP(hone|ad|od)|Android/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// The model looks at pictures this size (portrait). Bigger finds smaller things and edges more exactly, at more time and memory.
const MODES = { full: 'Full detail', lite: 'Light', tiny: 'Lightest' }, SIZE = { full: [288, 384], lite: [192, 256], tiny: [160, 224] }, mode = () => db.mode || (PHONE ? 'lite' : 'full');
// If the page dies in the middle of a scan, the marker is still there next time, and the scanner steps down a level.
const CRASH = 'roomshift.scanning', mark = on => { try { on ? localStorage.setItem(CRASH, JSON.stringify({ t: Date.now(), mode: mode(), stage: on })) : localStorage.removeItem(CRASH); } catch { /* private mode */ } };
let draft = null; // the room as the scan sees it so far, while it is being corrected in the middle of a scan
const room = () => draft || db.rooms.find(r => r.id === db.cur) || db.rooms[0];
// The 3D front (shelf and room) needs WebGL 2 and unzipping in the browser. It gives way to the simple view after two failed starts.
const FRONT = 'roomshift.front'; let SHELL = !db.flat && !/[?&]flat/.test(location.search) && typeof DecompressionStream !== 'undefined' && !!(() => { try { const c = document.createElement('canvas'), g = c.getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return g; } catch { return null; } })();
let tab = 'room', res = null, sel = null, ask = '', askErr = '', run = 0, notice = '';
try { const c = JSON.parse(localStorage.getItem(CRASH)); if (c && Date.now() - c.t < 2 * 864e5) { const down = { full: 'lite', lite: 'tiny' }[c.mode]; log(`last scan stopped unexpectedly while ${c.stage} (${c.mode})`); if (down) { db.mode = down; notice = `The last scan stopped before it finished, likely because the phone ran short of memory. Roomshift has switched to ${MODES[down]} mode, which uses less. Close other apps, then try again.`; } else notice = 'The last scan stopped before it finished, even in the lightest mode. Close other apps and restart the phone, then try again. You can also draw the room by hand under Correct something.'; save(); } localStorage.removeItem(CRASH); } catch { /* fine */ }
const planPx = () => Math.min(innerWidth, 560) - 32;

let tt; function toast(text, act, fn) {
  const t = $('#toast'); t.innerHTML = `<span>${esc(text)}</span>${act ? `<button>${esc(act)}</button>` : ''}`; t.classList.add('on');
  if (act) $('button', t).onclick = () => { t.classList.remove('on'); fn(); };
  clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), act ? 8000 : 4500);
}
// put an earlier copy back into the same object, so naming that is still running keeps hold of the room
const putBack = (r, o) => { for (const k of Object.keys(r)) delete r[k]; return Object.assign(r, o); };
function undoable(text, change) {
  const r = room(), old = JSON.stringify({ ...r }); change(r); save(); render();
  toast(text, 'Undo', () => { putBack(r, JSON.parse(old)); if (r !== draft) { if (!db.rooms.includes(r)) db.rooms.push(r); db.cur = r.id; } res = null; save(); render(); });
}
function newRoom(o = {}) { const r = { id: uid(), name: 'My room', W: 144, L: 132, doors: [{ wall: 2, pos: 118, width: 32 }], windows: [{ wall: 0, pos: 72, width: 48 }], items: [], small: {}, cuts: [], ...o }; r.cuts ||= []; return r; }
function sample() {
  const m = (t, x, y, r, o) => make(t, { x, y, r, ...o });
  return newRoom({ name: 'Sample bedroom', items: [m('bed', 72, 37.5, 0), m('nightstand', 34, 8, 0), m('desk', 12, 92, 3), m('chair', 29, 92, 1), m('dresser', 134.5, 62, 1), m('shelf', 40, 126, 2), m('armchair', 92, 104, 0), m('box', 134, 14, 0)],
    small: { shoe: { label: 'shoe', group: 'shoes', area: 0, n: 5 }, backpack: { label: 'backpack', group: 'bags', area: 0, n: 2 } } });
}

/* ---------- Room ---------- */
const EX = ['More open space', 'More countertop space', 'More storage', 'Easier to walk through', 'A better place to work', 'Room for guests'];
const CAM = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h12v10H3zM15 11l6-3.500v9L15 13"/></svg>';
const details = () => `<details class="fix"><summary>Scanner details</summary>
  <button class="btn quiet" data-do="guide" style="margin:4px 0 0 -8px">How to scan (tips for big rooms)</button>
  <p class="mute sm" style="margin:6px 0 10px">If scanning crashes or stalls, use a lighter setting. Light, the default on phones, works on smaller pictures. Lightest uses the smallest pictures and the least memory, and still measures the room the same way.</p>
  <div class="chips" role="group" aria-label="Scanner setting">${Object.entries(MODES).map(([k, v]) => `<button class="chip" data-mode="${k}" aria-pressed="${mode() === k}">${v}</button>`).join('')}</div>
  <p style="margin:12px 0"><button class="btn" data-do="flat">${SHELL ? 'Use the simple view, without 3D' : 'Use the 3D view'}</button></p>
  <label class="fld" style="margin-top:12px"><span>Your height (optional). It sets the scale when the room gives no clue, like a ceiling or door.</span><input class="in" id="myh" inputmode="text" autocomplete="off" placeholder="5 ft 10 in or 178 cm" value="${db.me ? `${Math.floor(db.me / 12)} ft ${Math.round(db.me % 12)} in` : ''}"></label>
  ${db.log?.length ? `<pre class="log">${esc(db.log.slice(-15).join('\n'))}</pre><button class="btn quiet" data-do="copylog">Copy these details</button>` : '<p class="mute sm">Nothing logged yet.</p>'}</details>`;
const note = () => notice ? `<p class="note" role="status">${esc(notice)}</p>` : '';
const askBox = t => `<form class="ask" id="ask"><label for="q"><h2>${t}</h2></label>
      <textarea id="q" maxlength="300" enterkeyhint="go" placeholder="More open space, but keep the bed where it is">${esc(ask)}</textarea>
      ${askErr ? `<p class="err" role="alert">${esc(askErr)}</p>` : ''}
      <div class="chips">${EX.map(e => `<button type="button" class="chip" data-ex="${e}">${e}</button>`).join('')}</div>
      <button class="btn main wide">Show me layouts</button></form>`;
function roomView() {
  const r = room();
  if (!r) {
    const s = sample(), px = Math.min(planPx(), 270);
    return `<div class="hero"><h1>See your room a different way</h1><p class="mute">Turn the camera on, turn around once, turn it off. Roomshift measures the room, finds the furniture and works out better layouts.</p>${note()}<button class="power" data-do="on">${CAM}Camera on</button><button class="btn quiet wide howto" data-do="guide">How to scan</button>${draw(s, s.items, { px, clear: metrics(s, s.items).clear })}
      <button class="btn quiet wide" data-do="sample">Look at a sample room</button>${details()}</div>`;
  }
  if (res) return resultView(r);
  return `<div class="head"><h1>${esc(r.name)}${ROOM[r.kind] && ROOM[r.kind].name !== r.name.replace(/ \d+$/, '') ? `<small class="kind">${esc(ROOM[r.kind].name)}</small>` : ''}</h1><button class="btn quiet" data-do="rooms">Rooms</button></div>
    <button class="power" data-do="on">${CAM}Camera on</button><button class="btn quiet wide howto" data-do="guide">How to scan</button>${note()}
    ${offerBlock()}${askBlock(r, pictures)}
    ${draw(r, r.items, { px: planPx(), edit: true, sel, clear: r.items.length ? metrics(r, r.items).clear : null })}
    <p class="keyline"><span>${feet(r.W)} × ${feet(r.L)}</span><span><i></i>Can move</span><span><i class="f"></i>Stays put</span>${(r.clutter || []).length ? '<span><i class="c"></i>Clutter</span>' : ''}</p>
    ${clutterBlock(r)}
    ${r.items.length ? `<button class="btn main wide" data-do="auto">Find better layouts</button>` : ''}
    ${r.photos ? '<button class="btn wide" data-do="photos" style="margin-top:10px">Check it on the photos</button>' : ''}
    ${ideasBlock(r)}
    <details class="fix"><summary>Correct something</summary><p class="mute sm">Drag a piece, door or window to move it. Tap it to change its size or delete it.</p><div class="row"><button class="btn" data-do="add">Add piece</button><button class="btn" data-do="size">Room size</button><button class="btn" data-do="kind">Room type</button></div></details>
    ${details()}
    ${r.items.length ? askBox('Want something specific?') : ''}`;
}
/* ---------- Ideas ---------- */
let ideaAll = false, ideaKey = '', ideaList = [];
function ideasBlock(r) {
  const f = db.ideaFilter || {}, key = JSON.stringify([r, f]);
  if (key !== ideaKey) { ideaKey = key; try { ideaList = ideas(r, f); } catch (e) { console.error(e); ideaList = []; } }
  if (!ideaList.length) return '';
  const shown = ideaAll ? ideaList : ideaList.slice(0, 3);
  const one = x => `<span class="t">${esc(x.title)}</span><span>${esc(x.text)}</span><span class="w">${esc(x.costLabel)}${x.why ? `. ${esc(x.why)}` : ''}</span>${x.add ? `<span><button class="btn" data-iadd="${esc(x.id)}">Add to plan</button></span>` : ''}`;
  return `<h2>Ideas for this room</h2><div class="chips" role="group" aria-label="Filter ideas">${FILTERS.map(([k, t]) => `<button class="chip" data-ifilter="${k}" aria-pressed="${!!f[k]}">${t}</button>`).join('')}</div>
    ${shown.map(p => `<h3>${esc(p.title)}</h3><p class="mute sm">${esc(p.evidence)}</p><ul class="advice">${(ideaAll ? p.ideas : p.ideas.slice(0, 1)).map(x => `<li>${one(x)}</li>`).join('')}</ul>`).join('')}
    <button class="btn wide" data-imore>${ideaAll ? 'Fewer ideas' : 'More ideas'}</button>`;
}
view.addEventListener('click', e => {
  const b = e.target.closest('[data-ifilter],[data-imore],[data-iadd]'); if (!b) return; const d = b.dataset, y = scrollY;
  if (d.ifilter) { db.ideaFilter = { ...db.ideaFilter, [d.ifilter]: !db.ideaFilter?.[d.ifilter] }; save(); render(); scrollTo(0, y); }
  else if (d.imore !== undefined) { ideaAll = !ideaAll; render(); scrollTo(0, y); }
  else {
    const x = ideaList.flatMap(p => p.ideas).find(i => i.id === d.iadd); if (!x?.add) return; const { type, ...piece } = x.add;
    res = null; undoable(`${piece.name} added to the plan`, r => { r.items.push(make(type, piece)); }); scrollTo(0, 0);
  }
});

const WHY = { easy: 'Moves as few big pieces as possible', full: 'Everything that can move, might', add: 'One new piece, sized to fit', less: 'Same room, one thing fewer' };
const pct = v => Math.round(v * 100) + '%', sq = v => (v < 10 ? v.toFixed(1) : Math.round(v)) + ' sq ft', cu = v => Math.round(v) + ' cu ft';
const ROWS = {
  conv: ['Conversation spot score', m => pct(m.goal.conv), m => m.goal.conv], zones: ['Separate zones score', m => pct(m.goal.zones), m => m.goal.zones], sym: ['Symmetry score', m => pct(m.goal.sym), m => m.goal.sym], hug: ['Pieces along walls', m => pct(m.goal.hug), m => m.goal.hug], float: ['Floating pieces score', m => pct(m.goal.float), m => m.goal.float],
  traffic: ['Clear paths from doors', m => pct(m.goal.traffic), m => m.goal.traffic], wheel: ['Wheelchair access score', m => pct(m.goal.wheel), m => m.goal.wheel], kids: ['Kid-safe score', m => pct(m.goal.kids), m => m.goal.kids], pets: ['Pet-friendly score', m => pct(m.goal.pets), m => m.goal.pets], multi: ['Multi-use score', m => pct(m.goal.multi), m => m.goal.multi],
  open: ['Largest clear area', m => sq(m.clear.sqft), m => m.clear.sqft], surface: ['Counter and tabletop', m => sq(m.surface), m => m.surface], storage: ['Storage volume', m => cu(m.storage), m => m.storage], flow: ['Floor reachable by a 3 ft path', m => pct(m.walk), m => m.walk],
  counter: ['Counter easy to reach', m => pct(m.goal.counter), m => m.goal.counter], access: ['Storage easy to open', m => pct(m.goal.storage), m => m.goal.storage],
  work: ['Desk spot score', m => pct(m.goal.work), m => m.goal.work], light: ['Window left clear', m => pct(m.goal.light), m => m.goal.light], social: ['Seating score', m => pct(m.goal.social), m => m.goal.social], sleep: ['Bed spot score', m => pct(m.goal.sleep), m => m.goal.sleep], tv: ['TV viewing score', m => pct(m.goal.tv), m => m.goal.tv],
};
const FOR = { open: ['open'], counter: ['surface', 'counter'], storage: ['storage', 'access'], flow: ['flow'] };
const rowsFor = p => { const g = Object.keys(p.goals).flatMap(k => FOR[k] || [k]); return [...new Set([...g, 'open', 'flow'])]; };
function headline(o) {
  const g = o.key && ROWS[o.key] ? [o.key] : rowsFor(res.plan).filter(k => Object.keys(res.plan.goals).length || k === 'open');
  for (const k of g.slice(0, 2)) { const [, f, v] = ROWS[k], a = v(res.before), b = v(o.metrics); if (b > a * 1.02 + .001) return f(o.metrics).includes('%') ? `+${Math.round((b - a) * 100)} pts` : `+${f.length && k === 'storage' ? cu(b - a) : sq(b - a)}`; }
  return '';
}
function resultView(r) {
  const back = `<button class="back" data-do="back">‹ Back to the room</button>${note()}${offerBlock()}${askBlock(r, pictures)}`;
  if (res.busy) return `${back}<div class="busy" role="status">${draw(r, r.items, { px: planPx() * .7 })}<h2 id="step">${esc(res.busy)}</h2></div>`;
  const ch = chips(res.plan), understood = `<div class="chips" aria-label="What the app understood">${ch.map((c, i) => `<button class="chip x" data-drop="${i}" aria-label="${esc(c.text)}. Remove">${esc(c.text)}</button>`).join('')}</div>`, t = tips(r, res.plan), tipHtml = t.length ? `<h2>Without moving furniture</h2><ul class="tips">${t.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
  if (!res.options.length) return `${back}<h1>No better layout found</h1>${understood}<p>${res.plan.add.length ? 'That piece does not fit without blocking a door, a drawer or a walkway.' : res.blocked ? 'These pieces overlap or block each other however they are arranged. Check their sizes, or try taking one out.' : 'For this goal, your current layout is already about as good as these pieces allow.'} Unlocking a piece or adding “get rid of the…” to your request gives the planner more to work with.</p><p style="margin:16px 0 26px"><button class="btn" data-do="retry">Search again</button></p>${tipHtml}${askBox('Want something else?')}`;
  const o = res.options[res.i], moved = new Set(o.moves.map(m => m.id));
  return `${back}<h1>${res.options.length === 1 ? 'One way to do it' : `${['', '', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'][res.options.length] || res.options.length} ways to do it`}</h1>${understood}
    <div class="opts">${res.options.map((x, i) => `<button class="opt" data-opt="${i}" aria-pressed="${i === res.i}"><span><b style="color:var(--ink);font-size:1rem">${esc(x.title)}</b><br>${esc(x.why || WHY[x.kind])}</span><em>${headline(x)}</em></button>`).join('')}</div>
    <div id="stagep" class="slide">${draw(r, res.show === 'after' ? o.items : r.items, { px: planPx(), clear: res.show === 'after' ? o.metrics.clear : res.before.clear, marks: res.show === 'after' ? moved : null })}</div>
    <div class="seg"><button data-show="before" aria-pressed="${res.show === 'before'}">Now</button><button data-show="after" aria-pressed="${res.show === 'after'}">New layout</button></div>
    <div class="row" style="margin-bottom:18px"><button class="btn" data-do="retry">Search again</button><button class="btn main" data-do="use">Use this layout</button></div>
    ${res.done ? '' : `<div class="row" style="margin-bottom:18px"><button class="btn wide" data-do="more" ${res.moreBusy ? 'disabled' : ''}>Show more layouts</button></div>`}${res.moreBusy ? `<p class="mute sm" role="status">${esc(res.moreBusy)}</p>` : ''}
    <table class="nums"><thead><tr><th><span class="vh">Measure</span></th><th>Now</th><th>New</th></tr></thead><tbody>${rowsFor(res.plan).map(k => { const [n, f, v] = ROWS[k], up = v(o.metrics) > v(res.before) * 1.02; return `<tr><td>${n}</td><td>${f(res.before)}</td><td class="${up ? 'up' : ''}">${f(o.metrics)}</td></tr>`; }).join('')}</tbody></table>
    <h2>What to move</h2><ul class="moves">${o.moves.map(m => `<li><label><input type="checkbox"><span>${m.verb} ${/^(Add)$/.test(m.verb) ? '' : 'the '}${esc(m.verb === 'Add' ? m.name : m.name.toLowerCase().replace(/\btv\b/, 'TV'))}${m.text ? `<small>${esc(m.text[0].toUpperCase() + m.text.slice(1))}</small>` : ''}</span></label></li>`).join('')}</ul>
    ${clutterBlock(r, true)}${ideasBlock(r)}${o.rugs?.length ? `<h2>Rugs</h2><ul class="tips">${o.rugs.map(g => `<li>A ${esc(g.size)} rug under the ${esc(g.label)}.</li>`).join('')}</ul>` : ''}${tipHtml}<p class="mute sm">“Left” and “right” are as you face that wall. Measure before you lift: scanned sizes are estimates.</p>
${askBox('Want something else?')}`;
}
async function go(plan) {
  const me = ++run, r = room(); res = { plan, busy: 'Measuring the room' }; render(); scrollTo(0, 0);
  try {
    const out = await layouts(r, plan, s => { if (me === run && $('#step')) $('#step').textContent = s; });
    if (me !== run) return; if (SHELL && !panel && !out.options.length) { res = null; render(); toast('This layout is already about as good as these pieces allow. Ask for something specific under Details.'); return; } res = { plan, ...out, i: 0, show: 'before' }; render();
    if (res.options.length) setTimeout(() => { if (me === run) show('after'); }, 500);
  } catch (e) { console.error(e); if (me === run) { res = null; askErr = 'The planner stopped on this room. Check that every piece has a sensible size, then try again.'; render(); } }
}
function show(which) {
  if (!res?.options) return; res.show = which; sync(); const r = room(), o = res.options[res.i], svg = $('#stagep svg'); if (!svg) return;
  slide(svg, r, which === 'after' ? o.items : r.items, { px: planPx(), clear: which === 'after' ? o.metrics.clear : res.before.clear, marks: which === 'after' ? new Set(o.moves.map(m => m.id)) : null });
  $$('[data-show]').forEach(b => b.setAttribute('aria-pressed', b.dataset.show === which));
}
function submit(text) {
  ask = text.trim(); const p = parse(ask); askErr = '';
  if (!p.ok) { askErr = !ask ? 'Type what you want first, or tap one of the ideas below.' : p.lock.length ? 'Got what should stay put. Now say what you want more of, such as open space or storage.' : 'That did not match anything the planner can work on. Try open space, counter space, storage, walking room, daylight, a place to work, or seating.'; render(); $('#q')?.focus(); return; }
  document.activeElement?.blur(); go(p);
}

/* dragging on the plan */
let drag = null;
const stick = (r, it) => { const hw = (it.r % 2 ? it.d : it.w) / 2, hd = (it.r % 2 ? it.w : it.d) / 2; if (it.x - hw < 5) it.x = hw; if (r.W - it.x - hw < 5) it.x = r.W - hw; if (it.y - hd < 5) it.y = hd; if (r.L - it.y - hd < 5) it.y = r.L - hd; }; // to walls
const toPlan = (svg, e) => new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
view.addEventListener('pointerdown', e => {
  const svg = e.target.closest?.('svg.edit'), g = e.target.closest?.('.it,.op,.cut,.cl'); if (!svg || !g || (e.button ?? 0) > 0) return;
  const r = room(), p = toPlan(svg, e), it = r.items.find(i => i.id === g.dataset.id);
  drag = { svg, g, it, p, x: e.clientX, y: e.clientY, id: e.pointerId, moved: false, before: JSON.stringify(r) }; if (it) { drag.ox = it.x - p.x; drag.oy = it.y - p.y; }
  g.setPointerCapture?.(e.pointerId);
});
view.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return; if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
  if (drag.g.dataset.cut || drag.g.dataset.cl !== undefined) return; drag.moved = true; const r = room(), p = toPlan(drag.svg, e), it = drag.it;
  if (it) {
    it.x = p.x + drag.ox; it.y = p.y + drag.oy; keepIn(r, it);
    stick(r, it);
    drag.g.style.transform = `translate(${it.x}px,${it.y}px)`;
  } else {
    const [k, i] = drag.g.dataset.op.split(':'), o = r[k + 's'][i], d = [p.y, r.W - p.x, r.L - p.y, p.x]; o.wall = d.indexOf(Math.min(...d));
    const len = o.wall % 2 ? r.L : r.W; o.pos = Math.max(o.width / 2, Math.min(len - o.width / 2, o.wall % 2 ? p.y : p.x));
    const tmp = document.createElement('div'); tmp.innerHTML = draw(r, [], { px: planPx(), edit: true }); const n = $(`[data-op="${k}:${i}"]`, tmp); drag.g.setAttribute('transform', n.getAttribute('transform')); drag.g.innerHTML = n.innerHTML;
  }
});
const endDrag = e => {
  if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null;
  if (e.type === 'pointercancel') { putBack(room(), JSON.parse(d.before)); return render(); }
  if (d.moved) { save(); return render(); } openPart(d.g);
};
function openPart(g) { if (g.dataset.cl !== undefined) clutterSheet(+g.dataset.cl); else if (g.dataset.id) itemSheet(g.dataset.id); else if (g.dataset.cut) cutSheet(+g.dataset.cut); else openingSheet(...g.dataset.op.split(':')); }
view.addEventListener('pointerup', endDrag); view.addEventListener('pointercancel', endDrag);
view.addEventListener('touchmove', e => { if (drag) e.preventDefault(); }, { passive: false });
view.addEventListener('keydown', e => {
  const g = e.target.closest?.('.edit .it,.edit .op,.edit .cut,.edit .cl'); if (!g) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); return openPart(g); }
  const v = { ArrowLeft: [-3, 0], ArrowRight: [3, 0], ArrowUp: [0, -3], ArrowDown: [0, 3] }[e.key], it = room().items.find(i => i.id === g.dataset.id);
  if (v && it) { e.preventDefault(); it.x += v[0]; it.y += v[1]; keepIn(room(), it); save(); render(); $(`.it[data-id="${it.id}"]`)?.focus(); }
});

/* ---------- Sheets ---------- */
function open(html, onClose) { sheet.onclick = null; sheet.innerHTML = html; sheet.onclose = () => { if (sheet.open) return; onClose?.(); sheet.innerHTML = ''; }; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }
const num = (v, a, b, d) => { v = parseFloat(v); return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d; };
sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });
const numIn = (n, l, v) => `<label class="fld"><span>${l}</span><input class="in" name="${n}" type="number" inputmode="decimal" min="1" step="any" value="${v}"></label>`;
function itemSheet(id, key) {
  const r = room(), it = r.items.find(i => i.id === id); sel = id; $$('.it').forEach(g => g.classList.toggle('sel', g.dataset.id === id));
  open(`<form method="dialog"><h2>${esc(it.name)}</h2><div class="two"><label class="fld"><span>Name</span><input class="in" name="name" maxlength="28" value="${esc(it.name)}"></label>
    <label class="fld"><span>What it is</span><input class="in" name="q" type="search" autocomplete="off" placeholder="${esc(cat(it).label)}" aria-describedby="kinds"></label></div><div class="list kinds" id="kinds" role="listbox" aria-label="Kinds of furniture"></div><input type="hidden" name="type" value="${esc(it.kind || it.type)}">
    <div class="tri">${numIn('w', 'Width (in)', it.w)}${numIn('d', 'Depth (in)', it.d)}${numIn('h', 'Height (in)', it.h)}</div>
    <label class="sw"><input type="checkbox" name="locked" ${it.locked ? 'checked' : ''}><span>Stays put <span class="mute">(layouts will not move it)</span></span></label>
    <div class="row"><button class="btn" type="button" data-turn>Turn</button><button class="btn main" value="ok">Done</button></div>${it.look ? '<button class="btn wide" type="button" data-look>Use the standard model instead</button>' : r.photos && !draft ? '<button class="btn wide" type="button" data-look>Build it from the photos</button>' : ''}<button class="btn wide" type="button" data-clut>Not furniture: it is clutter</button><button class="btn danger wide" type="button" data-del>Delete ${esc(it.name.toLowerCase())}</button></form>`, () => { sel = null; save(); render(); });
  const f = $('form', sheet);
  const pick = id => { const k = kindOf(id), c = k ? { ...CATALOG[k.base], ...k } : CATALOG[id]; if (f.name.value.startsWith(cat(it).label) || !f.name.value.trim()) f.name.value = c.label; f.type.value = id; f.w.value = c.w; f.d.value = c.d; f.h.value = c.h; f.locked.checked = !!c.fixed; f.q.value = ''; f.q.placeholder = c.label; list(); apply(); };
  const list = () => { const q = f.q.value.trim(), m = (q ? searchKinds(q, 40) : searchKinds('', 24, it.type)).map(v => [v.id, v]); $('#kinds', sheet).innerHTML = m.map(([id, k]) => `<button type="button" class="chip" role="option" data-kind="${id}" aria-selected="${id === it.kind}">${esc(k.label)}</button>`).join('') || '<p class="mute sm">Nothing by that name. Try one word, like sofa or desk.</p>'; };
  f.q.oninput = list; $('#kinds', sheet).onclick = e => { const b = e.target.closest('[data-kind]'); if (b) pick(b.dataset.kind); }; list();
  const apply = () => { const id = f.type.value, k = kindOf(id); it.type = k ? k.base : id; if (k) it.kind = id; else delete it.kind; it.name = f.name.value.trim() || cat(it).label; const back = backWall(r, it); it.w = num(f.w.value, 4, 480, it.w); it.d = num(f.d.value, 4, 480, it.d); it.h = num(f.h.value, 1, 240, it.h); it.locked = f.locked.checked; if (back) toWall(r, it); keepIn(r, it); };
  f.addEventListener('change', apply); f.onsubmit = apply;
  if (key && f.elements[key]) setTimeout(() => { f.elements[key].focus(); f.elements[key].select?.(); }, 60);
  const kind0 = it.kind || it.type; f.addEventListener('submit', () => { if (it.look && (it.kind || it.type) !== kind0 && r.photos) grow(r, [it.id]); });
  const lb = $('[data-look]', sheet); if (lb) lb.onclick = () => { apply(); if (it.look) { delete it.look; it.plain = 1; } else { delete it.plain; grow(r, [it.id]); } sheet.close(); };
  $('[data-turn]', sheet).onclick = () => { apply(); const b = backWall(r, it); it.r = (it.r + 1) % 4; if (b) toWall(r, it); keepIn(r, it); save(); render(); };
  $('[data-clut]', sheet).onclick = () => { apply(); sheet.onclose = null; sheet.close(); sel = null; undoable(`${it.name} moved to the clutter list`, r => { r.clutter = [...(r.clutter || []), clutterOf(it)]; r.items = r.items.filter(i => i.id !== id); floorTally(r); }); };
  $('[data-del]', sheet).onclick = () => { sheet.onclose = null; sheet.close(); sel = null; undoable(`${it.name} deleted`, r => { r.items = r.items.filter(i => i.id !== id); }); };
}
// Clutter on the floor is listed apart from furniture. A wrong call either way is fixed by a tap, and stored in the room.
const clutterOf = it => { const q = rect(it), a = Math.round((q.x1 - q.x0) * (q.y1 - q.y0)); return { kind: 'other', name: CLUTTER_NAME.other, x0: q.x0, y0: q.y0, x1: q.x1, y1: q.y1, area: a, h: it.h, user: true }; };
const furnitureOf = q => { const w = Math.max(8, Math.round(q.x1 - q.x0)), d = Math.max(6, Math.round(q.y1 - q.y0)), h = Math.max(q.h || 0, 18), k = kindFor('other', w, d, h), it = make(k || 'other', { x: (q.x0 + q.x1) / 2, y: (q.y0 + q.y1) / 2, w, d, h, r: 0 }); it.name = cat(it).label; it.user = true; return it; };
function floorTally(r) { for (const k of Object.keys(r.small || {})) if (k.startsWith('floor ')) delete r.small[k]; r.small ||= {}; for (const q of r.clutter || []) { const s = r.small['floor ' + q.name] ||= { label: q.name, group: 'floor', area: 0, n: 0 }; s.n++; s.area += ((q.x1 - q.x0) * (q.y1 - q.y0)) / 144; } }
const patchSq = q => (q.x1 - q.x0) * (q.y1 - q.y0) / 144;
function clutterBlock(r, after) {
  const c = r.clutter || []; if (!c.length) return '';
  const tot = c.reduce((n, q) => n + patchSq(q), 0), sq = v => v < 10 ? v.toFixed(1) : Math.round(v);
  return `<h2>Clutter on the floor</h2><p class="mute sm">${c.length} ${c.length > 1 ? 'piles' : 'pile'}, about ${sq(tot)} sq ft of floor. ${after ? 'These are not part of the layout: clear them first.' : 'Not furniture, so layouts leave them out. Tap one to change it if it is wrong.'}</p>
    <ul class="clist">${c.map((q, i) => `<li><button data-cl="${i}"><span>${esc(cap1(q.name || 'things'))}${q.user ? ' <small>(set by you)</small>' : ''}</span><small>${Math.round(q.x1 - q.x0)} × ${Math.round(q.y1 - q.y0)} in${q.h ? `, about ${Math.round(q.h)} in high` : ''}, ${sq(patchSq(q))} sq ft</small></button></li>`).join('')}</ul>`;
}
function clutterSheet(i, key) {
  const r = room(), q = r.clutter[i]; if (!q) return;
  open(`<form method="dialog"><h2>${esc(cap1(q.name || 'Clutter'))}</h2><label class="fld"><span>Name</span><input class="in" name="name" maxlength="28" value="${esc(cap1(q.name || 'Clutter'))}"></label><div class="tri">${numIn('w', 'Width (in)', Math.round(q.x1 - q.x0))}${numIn('d', 'Depth (in)', Math.round(q.y1 - q.y0))}${numIn('h', 'Height (in)', q.h || 5)}</div><p class="mute sm" style="margin-bottom:14px">About ${Math.round(patchSq(q) * 10) / 10} sq ft. ${q.user ? 'You marked it as things lying on the floor, not furniture.' : 'The scan took it for things lying on the floor, not for furniture.'}</p>
    <button class="btn main wide" type="button" data-furn>This is furniture</button><button class="btn danger wide" type="button" data-del>Not there. Remove it</button><button class="btn wide" value="ok">Done</button></form>`);
  const f = $('form', sheet), old = [f.w.value, f.d.value, f.h.value, f.name.value]; if (key && f.elements[key]) setTimeout(() => { f.elements[key].focus(); f.elements[key].select?.(); }, 60);
  f.onsubmit = () => { const cx = (q.x0 + q.x1) / 2, cy = (q.y0 + q.y1) / 2, w = num(f.w.value, 2, r.W, q.x1 - q.x0) / 2, d = num(f.d.value, 2, r.L, q.y1 - q.y0) / 2; if (f.name.value.trim() && f.name.value !== old[3]) q.name = f.name.value.trim(); if (f.w.value !== old[0]) { q.x0 = Math.max(0, cx - w); q.x1 = Math.min(r.W, cx + w); } if (f.d.value !== old[1]) { q.y0 = Math.max(0, cy - d); q.y1 = Math.min(r.L, cy + d); } if (f.h.value !== old[2]) q.h = num(f.h.value, 1, 60, q.h || 5); if (q.cells && (f.w.value !== old[0] || f.d.value !== old[1])) delete q.cells; floorTally(r); save(); render(); };
  $('[data-furn]', sheet).onclick = () => { sheet.close(); undoable('Moved to the furniture', r => { const it = furnitureOf(r.clutter[i]); r.clutter.splice(i, 1); r.items.push(it); keepIn(r, it); floorTally(r); }); };
  $('[data-del]', sheet).onclick = () => { sheet.close(); undoable('Clutter removed', r => { r.clutter.splice(i, 1); floorTally(r); }); };
}
const backWall = (r, it) => { const hw = (it.r % 2 ? it.d : it.w) / 2, hd = (it.r % 2 ? it.w : it.d) / 2; return [it.y - hd, r.W - it.x - hw, r.L - it.y - hd, it.x - hw][it.r] < 2; };
function toWall(r, it) { if (it.r === 0) it.y = it.d / 2; if (it.r === 1) it.x = r.W - it.d / 2; if (it.r === 2) it.y = r.L - it.d / 2; if (it.r === 3) it.x = it.d / 2; }
function openingSheet(k, i) {
  const r = room(), a = r[k + 's'], o = a[i], n = k === 'door' ? 'Door' : 'Window';
  open(`<form method="dialog"><h2>${n} on wall ${o.wall + 1}</h2>${numIn('w', 'Width (in)', o.width)}<p class="mute sm" style="margin-bottom:14px">Drag it along the walls to move it.</p><button class="btn main wide" value="ok">Done</button><button class="btn danger wide" type="button" data-del>Delete ${n.toLowerCase()}</button></form>`, () => {
    const len = o.wall % 2 ? r.L : r.W; o.pos = Math.max(o.width / 2, Math.min(len - o.width / 2, o.pos)); save(); render(); });
  $('form', sheet).w.oninput = e => { o.width = num(e.target.value, 10, o.wall % 2 ? r.L : r.W, o.width); };
  $('[data-del]', sheet).onclick = () => { sheet.onclose = null; sheet.close(); undoable(`${n} deleted`, r => r[k + 's'].splice(i, 1)); };
}
// A corner taken out of the room. Its size is measured from the corner it sits in.
// One wall: its length and how high the ceiling is.
function wallSheet(i, key) {
  const r = room(), e = edgesOf(r)[i]; if (!e) return;
  open(`<form method="dialog"><h2>Wall ${i + 1}</h2><p class="mute sm" style="margin-bottom:14px">Measure it with a tape if you can. The rest of the room follows.</p>${ftIn('w', 'Length', e.len)}${ftIn('h', 'Ceiling height', heightOf(r))}<button class="btn main wide" value="ok">Save</button></form>`);
  const f = $('form', sheet); { const x = f.elements[key === 'h' ? 'hf' : 'wf']; setTimeout(() => { x?.focus(); x?.select?.(); }, 60); } f.onsubmit = () => { const n = same(readFt(f, 'w', e.len), e.len), h = readFt(f, 'h', heightOf(r)); if (h !== heightOf(r)) r.H = h; if (Math.abs(n - e.len) > .05) { const whole = !r.poly && Math.abs(e.len - (Math.abs(e.n[1]) > .5 ? r.W : r.L)) < 1; setLength(r, i, n); if (draft) (r.typed ||= []).push({ i, n, side: whole ? (Math.abs(e.n[1]) > .5 ? 'W' : 'L') : null }); } save(); render(); };
}
// The whole room's size, from the little map while filming.
function roomSheet() {
  const r = room(); open(`<form method="dialog"><h2>Room size</h2><p class="mute sm" style="margin-bottom:14px">Type what your tape says. The scan uses it to measure everything else.</p>${ftIn('w', 'Walls 1 and 3', r.W)}${ftIn('l', 'Walls 2 and 4', r.L)}${ftIn('h', 'Ceiling height', heightOf(r))}<button class="btn main wide" value="ok">Save</button></form>`);
  const f = $('form', sheet); f.onsubmit = () => { const W = same(readFt(f, 'w', r.W), r.W), L = same(readFt(f, 'l', r.L), r.L), h = readFt(f, 'h', heightOf(r)); if (h !== heightOf(r)) r.H = h;
    for (const [side, v, was, k] of [['W', W, r.W, 0], ['L', L, r.L, 1]]) { if (Math.abs(v - was) < .05) continue; const at = () => edgesOf(r).findIndex(e => k ? e.n[1] < -.9 && Math.abs(e.a[1] - r.L) < 1 : e.n[0] < -.9 && Math.abs(e.a[0] - r.W) < 1), i = at(); if (i < 0) continue; moveEdge(r, i, v - was); const j = edgesOf(r).findIndex(e => Math.abs(e.len - v) < .6 && Math.abs(e.n[k ? 0 : 1]) > .9); (r.typed ||= []).push({ i: j, n: v, side }); } save(); render(); };
}
// Lengths typed while filming go to the scanner as if measured with the guided tape; taking them back removes them.
function tapes(me, before, after) { for (const side of ['W', 'L']) { const of = r => (r.typed || []).filter(t => t.side === side).at(-1)?.n, a = of(before), b = of(after); if (a !== b) me.brain.postMessage({ type: 'tape', az: me.frozen.th + (side === 'W' ? Math.PI / 2 : 0), inches: b || null }); } }
function cutSheet(i) {
  const r = room(), c = r.cuts[i], right = c.x1 >= r.W - 1, low = c.y1 >= r.L - 1;
  open(`<form method="dialog"><h2>Cut-out corner</h2><p class="mute sm" style="margin-bottom:14px">For L-shaped rooms, alcoves and closets: the part of the box that is not floor.</p><div class="two">${numIn('w', 'Along walls 1 and 3 (in)', c.x1 - c.x0)}${numIn('h', 'Along walls 2 and 4 (in)', c.y1 - c.y0)}</div><button class="btn main wide" value="ok">Done</button><button class="btn danger wide" type="button" data-del>Delete cut-out</button></form>`, () => { save(); render(); });
  const f = $('form', sheet); f.addEventListener('input', () => { const w = num(f.w.value, 12, r.W - 24, c.x1 - c.x0), h = num(f.h.value, 12, r.L - 24, c.y1 - c.y0); if (right) c.x0 = r.W - w; else c.x1 = w; if (low) c.y0 = r.L - h; else c.y1 = h; });
  $('[data-del]', sheet).onclick = () => { sheet.onclose = null; sheet.close(); undoable('Cut-out deleted', r => r.cuts.splice(i, 1)); };
}
function kindSheet() {
  const r = room(), rows = q => (q ? findRooms(q) : ROOM_TYPES).slice(0, 80).map(t => `<button class="chip" data-room="${t.id}" aria-pressed="${t.id === r.kind}">${esc(t.name)}</button>`).join('') || '<p class="mute sm">No room by that name.</p>';
  open(`<h2>What room is this?</h2><p class="mute sm">It sets what layouts aim for and the decor advice. ${ROOM_TYPES.length} kinds of room.</p><label class="fld"><span>Search</span><input class="in" type="search" id="roomq" autocomplete="off" placeholder="Nursery, home gym, salon…"></label><div class="list" id="rooml">${rows('')}</div>`);
  $('#roomq', sheet).oninput = e => { $('#rooml', sheet).innerHTML = rows(e.target.value.trim()); };
  sheet.onclick = e => { const b = e.target.closest('[data-room]'); if (!b) return; sheet.onclick = null; const old = ROOM[r.kind]?.name; r.kind = b.dataset.room; if (!old || r.name.replace(/ \d+$/, '') === old || r.name === 'My room') r.name = nameRoom([], r.kind); save(); sheet.close(); render(); };
}
function addSheet() {
  const sz = v => `${v.w}×${v.d} in`, PAGE = 40; let group = '', page = 0, q = '';
  const chip = (id, v) => `<button class="chip" data-kind="${esc(id)}">${esc(v.label)}<small class="mute"> ${sz(v)}</small></button>`;
  const base = () => Object.keys(CATALOG).filter(k => k !== 'other').map(k => `<button class="chip" data-add="${k}">${esc(CATALOG[k].label)}</button>`).join('');
  const body = () => {
    if (!q && !group) return `<div class="list">${base()}</div><h3 class="sm">Browse by place</h3><div class="chips">${groups().map(g => `<button class="chip" data-group="${g.id}">${esc(g.label)} <small class="mute">${g.n.toLocaleString()}</small></button>`).join('')}</div>`;
    const m = q ? searchKinds(q, PAGE * (page + 1)) : browse(group, 0, PAGE * (page + 1));
    return `${group && !q ? `<p><button class="chip" data-group="">‹ All places</button></p>` : ''}<div class="list">${m.map(v => chip(v.id, v)).join('') || '<p class="mute sm">Nothing by that name. Try one word, like sofa, walnut or 48 desk.</p>'}</div>${m.length >= PAGE * (page + 1) ? '<p><button class="btn" data-more="1">Show more</button></p>' : ''}`;
  };
  const paint = () => { $('#addl', sheet).innerHTML = body(); };
  // pick a width, material, style and configuration of one kind, then add it
  const options = full => {
    const [id, sfx = ''] = full.split('~'), pre = sfx ? sfx.split('.').map(x => parseInt(x, 36) || 0) : [0, 0, 0, 0], A = axesOf(id), k0 = kindOf(id), sel = (n, l, arr, fmt) => arr.length < 2 ? '' : `<label class="fld"><span>${l}</span><select class="in" name="${n}">${arr.map((x, i) => `<option value="${i}" ${i === pre[n === 's' ? 0 : n === 'm' ? 1 : n === 'y' ? 2 : 3] ? 'selected' : ''}>${esc(fmt ? fmt(x) : x || 'Any')}</option>`).join('')}</select></label>`;
    const vid = f => buildId(id, +f.s?.value || 0, +f.m?.value || 0, +f.y?.value || 0, +f.c?.value || 0);
    $('#addl', sheet).innerHTML = `<form id="opt"><h3>${esc(k0.label)}</h3>${sel('s', 'Width', A.sizes, z => `${z.w} in wide`)}${sel('m', 'Material or finish', A.materials, x => x || 'Standard')}${sel('y', 'Style', A.styles, x => x || 'Any')}${sel('c', 'Configuration', A.configs, x => x || 'Standard')}<p class="sm" id="optp"></p><div class="row"><button type="button" class="btn" data-back="1">Back</button><button type="button" class="btn main" data-addv="1">Add to room</button></div></form>`;
    const f = $('#opt', sheet), upd = () => { let v = variant(vid(f)); if (!v) { f.m.value = 0; v = variant(vid(f)); } $('#optp', sheet).textContent = `${v.label}: ${v.w} × ${v.d} × ${v.h} in`; f.dataset.vid = v.id; };
    f.onchange = upd; upd();
  };
  open(`<h2>Add a piece</h2><label class="fld"><span id="addn">Search furniture, fixtures and equipment</span><input class="in" type="search" id="addq" autocomplete="off" placeholder="Queen bed, walnut dresser, 48 desk, pew…"></label><div class="list"><button class="chip" data-op="door">Door</button><button class="chip" data-op="window">Window</button><button class="chip" data-op="cut">Cut-out corner</button></div><div id="addl"></div>`);
  paint(); setTimeout(() => { growKinds(); if (sheet.open && $('#addn', sheet)) $('#addn', sheet).textContent = `Search ${namedCount().toLocaleString()} kinds and ${kindCount().toLocaleString()} variants`; }, 60);
  $('#addq', sheet).oninput = e => { q = e.target.value.trim(); page = 0; paint(); };
  const add = type => {
    const r = room(); sheet.close();
    const it = make(type), same = r.items.filter(i => i.type === it.type).length; if (same) it.name += ' ' + (same + 1);
    let best = 1e9, at; for (let w = 0; w < 4; w++) for (let p = 0; p <= 1; p += .1) { const c = { ...it, r: w }; const len = w % 2 ? r.L : r.W, u = c.w / 2 + p * Math.max(0, len - c.w); if (w % 2) c.y = u; else c.x = u; toWall(r, c); keepIn(r, c); const v = cost(r, [...r.items, c], { goals: {} }).hard; if (v < best - 1e-6) { best = v; at = c; } }
    r.items.push(at); save(); render(); itemSheet(at.id);
  };
  sheet.onclick = e => {
    const t = e.target; if (t.closest('select')) return;
    if (t.closest('[data-more]')) { page++; paint(); return; }
    const g = t.closest('[data-group]'); if (g) { group = g.dataset.group; page = 0; paint(); return; }
    if (t.closest('[data-back]')) { paint(); return; }
    const kb = t.closest('[data-kind]'); if (kb) { options(kb.dataset.kind); return; }
    if (t.closest('[data-addv]')) { sheet.onclick = null; add($('#opt', sheet).dataset.vid); return; }
    const b = t.closest('.chip'); if (!b) return; sheet.onclick = null; const r = room();
    if (b.dataset.op === 'cut') { sheet.close(); const C = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([cx, cy]) => { const w = Math.min(36, r.W / 3), h = Math.min(36, r.L / 3), q = { x0: cx ? r.W - w : 0, x1: cx ? r.W : w, y0: cy ? r.L - h : 0, y1: cy ? r.L : h }; return [r.items.reduce((s, i) => { const a = rect(i); return s + Math.max(0, Math.min(a.x1, q.x1) - Math.max(a.x0, q.x0)) * Math.max(0, Math.min(a.y1, q.y1) - Math.max(a.y0, q.y0)); }, 0), q]; }).sort((a, b) => a[0] - b[0]); (r.cuts ||= []).push(C[0][1]); save(); render(); return cutSheet(r.cuts.length - 1); }
    if (b.dataset.op) { sheet.close(); const k = b.dataset.op; r[k + 's'].push({ wall: k === 'door' ? 3 : 1, pos: r.L / 2, width: Math.min(r.L, k === 'door' ? 32 : 36) }); save(); render(); toast(`${k === 'door' ? 'Door' : 'Window'} added. Drag it into place.`); return; }
    add(b.dataset.add);
  };
}
const ftIn = (n, l, v) => (v = Math.round(v * 100) / 100, `<fieldset class="fld" style="border:0;padding:0;margin:0 0 14px"><legend style="font-size:.9rem;font-weight:650;margin-bottom:5px;padding:0">${l}</legend><div class="ft"><input class="in" aria-label="${l}, feet" name="${n}f" type="number" inputmode="numeric" min="3" max="100" value="${Math.floor(v / 12)}"><span>ft</span><input class="in" aria-label="${l}, inches" name="${n}i" type="number" inputmode="decimal" min="0" max="11.99" step="any" value="${+(v % 12).toFixed(2)}"><span>in</span></div></fieldset>`);
const readFt = (f, n, d) => { const ft = parseFloat(f[n + 'f'].value), i = parseFloat(f[n + 'i'].value) || 0; return Number.isFinite(ft) ? Math.max(24, Math.min(1200, Math.round((ft * 12 + i) * 100) / 100)) : d; };
function resize(r, W, L) {
  const kx = W / r.W, ky = L / r.L; if (r.photos) { r.org = [(r.org?.[0] || 0) * kx, (r.org?.[1] || 0) * ky]; r.zoom = [(r.zoom?.[0] || 1) * kx, (r.zoom?.[1] || 1) * ky]; } r.cuts = (r.cuts || []).map(c => ({ x0: Math.round(c.x0 * kx), x1: Math.round(c.x1 * kx), y0: Math.round(c.y0 * ky), y1: Math.round(c.y1 * ky) })); r.poly = r.poly ? r.poly.map(([x, y]) => [Math.round(x * kx), Math.round(y * ky)]) : null; for (const o of [...r.doors, ...r.windows]) if (o.at) { o.at.x = Math.round(o.at.x * kx); o.at.y = Math.round(o.at.y * ky); } r.clutter = (r.clutter || []).map(c => ({ ...c, x0: Math.round(c.x0 * kx), x1: Math.round(c.x1 * kx), y0: Math.round(c.y0 * ky), y1: Math.round(c.y1 * ky) }));
  for (const [k, n] of [['W', W], ['L', L]]) { const o = r[k]; for (const p of [...r.doors, ...r.windows]) if ((p.wall % 2 ? 'L' : 'W') === k) { p.width = Math.min(p.width, n); p.pos = Math.max(p.width / 2, Math.min(n - p.width / 2, p.pos * n / o)); } for (const i of r.items) { const a = k === 'W' ? 'x' : 'y', half = ((k === 'W') === !(i.r % 2) ? i.w : i.d) / 2; if (o - i[a] - half < 2) i[a] = n - half; } r[k] = n; }
  r.items.forEach(i => keepIn(r, i));
}
const same = (a, b) => Math.abs(a - b) < .02 ? b : a;
function sizeSheet() {
  const r = room();
  open(`<form method="dialog"><h2>Room size</h2><label class="fld"><span>Name</span><input class="in" name="name" maxlength="30" value="${esc(r.name)}"></label>${ftIn('w', 'Walls 1 and 3', r.W)}${ftIn('l', 'Walls 2 and 4', r.L)}<button class="btn main wide" value="ok">Save</button><button class="btn danger wide" type="button" data-del>Delete this room</button></form>`);
  const f = $('form', sheet); f.onsubmit = () => { r.name = f.elements.name.value.trim() || r.name; const W = same(readFt(f, 'w', r.W), r.W), L = same(readFt(f, 'l', r.L), r.L); if (r.scan && (W !== r.W || L !== r.L)) { const k = Math.sqrt(W / r.scan.W * L / r.scan.L); if (k > .75 && k < 1.33) { db.phone = { h: r.scan.h * k, sd: .03 }; toast('Saved. Future scans will use this to measure better.'); } } resize(r, W, L); save(); render(); };
  $('[data-del]', sheet).onclick = () => { sheet.close(); undoable(`${r.name} deleted`, r => { db.rooms = db.rooms.filter(x => x !== r); db.cur = db.rooms[0]?.id || null; }); };
}
// The scan could not find the walls (a tiny closet, no floor in view): two tape numbers still make a room.
function typedRoom() {
  open(`<form method="dialog"><h2>I could not find the walls</h2><p class="sm">Type the size and carry on, or close this and scan again.</p>${ftIn('w', 'Width', 60)}${ftIn('l', 'Length', 60)}<button class="btn main wide" value="ok">Make the room</button><button class="btn quiet wide" type="button" data-no>Not now</button></form>`);
  const f = $('form', sheet); $('[data-no]', sheet).onclick = () => sheet.close();
  f.onsubmit = () => { const r = newRoom({ W: readFt(f, 'w', 60), L: readFt(f, 'l', 60), doors: [], windows: [], items: [], clutter: [] }); r.name = 'Room'; db.rooms.push(r); db.cur = r.id; notice = 'Made from your measurements. Add the door and furniture under Correct something.'; save(); render(); };
}
function roomsSheet() {
  open(`<h2>Rooms</h2><div style="display:grid;gap:8px;margin-bottom:16px">${db.rooms.map(r => `<button class="opt" data-room="${r.id}" aria-pressed="${r.id === room().id}" style="border-color:${r.id === room().id ? 'var(--tape)' : 'var(--line)'}"><b>${esc(r.name)}</b><span>${feet(r.W)} × ${feet(r.L)}</span></button>`).join('')}</div><div class="row"><button class="btn" data-n="blank">Draw one by hand</button></div>`);
  $$('[data-room]', sheet).forEach(b => b.onclick = () => { db.cur = b.dataset.room; ask = askErr = ''; save(); sheet.close(); render(); });
  $$('[data-n]', sheet).forEach(b => b.onclick = () => { sheet.close(); act.blank(); });
}

/* ---------- Live scanner: camera on, turn around, camera off ---------- */
let sc = null, eye = null;
// One background worker, kept warm between scans. Falls back to a single core if several will not start.
function startEye() {
  if (eye && eye.state !== 'fail' && eye.mode === mode()) return eye; if (eye) eye.w?.terminate();
  const m = mode(), e = eye = { state: 'loading', p: 0, busy: false, ms: 0, mode: m, at: Date.now() }, cores = IOS ? 1 : self.crossOriginIsolated ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) : 1; // one thread on iPhone: less memory
  const boot = threads => {
    const w = e.w = new Worker(new URL('./seg.js', import.meta.url), { type: 'module' }); let dog;
    const pet = () => { clearTimeout(dog); dog = setTimeout(() => bad('no answer'), 60000); };
    const bad = why => { clearTimeout(dog); if (e.w !== w) return; w.terminate(); log(`scanner did not start (${threads} threads, ${m}): ${why}`); if (threads > 1) boot(1); else { e.state = 'fail'; paint(); } };
    w.onerror = x => { if (e.state === 'loading') bad(x.message || 'worker failed'); };
    w.onmessage = ({ data: d }) => {
      if (d.type === 'progress') { pet(); e.p = d.p; const b = $('.prog i', scanner); if (b) b.style.width = d.p * 100 + '%'; }
      if (d.type === 'ready') { clearTimeout(dog); e.state = 'ok'; log(`scanner ready: ${m}, ${threads} thread${threads > 1 ? 's' : ''}, ${Math.round((Date.now() - e.at) / 1000)} s, first picture ${Math.round(d.ms)} ms`); try { localStorage.setItem('roomshift.warm', '1'); } catch { /* fine */ } paint(); }
      if (d.type === 'error') { if (e.state === 'loading') bad(d.text); else { e.busy = false; log('scanner: ' + d.text); e.on?.(d); } }
      if (d.type === 'measured') { e.busy = false; e.ms = e.ms ? e.ms * .8 + d.ms * .2 : d.ms; e.on?.(d); }
    };
    pet(); w.postMessage({ type: 'load', threads, size: SIZE[m] });
  };
  boot(cores); return e;
}
// The "How to scan" guide: plain words and two small drawings. `back` (optional) reopens the sheet it was opened from.
const G_PHONE = `<svg viewBox="0 0 220 150" role="img" aria-label="A phone held upright. The bottom third of its screen shows floor and the line where the wall meets it."><rect x="62" y="6" width="96" height="138" rx="13" fill="#16283b"/><rect x="68" y="14" width="84" height="122" rx="6" fill="#dfe5e3"/><rect x="68" y="14" width="84" height="80" rx="6" fill="#f6f8f7"/><rect x="68" y="96" width="84" height="40" fill="#ecc27c" opacity=".55"/><path d="M68 96H152" stroke="#1b6fc2" stroke-width="2.5"/><path d="M110 40v50" stroke="#c3cdcc" stroke-width="2"/><text x="110" y="62" text-anchor="middle" font-size="9" fill="#526373">wall</text><text x="110" y="120" text-anchor="middle" font-size="9" font-weight="700" fill="#16283b">floor</text><path d="M8 96h50" stroke="#1b6fc2" stroke-width="1.5" stroke-dasharray="3 3"/><text x="8" y="88" font-size="9" fill="#0f4f90">floor line</text></svg>`;
const G_LOOP = `<svg viewBox="0 0 220 150" role="img" aria-label="Top-down view of a big room. The walking path is a loop about a third of the way in from the walls, with a stop at each corner."><rect x="8" y="8" width="204" height="134" rx="2" fill="#f6f8f7" stroke="#16283b" stroke-width="5"/><rect x="60" y="48" width="100" height="54" rx="3" fill="#ecc27c" stroke="#8a6324" opacity=".8"/><text x="110" y="79" text-anchor="middle" font-size="9" fill="#16283b">furniture</text><rect x="46" y="36" width="128" height="78" rx="14" fill="none" stroke="#1b6fc2" stroke-width="2.500" stroke-dasharray="6 4"/><g fill="#1b6fc2"><circle cx="46" cy="75" r="4"/><circle cx="174" cy="75" r="4"/><circle cx="110" cy="36" r="4"/><circle cx="110" cy="114" r="4"/><circle cx="52" cy="42" r="4"/><circle cx="168" cy="42" r="4"/><circle cx="52" cy="108" r="4"/><circle cx="168" cy="108" r="4"/></g><path d="M96 114l8-4v8zM128 36l-8-4v8z" fill="#1b6fc2"/><path d="M30 75h-18M190 75h18M110 20V10M110 130v10" stroke="#526373" stroke-width="1.200" stroke-dasharray="2 2"/><text x="26" y="68" font-size="8" fill="#526373">face the wall</text></svg>`;
const G_OFF = `<svg viewBox="0 0 220 110" role="img" aria-label="An L-shaped room. The path walks into the short wing and turns to face its walls."><path d="M8 8H212V60H120V102H8Z" fill="#f6f8f7" stroke="#16283b" stroke-width="5" stroke-linejoin="miter"/><path d="M30 30H190V44H98V80H30Z" fill="none" stroke="#1b6fc2" stroke-width="2.500" stroke-dasharray="6 4" stroke-linejoin="round"/><g fill="#1b6fc2"><circle cx="190" cy="37" r="4"/><circle cx="98" cy="80" r="4"/><circle cx="30" cy="80" r="4"/><circle cx="30" cy="30" r="4"/></g><text x="150" y="82" text-anchor="middle" font-size="9" fill="#526373">notch</text></svg>`;
const sec = (t, body) => `<section class="gsec"><h3>${t}</h3>${body}</section>`;
function guideSheet(back) {
  open(`<div class="guide"><h2>How scanning works</h2>
    <p class="lead">Turn the camera on, walk around the room once, turn it off. That is the whole job. The tips below just make it more accurate, most of all in big rooms.</p>
    ${sec('What the app does', `<p>The camera sees the floor, walls, ceiling, doors, windows and furniture. It knows how high you hold the phone and how far it is tilted down, so it can measure how far away the line is where each wall meets the floor. It also follows how you move.</p>
      <p>While you scan, it draws points on the corners it has seen, a film over the walls and the furniture, and a first guess at every size. Tap any of it to hold the picture still and correct it: drag a point or a colored area, or tap a name or a size. When you tap <b>Camera off</b>, it measures everything again from the whole scan: it fits the walls and the shape of the room (L-shapes and notches too), finds the furniture, and sorts out clutter on the floor. Then you can ask for better layouts.</p><p class="mute sm">Everything happens on your phone. Up to 26 photos of each scan are kept on it, to check the room on and to build your furniture from. They never leave the phone, and go when you delete the room.</p>`)}
    ${sec('Before you start', `<ul><li>Enter your height once. It sets how high the phone is held and makes a big difference to accuracy. Find it under Scanner details.</li><li>Turn the lights on and open the curtains.</li><li>Clear the doorway so you can walk through.</li><li>Do not tidy up. Clutter is fine. The app picks out things on the floor and keeps them apart from furniture.</li></ul>`)}
    ${sec('How to hold the phone', `${G_PHONE}<ul><li>Hold it <b>upright</b> (portrait) at chest height. Keep it at that same height the whole time.</li><li>Tilt it down so the <b>bottom third of the screen shows floor</b> and you can see the line where the walls meet the floor.</li><li>Do not point it at the ceiling. The app will ask you to tilt up at the end, only if it needs to.</li><li>Move slowly and smoothly. Turn your whole body instead of swinging your arm.</li></ul>`)}
    ${sec('Normal rooms', `<p>Stand near the middle, or in the doorway. Turn slowly in one full circle. Pause for a moment facing each wall and each corner. Then tap <b>Camera off</b>.</p>`)}
    ${sec('Big rooms', `<p>For rooms over about 25 ft, open plans, lobbies and garages, walk instead of turning on the spot.</p>${G_LOOP}<ul><li>Walk a loop about <b>a third of the way in from the walls</b>. Every wall should be no more than 15 to 20 ft away when you face it.</li><li>Face each wall straight on for about a second.</li><li>Get close enough to see the floor line of far walls.</li><li>Cover every corner, alcove and L-shaped part. Walk into it.</li><li>Go a little slower than in a small room.</li><li>Finish where you started if you can. A full loop usually takes 1 to 2 minutes.</li></ul>`)}
    ${sec('Odd shapes', `${G_OFF}<p>Walk into each wing or notch and turn to face its walls. Do not scan it from the doorway.</p>`)}
    ${sec('What hurts accuracy', `<ul><li>Holding the phone at changing heights.</li><li>Tilting up so no floor shows.</li><li>Mirrors and glass walls.</li><li>Very dark rooms.</li><li>Walls fully hidden by furniture. The app guesses those, and tells you when it did.</li><li>People walking through.</li></ul>`)}
    ${sec('Checking the result', `<ul><li>Measure one wall with a tape and compare it with the plan. If it is off, use <b>Room size</b> under Correct something. The app learns from that.</li><li>If the app says walls were guessed, scan again and face those walls.</li><li>Under <b>Correct something</b>, drag a piece, door or window to move it. Tap a piece to rename it, change what it is, resize it, turn it or delete it. Tap a cut-out corner to change or delete it.</li><li>Hatched amber patches on the plan, and the <b>Clutter on the floor</b> list under it, are clothes, bags, boxes and other loose things. They are not furniture, so layouts leave them out: clear them first. If the app got one wrong, tap a patch and choose <b>This is furniture</b>, or tap a piece and choose <b>Not furniture: it is clutter</b>. Your change is saved in the room.</li></ul>`)}
    ${sec('What the hints mean', `<dl><dt>Turn around slowly. Walking is fine.</dt><dd>All good. Keep going.</dd><dt>Slow down a little.</dt><dd>You are moving too fast to track. Slow your turn or your walk.</dd><dt>Tilt the phone further down until some floor shows.</dt><dd>The camera sees no floor, so it cannot measure. Aim lower.</dd><dt>Tilt down so some floor shows.</dt><dd>Same thing, a little less urgent.</dd><dt>Too close to see the floor. Step back from the wall a little.</dt><dd>You are so near a wall that the floor line is below the screen. Back up a step.</dd><dt>Furniture hides the wall here. Tilt up until the ceiling shows.</dt><dd>The floor line is blocked, so the app measures from the top of the wall instead.</dd><dt>Almost done. Tilt up until you see the ceiling.</dt><dd>A ceiling or door top helps pin down the scale. Do it once, then finish.</dd><dt>Whole room seen. Turn the camera off.</dt><dd>The ring is full. Tap it.</dd></dl>`)}
    <div class="row gend">${back ? '<button class="btn main" type="button" id="gback">Back</button>' : '<button class="btn main" type="button" id="gback">Got it</button>'}</div></div>`);
  $('#gback', sheet).onclick = () => back ? back() : sheet.close();
}
// Once, before the first scan: the person's height is the best clue to scale. Starting from the sheet's own button
// keeps the tap that iOS needs for the motion and camera permissions.
function heightSheet() {
  open(`<h2>Before your first scan</h2><p class="mute sm">How tall are you? The app uses it to get sizes right. You can skip this, or change it later under Scanner details.</p>
    <label class="fld"><span>Your height</span><input class="in" id="h1" autocomplete="off" placeholder="5 ft 10 in or 178 cm"></label>
    <ul class="quick"><li>Hold the phone upright at chest height, with floor in the bottom third of the screen.</li><li>Turn slowly. In a big room, walk a loop a third of the way in from the walls.</li><li>Tap Camera off when the ring is full.</li></ul>
    <button class="btn quiet wide" type="button" id="hguide">Read the full how-to</button>
    <div class="row"><button class="btn main" type="button" id="hgo">Start scanning</button><button class="btn quiet" type="button" id="hskip">Skip</button></div>`);
  const go = keep => { if (keep) { const h = readHeight($('#h1', sheet).value); if (h > 48 && h < 90) { db.me = Math.round(h); log(`height set to ${db.me} in`); } } db.askedH = 1; save(); sheet.close(); notice = ''; render(); cameraOn(); };
  $('#hgo', sheet).onclick = () => go(true); $('#hskip', sheet).onclick = () => go(false);
  $('#hguide', sheet).onclick = () => { const v = $('#h1', sheet).value; guideSheet(() => { heightSheet(); $('#h1', sheet).value = v; }); };
}
function cameraOn() {
  toEye();
  stopNaming(); offer = null; mark('starting'); log(`camera on (${mode()})`);
  // iPhone only shows the motion prompt straight after a tap, so ask before anything else
  const motion = typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission ? DeviceOrientationEvent.requestPermission().catch(() => 'denied') : Promise.resolve('granted');
  startEye(); goLive(motion);
}
async function goLive(motion) {
  const me = sc = { pose: null, log: [], speed: 0, st: { tracks: [], around: 0, dark: 0, sd: 1 }, n: 0, held: null, born: Date.now(), shots: new Shots(), pics: [0, 1].map(() => document.createElement('canvas')) };
  scanner.innerHTML = `<div class="lv"><video playsinline muted autoplay></video><canvas class="ov" aria-hidden="true"></canvas><div class="ltop"><p class="hint" role="status"></p><div class="map" role="button" tabindex="0" aria-label="Room size. Tap to change it" data-s="size" hidden></div></div><div class="lbot"></div></div>`;
  if (!scanner.open) scanner.showModal(); paint(); liveEditor(me);
  me.brain = new Worker(new URL('./brain.js', import.meta.url), { type: 'module' }); me.brain.onmessage = e => onBrain(me, e.data); me.brain.onerror = e => { log('scan maths did not start: ' + e.message); if (sc === me) { me.broke = true; paint(); } };
  me.brain.postMessage({ type: 'start', lens: db.lens, height: phonePrior() }); cam.f = db.lens || .76;
  if (await motion !== 'granted') me.noMotion = true; if (sc !== me) return;
  addEventListener('deviceorientation', onTurn); setTimeout(() => { if (sc === me && !me.pose) { me.noMotion = true; paint(); } }, 2500);
  await camera(); if (sc !== me || me.done) return;
  try { me.lock = await navigator.wakeLock?.request('screen'); } catch { /* the screen may dim */ }
  if (sc !== me || me.done) { me.lock?.release(); return; }
  eye.busy = false; eye.on = onSeen; me.raf = requestAnimationFrame(tick); paint(); mark('scanning');
}
async function camera() {
  const me = sc, turn = me.cam = {}, gone = () => sc !== me || me.done || me.cam !== turn; me.camErr = false;
  try {
    if (!navigator.mediaDevices) throw 0;
    const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 }, frameRate: { ideal: 30 } } });
    if (gone()) return s.getTracks().forEach(t => t.stop()); me.stream = s; const v = $('video', scanner); v.srcObject = s; await v.play().catch(() => {});
    const fix = () => { if (!v.videoWidth || sc !== me) return; me.rot = (innerHeight > innerWidth) !== (v.videoHeight > v.videoWidth) ? 90 : 0; if (me.flipped) me.rot += 180; if (me.rot) log(`camera picture came sideways (${v.videoWidth} x ${v.videoHeight}); turning it`); turnVideo(v); };
    if (v.videoWidth) fix(); else v.addEventListener('loadedmetadata', fix, { once: true });
  } catch { if (!gone()) me.camErr = true; } if (!gone()) paint();
}
document.addEventListener('visibilitychange', async () => { if (document.visibilityState === 'visible' && sc && !sc.done && sc.lock?.released) { try { sc.lock = await navigator.wakeLock.request('screen'); } catch { /* the screen may dim */ } } });
function onTurn(e) {
  if (!sc || e.alpha === null || e.beta === null) return; if (sc.noMotion) { sc.noMotion = false; paint(); }
  const p = poseFrom(e.alpha, e.beta, e.gamma, screen.orientation?.angle ?? window.orientation ?? 0), t = performance.now(), q = sc.log[sc.log.length - 1];
  if (q && t > q.t) { const c = Math.max(-1, Math.min(1, p.fwd.reduce((s, v, i) => s + v * q.p.fwd[i], 0))); sc.speed = sc.speed * .85 + .15 * Math.acos(c) / (t - q.t) * 57300; }
  sc.pose = p; sc.log.push({ t, p }); if (sc.log.length > 40) sc.log.shift();
}
const frameC = document.createElement('canvas'), heldC = document.createElement('canvas');
// rot: how far to turn the camera's picture so it stands the way the phone is held (some iPhone home screen apps get it sideways)
function put(g, src, w, h, rot) { g.save(); g.translate(w / 2, h / 2); g.rotate(rot * Math.PI / 180); const s = rot % 180 ? [h, w] : [w, h]; g.drawImage(src, -s[0] / 2, -s[1] / 2, s[0], s[1]); g.restore(); }
function shot(src, w, h, rot = 0) { frameC.width = w; frameC.height = h; const g = frameC.getContext('2d', { willReadFrequently: true }); put(g, src, w, h, rot); return g.getImageData(0, 0, w, h).data; }
const dims = v => sc?.rot % 180 ? [v.videoHeight, v.videoWidth] : [v.videoWidth, v.videoHeight];
function turnVideo(v) { if (!v) return; const r = sc?.rot || 0, b = v.parentNode; v.classList.toggle('turned', !!r); v.style.transform = r ? `translate(-50%,-50%) rotate(${r}deg)` : ''; v.style.width = r % 180 ? b.clientHeight + 'px' : ''; v.style.height = r % 180 ? b.clientWidth + 'px' : ''; }
// About ten times a second a small grey picture goes to the movement tracker. Whenever the slow models are free, the same
// moment is also kept at full size until the tracker says what it should be used for.
function tick() {
  const me = sc; if (!me || me.done) return; me.raf = requestAnimationFrame(tick); if (me.frozen) return; const v = $('video', scanner); if (!v?.videoWidth || !me.pose) return;
  const now = performance.now(), [W, H] = dims(v), rot = me.rot || 0; if (eye.busy && me.sent && now - me.sent > 15000) { me.brain.postMessage({ type: 'lost', id: me.job }); eye.busy = false; }
  if (eye.state === 'ok' && now - (me.grey || 0) > 88) {
    me.grey = now; const k = 320 / Math.max(W, H), w = Math.round(W * k), h = Math.round(H * k), px = shot(v, w, h, rot), gray = new Uint8ClampedArray(w * h); for (let i = 0, j = 0; i < gray.length; i++, j += 4) gray[i] = (px[j] * 77 + px[j + 1] * 150 + px[j + 2] * 29) >> 8;
    const at = (me.log.findLast?.(l => l.t <= now - 50) || me.log[0])?.p || me.pose; let ask = 0; // the picture on screen is a moment old, so pair it with where the phone pointed then
    if (!eye.busy && !me.held && me.speed < 70) { const q = Math.min(1, 800 / Math.max(W, H)); heldC.width = Math.round(W * q); heldC.height = Math.round(H * q); put(heldC.getContext('2d'), v, heldC.width, heldC.height, rot); ask = ++me.n; me.held = { W, H }; }
    me.brain.postMessage({ type: 'see', gray: gray.buffer, w, h, pose: at, ask, at: Date.now(), n: me.seen = (me.seen || 0) + 1 }, [gray.buffer]);
  }
  overlay(v); cone(); if (now - (me.hintAt || 0) > 400) { me.hintAt = now; hint(); }
}
function onBrain(me, d) {
  if (sc !== me) return;
  if (d.type === 'job' && me.held && !me.done) {
    const { W, H } = me.held; me.held = null;
    if (d.kind === 'measure') { me.job = d.id; me.shots.add(d.id, heldC); { const c = me.pics[0]; c.width = heldC.width; c.height = heldC.height; c.getContext('2d').drawImage(heldC, 0, 0); } me.dim = [W, H]; me.sent = performance.now(); eye.busy = true; const [a, b] = SIZE[eye.mode], [w, h] = H >= W ? [a, b] : [b, a], px = shot(heldC, w, h).buffer; eye.w.postMessage({ type: 'measure', id: d.id, px, w, h }, [px]); }
  }
  if (d.type === 'here') me.to = d.at;
  if (d.type === 'state' && d.flip && !me.flipped) { // the picture is upside down compared with the motion sensors: turn it and start over
    me.flipped = true; me.rot = ((me.rot || 0) + 180) % 360; turnVideo($('video', scanner)); log('camera picture was upside down; turned it'); me.st = { tracks: [], around: 0, dark: 0, sd: 1 }; me.brain.postMessage({ type: 'start', lens: db.lens, height: phonePrior() }); return; }
  if (d.type === 'state') { const n = me.st.tracks.filter(t => t.ok && t.kind === 'floor').length; me.st = d; cam.f = d.lens; if (d.live && !me.frozen) { me.live = d.live; me.shown = withFixes({ ...d.live.room, id: 'live' }, d.live.fixes); me.pics.reverse(); me.to ||= { x: d.live.view.x, y: d.live.view.y }; } if (d.tracks.filter(t => t.ok && t.kind === 'floor').length > n) navigator.vibrate?.(12); drawMap(); tally(); }
  if (d.type === 'done') me.finish?.(d); if (d.type === 'oops') { log('scan maths: ' + d.text.split('\n').slice(0, 2).join(' ')); if (d.finish) me.finish?.({ f: null, part: 0 }); }
}
function onSeen(d) {
  if (!sc || sc.done || d.id !== sc.job) return; const [W, H] = sc.dim; sc.sent = 0;
  if (d.type === 'error') sc.brain.postMessage({ type: 'lost', id: d.id }); else sc.brain.postMessage({ type: 'measured', id: d.id, grid: d.grid, W, H }, [d.grid.cls.buffer, d.grid.fm.buffer, d.grid.cm.buffer]);
}
const fitCover = v => { const b = v.parentNode, w = b.clientWidth, h = b.clientHeight, [W, H] = dims(v), k = Math.max(w / W, h / H); return { w, h, k, x: (w - W * k) / 2, y: (h - H * k) / 2 }; };
// The film and the points over the live picture. The room is the rough fit so far; the phone's own motion keeps it in place between fits.
function overlay(v) {
  const me = sc, q = me.to; if (!me.live || !q) return; const p = me.at ||= { ...q }, far = Math.hypot(q.x - p.x, q.y - p.y); for (const k of ['x', 'y']) p[k] += (q[k] - p[k]) * (far > 40 ? 1 : .22); me.ed?.draw(); drawMap();
}
const turnBy = (th, v) => { const s = Math.sin(th), c = Math.cos(th); return [v[0] * c - v[1] * s, -(v[0] * s + v[1] * c), v[2]]; };
// a wall is drawn only as far as it has been seen; where two seen walls meet, there is a corner
const seenBy = (r, sides) => (e, i) => { const E = edgesOf(r), n = E.length, of = e => (Math.abs(e.n[1]) > .5 ? (e.n[1] > 0 ? 0 : 2) : e.n[0] > 0 ? 3 : 1), box = e => { const k = of(e); return [e.a[1], r.W - e.a[0], r.L - e.a[1], e.a[0]][k] < 1; }, on = e => !box(e) || !!sides[of(e)]; if (!on(e)) return null; if (!box(e)) return [0, 1]; const [lo, hi] = sides[of(e)], x = Math.abs(e.n[1]) > .5, a = x ? e.a[0] : e.a[1], b = x ? e.b[0] : e.b[1], t = [(lo - a) / (b - a), (hi - a) / (b - a)].sort((p, q) => p - q).map(v => Math.max(0, Math.min(1, v))); if (on(E[(i + n - 1) % n]) || t[0] * e.len < 10) t[0] = 0; if (on(E[(i + 1) % n]) || (1 - t[1]) * e.len < 10) t[1] = 1; return t[1] - t[0] > .04 ? t : null; };
function liveEditor(me) {
  const c = $('.ov', scanner); me.ed?.end(); me.ed = editor(c, { stick,
    get: () => { const b = c.parentNode, w = b.clientWidth, h = b.clientHeight, foot = $('.lbot', scanner)?.offsetHeight || 0, bottom = h - foot - 4, top = ($('.hint', scanner)?.getBoundingClientRect().bottom || 0) + 6, mp = $('.map', scanner), mr = mp && !mp.hidden && mp.getBoundingClientRect(), keep = mr ? [[mr.left - 6, 0, w, mr.bottom + 6]] : null; /* labels stay clear of the little map */ if (me.frozen) { const z = me.frozen, room_ = h - foot; return { room: draft, view: z.view, pic: z.pic, w, h, box: place(z.view.W, z.view.H, w, room_, 1.35), edit: true, top, bottom, keep }; }
      const v = $('video', scanner); if (!me.live || !me.pose || !me.at || !v?.videoWidth) return null; const m = fitCover(v), [W, H] = dims(v), L = me.live; return { room: me.shown, w, h, box: m, top, bottom, keep, seen: seenBy(me.shown, L.sides), view: { x: me.at.x, y: me.at.y, z: L.camH, fwd: turnBy(L.th, me.pose.fwd), right: turnBy(L.th, me.pose.right), up: turnBy(L.th, me.pose.up), f: cam.f, W, H } }; },
    wake: h => { if (!h || !me.live || me.done || !me.pics[1].width) return; freeze(me); const w = h.kind === 'ceiling' ? { wall: h.wall, key: 'h' } : h.kind === 'length' ? { wall: h.wall } : h.kind === 'name' || h.pile !== undefined ? { id: h.id, pile: h.pile, key: h.key || 'name' } : null; if (w) touch(me, w, changed, true); }, change: before => changed(me, before), open: w => touch(me, w) });
}
// A tap on a wall or a piece holds the picture still, so it can be corrected without keeping the phone up.
function freeze(me) { me.frozen = { view: me.live.view, th: me.live.th, camH: me.live.camH, pic: me.pics[1], past: [] }; me.held = null; draft = JSON.parse(JSON.stringify(me.shown)); draft.name = 'Room'; $('.lv', scanner).classList.add('held'); paint(); me.ed.draw(); }
function thaw(me) { me.shown = draft || me.shown; me.frozen = null; draft = null; me.ed.sel = null; $('.lv', scanner)?.classList.remove('held'); me.log = []; if (eye) eye.busy = false; me.brain.postMessage({ type: 'pause' }); paint(); }
function changed(me, before) { const z = me.frozen; if (!z || !draft) return; z.past.push(before); tapes(me, before, draft); me.brain.postMessage({ type: 'fix', list: fixesOf(before, draft, z) }); paint(); }
// a tap on a name or a size: the same sheets as everywhere else in the app
// quick: opened with one tap while filming, so filming goes on by itself afterwards (unless something was removed: then Undo stays within reach)
function touch(me, w, done = changed, quick = false) {
  const before = JSON.parse(JSON.stringify(room())), n = r => r.items.length + '/' + (r.clutter || []).length; if (w.size) roomSheet(); else if (w.wall !== undefined) wallSheet(w.wall, w.key); else if (w.pile !== undefined) clutterSheet(w.pile, w.key); else if (room().items.some(i => i.id === w.id)) itemSheet(w.id, w.key); if (!sheet.open) { if (quick) thaw(me); return; }
  sheet.addEventListener('close', () => setTimeout(() => { if (room() && JSON.stringify(before) !== JSON.stringify(room())) done(me, before); if (quick && me.frozen && draft && n(before) === n(draft)) thaw(me); me.ed?.draw(); }, 0), { once: true });
}
function drawMap() { const m = $('.map', scanner), r = sc.shown; if (!m || !r || sc.mapped === r) return; sc.mapped = r; m.hidden = false; m.innerHTML = draw(r, r.items, { px: 118 }).replace('</svg>', `<g class="me"><path d="M0 0L-34 -62H34Z"/><circle r="6"/></g></svg>`) + `<b>${feet(r.W)} × ${feet(r.L)}</b>`; cone(); }
function cone() { const g = $('.map .me', scanner), p = sc.at; if (g && sc.pose && p && sc.live) g.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${(heading(sc.pose) - sc.live.th) * 57.2958})`); }
function hint() {
  const h = $('.hint', scanner); if (!h || !sc) return; let s; if (sc.frozen) { const t = 'Drag a point or a colored area. Tap a name or a size to change it.'; if (h.textContent !== t) h.textContent = t; return; } const a = sc.st.around, full = a > .93; if (full) sc.fullAt ||= performance.now();
  if (sc.camErr) s = 'The camera is blocked.'; else if (sc.noMotion) s = 'Motion sensors are blocked.'; else if (eye.state === 'fail') s = 'The scanner could not start.'; else if (eye.state !== 'ok') s = 'Getting ready…';
  else if (sc.broke) s = 'The scanner could not start.';
  else if (sc.req) s = sc.req.text;
  else if (sc.st.ask && (full || sc.st.ask.id === 'light')) s = sc.st.ask.text;
  else if (full && sc.st.sd > .033 && performance.now() - sc.fullAt < 9000) s = 'Almost done. Tilt up until you see the ceiling.'; // a ceiling or door top pins down the scale
  else if (full) s = 'Whole room seen. Turn the camera off.';
  else if (sc.live && !sc.told && sc.speed < 12 && sc.st.around > .3) s = 'Tap any name or size to change it.';
  else if (sc.speed > 38) s = 'Slow down a little.';
  else if (sc.st.ask) s = sc.st.ask.text;
  else if (sc.st.dark > 1 && sc.pose?.fwd[2] > -.55) s = 'Tilt the phone further down until some floor shows.';
  else if (sc.st.dark > 1 && sc.st.close) s = 'Too close to see the floor. Step back from the wall a little.';
  else if ((sc.st.dark > 1 && sc.pose?.fwd[2] > -.2) || sc.pose?.fwd[2] > .05) s = 'Tilt down so some floor shows.';
  else if (sc.st.need === 'up' && sc.pose?.fwd[2] < .15) s = 'Furniture hides the wall here. Tilt up until the ceiling shows.';
  else s = 'Turn around slowly. Walking is fine.';
  if (h.textContent !== s) h.textContent = s; const b = $('.off', scanner); if (b) { b.style.setProperty('--a', Math.round(a * 100) + '%'); b.classList.toggle('full', full); }
}
function tally() { const q = $('.stat', scanner); if (q && sc) q.textContent = sc.st.frames ? `${sc.st.frames} views measured, floor in ${sc.st.floor}` : ''; const p = $('.got', scanner); if (!p) return; const n = {}; for (const t of sc.st.tracks) if (t.ok && t.kind === 'floor') { const k = CATALOG[t.type].label; n[k] = (n[k] || 0) + 1; } const c = sc.st.tracks.filter(t => t.kind === 'clutter').length; p.textContent = !Object.keys(n).length && sc.st.seen?.length ? 'Seen so far: ' + sc.st.seen.join(', ') : Object.entries(n).map(([k, v]) => v > 1 ? `${k} ×${v}` : k).concat(c ? [`${c} pile${c > 1 ? 's' : ''} on the floor`] : []).join(', '); }

function paint() {
  const b = $('.lbot', scanner); if (!b || !sc) return; const off = `<button class="off" data-s="off"><span>Camera off</span></button>`;
  if (sc.frozen) b.innerHTML = `<div class="row"><button class="btn" data-s="undo" ${sc.frozen.past.length ? '' : 'disabled'}>Undo</button><button class="btn main" data-s="thaw">Keep scanning</button></div>`;
  else if (eye.state === 'fail') b.innerHTML = `<p>The scanner did not finish downloading. The first use needs a good connection.</p><div class="row"><button class="btn" data-s="close">Close</button><button class="btn main" data-s="reload">Try again</button></div>`;
  else if (sc.broke) b.innerHTML = `<p>This browser could not start the scanner. Update iOS, then try again.</p><button class="btn main wide" data-s="close">Close</button>`;
  else if (sc.camErr) b.innerHTML = `<p>Allow the camera for this site in your browser settings, then try again.</p><div class="row"><button class="btn" data-s="close">Close</button><button class="btn main" data-s="cam">Try again</button></div>`;
  else if (sc.noMotion) b.innerHTML = `<p>Distances come from the phone’s tilt and turn, so scanning needs motion access. Close Roomshift completely, reopen it, and allow motion when asked. Computers without motion sensors cannot scan.</p><button class="btn main wide" data-s="close">Close</button>`;
  else if (eye.state === 'loading') b.innerHTML = `<p>Setting up for the first time. About 16 MB, then it is kept on this phone.</p><div class="prog"><i style="width:${eye.p * 100}%"></i></div>${off}`;
  else { b.innerHTML = `<p class="got" aria-live="polite"></p><p class="stat"></p>${off}`; tally(); } hint();
}
function stopLive() { if (!sc) return; sc.done = true; cancelAnimationFrame(sc.raf); sc.stream?.getTracks().forEach(t => t.stop()); sc.lock?.release?.().catch(() => {}); if (eye) eye.on = null; }
// The motion listener stays on through the check round: iPhones restart the compass angle from a new zero when it is taken off.
function closeScan() { mark(false); stopLive(); removeEventListener('deviceorientation', onTurn); sc?.brain?.terminate(); sc?.ed?.end(); sc = null; draft = null; if (scanner.open) scanner.close(); scanner.innerHTML = ''; fromScan(); }
const roomKind = it => guessRoom([...it.map(i => i.type), ...it.flatMap(i => (kindOf(i.kind)?.label || '').toLowerCase().split(/\s+/))])?.id || 'living-room';
const nameRoom = (it, kind = roomKind(it)) => { const b = ROOM[kind]?.name || 'Room'; let n = b, k = 2; while (db.rooms.some(r => r.name === n)) n = `${b} ${k++}`; return n; };
// What to improve when nobody has asked for anything in particular.
function autoPlan(r) {
  const p = parse(''), h = t => r.items.some(i => i.type === t), s = Object.values(r.small || {}).reduce((n, v) => n + v.n, 0);
  const t = ROOM[r.kind]; if (t) { p.goals = {}; t.aims.forEach((a, i) => p.goals[a] = i ? .5 : 1); } else if (h('fridge') || h('stove') || h('sink')) p.goals = { counter: 1, flow: .5 }; else p.goals = { open: 1, flow: .5 }; if (s > 12) p.goals.storage = .5; return p;
}
// Camera off: finish the measurements, build the plan and work out better layouts, with nothing left to press.
async function cameraOff() {
  const me = sc, brief = Date.now() - me.born < 8000; stopLive(); mark('building'); waiting('Scan stopped. Working out the room’s shape, size and furniture…'); // brief: stopped at once, not a slow phone
  if (me.req) { me.brain.postMessage({ type: 'did', req: me.req }); me.req = null; }
  let got = await work(me, { type: 'finish' }); got = got.f ? got : me.good || got;
  // the check round: a few questions, with the camera coming back on when the app needs to see more
  while (sc === me && got.ask && got.f && got.part >= .2) {
    me.good = { ...got, ask: null }; mark(false); const a = await askCheck(got); if (sc !== me) return; mark('building');
    if (a.done) break;
    if (a.more) return moreViews(got.ask);
    waiting('One moment…'); got = await work(me, a.skip ? { type: 'skip', req: got.ask } : { type: 'reply', req: got.ask, value: a.value }); if (!got.f) got = me.good;
  }
  if (sc !== me) return; const { f, part, out, targets, openings, lens, sure, unc, place, frames = 0, floor = 0 } = got;
  log(`camera off: ${frames} views measured, ${floor} showed floor, ${Math.round(part * 100)}% of the turn` + (f ? `, room ${f.W} x ${f.L} in${f.cuts.length ? `, ${f.cuts.length} cut-out` : ''}, ${out.items.length} pieces, ${out.clutter?.length || 0} clutter patches` : ', no room') + (eye?.ms ? `, ${Math.round(eye.ms)} ms a picture` : ''));
  if (!f || part < .2) { closeScan(); tab = 'room'; res = null;
    notice = place?.questions[0]?.id === 'light' ? place.questions[0].text : frames < 3 && !brief ? `The scanner only measured ${frames} view${frames === 1 ? '' : 's'}${eye?.mode === 'full' ? '. This phone may be too slow for Full detail, so switch to Light under Scanner details' : ', so it never got going. Hold still for a second at the start, then turn slowly'}.` : floor < 3 && !brief ? 'The scanner rarely saw the floor, which it measures from. Hold the phone at chest height, tilt it down a little, and turn on more lights.' : 'That was too short to measure the room. Turn the camera on again and turn around slowly, all the way round, with some floor in view.';
    render(); if (frames >= 3 && !brief) typedRoom(); return; }
  if (sure) db.lens = db.lens ? db.lens * .6 + lens * .4 : lens; if (f.sd < .06) db.phone = { h: f.camH, sd: Math.max(.035, Math.hypot(f.sd, .03)) }; // remembered, so the next scan starts better informed
  const r = newRoom({ W: f.W, L: f.L, H: f.H || 96, cuts: f.cuts, poly: f.poly || null, ...openings, small: out.small, clutter: out.clutter || [], items: [], scan: { W: f.W, L: f.L, h: f.camH }, ...(place?.outdoor ? { outdoor: true, edges: place.edges } : {}) }); if (out.items.length) r.items = await settle(r, out.items); r.kind = roomKind(r.items); r.name = nameRoom(r.items, r.kind); const off = unc ? Math.ceil(2 * Math.max(unc.W, unc.L) * 100) : 0; r.check = f.taped?.W && f.taped?.L ? 0 : f.guessed || (floor < frames * .3 ? 1 : 0) || (off > 12 ? 1 : 0); // both lengths taped: nothing left to doubt
  if (place?.outdoor) { r.kind = outdoorKind(place, r.W, r.L); r.name = nameRoom(r.items, r.kind); }
  r.org = [0, 0]; withFixes(r, got.fixes || []); for (const i of r.items) delete i.from; // what was corrected while filming. org: how far the plan has shifted since the photos were placed on it
  db.rooms.push(r); db.cur = r.id; save(); tab = 'room'; res = null; ask = askErr = '';
  let views = []; try { views = (await work(me, { type: 'views' })).views || []; await Promise.all(me.shots.wait || []); views = views.filter(v => me.shots.map?.has(v.id)).map(v => ({ ...v, blob: me.shots.map.get(v.id) })); } catch (e) { log('photos: ' + e.message); }
  if (sc !== me) return; me.brain.terminate(); mark(false);
  if (views.length > 1) { try { await keepPhotos(r, views); await review(me, r); } catch (e) { console.warn(e); log('check on the photos: ' + (e?.message || e)); } if (sc !== me) return; }
  closeScan();
  if (r.check) notice = f.guessed ? `${f.guessed > 1 ? `${f.guessed} walls were` : 'One wall was'} hidden behind furniture or never in view, so the size is a best guess. Check it under Correct something, or scan again tilting the phone down so the floor along every wall shows.` : 'The scan was shaky or saw little floor, so the size may be off by more than usual. Check one wall with a tape measure under Correct something; the app learns from it.';
  else if (r.poly) notice = `The room is not a rectangle, so the plan follows its outline: ${r.poly.length} walls.`;
  else if (r.cuts.length) notice = 'The room is not a plain rectangle, so a corner has been cut out of the plan. If it is wrong, tap the cut-out to change or delete it.';
  if (!r.check && f.taped) notice ||= 'The sizes you measured with a tape are used as they are.';
  else if (!r.check && off > 2) notice ||= `Sizes from the camera are usually within ${off}% here. Measure with a tape if you need them exact.`;
  if (place?.questions.length && !f.taped) notice = [notice, ...place.questions.slice(0, 2).map(q => q.text)].filter(Boolean).join(' ');
  notice ||= part < .85 ? `Only about ${Math.round(part * 100)}% of the room was seen, so the rest is a guess. A full turn gives a better plan.` : !r.items.length ? 'The room was measured, but no furniture was recognized. More light usually helps.' : '';
  if (r.items.some(i => !i.locked)) go(autoPlan(r)); else { render(); scrollTo(0, 0); }
  grow(r).finally(() => { r.grown = 1; save(); nameScan(r, targets, me.shots); });
}
/* ---------- The photos of a scan: checking the room on them, and building the furniture from them ---------- */
const photoKey = r => 'photos:' + r.id, lookKey = (r, id) => `look:${r.id}:${id}`;
async function keepPhotos(r, views) { const pick = pickPhotos(r, views); await keep.put(photoKey(r), { views: pick.map(({ id, ...v }) => v) }); r.photos = pick.length; save(); }
// The room drawn over the photos it was measured from. Everything on them can be dragged or tapped. Resolves when it is put away.
async function review(me, r) {
  const all = (await keep.get(photoKey(r)))?.views || []; if (!all.length) return; if (!scanner.open) scanner.showModal();
  const show = all.filter(v => v.show), V = show.length ? show : all.slice(0, 10), urls = V.map(v => URL.createObjectURL(v.blob)), past = []; let i = 0, pic = null;
  scanner.innerHTML = `<div class="rv"><div class="rvp"><canvas aria-label="Photo from the scan with the walls and furniture marked"></canvas></div><div class="rvb"><p class="rvh" role="status"></p><div class="strip" role="group" aria-label="Photos">${urls.map((u, k) => `<button data-p="${k}" aria-label="Photo ${k + 1}"><img src="${u}" alt=""></button>`).join('')}</div><div class="row"><button class="btn" data-r="undo" disabled>Undo</button><button class="btn main" data-r="done">Looks right</button></div></div></div>`;
  const c = $('.rvp canvas', scanner), say = $('.rvh', scanner), undo = $('[data-r=undo]', scanner);
  const text = () => { const s = me.ed.sel, it = s?.id !== undefined && r.items.find(q => q.id === s.id), e = s?.wall !== undefined && edgesOf(r)[s.wall]; say.textContent = it ? 'Drag it to move it, or drag a point to resize it. Tap a size to type it.' : e ? `This wall is ${inches(e.len)}. Drag it, or tap the size to type it.` : 'Is everything in the right place? Drag a point or a colored area, or tap a name or a size.'; };
  const done = (_, before) => { past.push(before); undo.disabled = false; res = null; save(); text(); };
  me.ed?.end(); me.ed = editor(c, { stick, get: () => { const b = c.parentNode, v = V[i]; return pic && { room: r, view: v, pic, w: b.clientWidth, h: b.clientHeight, box: place(v.W, v.H, b.clientWidth, b.clientHeight, 1.35), edit: true, top: 8, bottom: b.clientHeight - 20 }; }, change: b => done(me, b), pick: text, open: w => touch(me, w, done) });
  const go = async k => { i = k; $$('[data-p]', scanner).forEach((b, q) => b.setAttribute('aria-pressed', q === k)); $(`[data-p="${k}"]`, scanner)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); const p = await createImageBitmap(V[k].blob); if (i !== k || !me.ed) return p.close?.(); pic?.close?.(); pic = p; me.ed.draw(); text(); };
  const again = () => me.ed?.draw(); addEventListener('resize', again); await go(0);
  await new Promise(ok => { me.checking = ok; scanner.onclick = e => { const b = e.target.closest('[data-p],[data-r]'); if (!b) return; if (b.dataset.p) go(+b.dataset.p); else if (b.dataset.r === 'done') ok(); else { const q = past.pop(); if (q) { putBack(r, q); save(); } undo.disabled = !past.length; me.ed.draw(); text(); } }; });
  me.checking = null; scanner.onclick = null; removeEventListener('resize', again); me.ed.end(); me.ed = null; pic?.close?.(); pic = null; urls.forEach(u => URL.revokeObjectURL(u)); save();
}
// the same check, opened later from the room's page
async function checkPhotos() { const r = room(); if (!r?.photos || sc) return; const me = sc = { done: true }; const was = JSON.stringify(r.items.map(i => [i.id, i.kind || i.type])); try { await review(me, r); } catch (e) { console.warn(e); toast('The photos of this room could not be opened.'); } sc = null; if (scanner.open) scanner.close(); scanner.innerHTML = ''; res = null; save(); render(); if (was !== JSON.stringify(r.items.map(i => [i.id, i.kind || i.type]))) grow(r); }
// Each piece is built from the photos that show it: its shape and its real colors. One at a time, in the background.
let making = null;
async function grow(r, ids) {
  if (!r?.photos) return; if (making) { making.next = [r, ids]; return; } const me = making = { r, n: 0, of: 0 };
  try {
    const all = (await keep.get(photoKey(r)))?.views; if (!all?.length) return; const want = r.items.filter(i => ids ? ids.includes(i.id) : !i.look && !i.plain); me.of = want.length; if (!want.length) return; bars();
    const w = new Worker(new URL('./builder.js', import.meta.url), { type: 'module' }), seen = new Map(), c = document.createElement('canvas');
    const pixels = async v => { let p = seen.get(v); if (!p) { const b = await createImageBitmap(v.blob); c.width = b.width; c.height = b.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); b.close?.(); p = { px: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height }; seen.set(v, p); if (seen.size > 10) seen.delete(seen.keys().next().value); } return p; };
    for (const it of want) {
      me.n++; bars(); if (!r.items.includes(it) && !(r.items.find(i => i.id === it.id))) continue; const views = []; for (const v of viewsFor(r, it, all)) { const pic = await pixels(v.view), k = pic.w / v.view.W; views.push({ eye: v.eye, fwd: v.view.fwd, right: v.view.right, up: v.view.up, f: v.view.f, pic, cls: v.view.cls, gw: v.view.gw, gh: v.view.gh }); }
      const m = views.length < 2 ? { why: 'seen in too few photos' } : await new Promise(ok => { const late = setTimeout(() => ok({ why: 'took too long' }), 60000); w.onmessage = e => { clearTimeout(late); ok(e.data); }; w.onerror = e => { clearTimeout(late); ok({ why: e.message || 'stopped' }); }; w.postMessage({ id: it.id, item: { type: it.type, x: it.x, y: it.y, w: it.w, d: it.d, h: it.h, r: it.r, spin: it.spin }, views, others: r.items.filter(o => o.id !== it.id).map(o => ({ ...rect(o), h: o.h || 30, type: o.type })) }); });
      const now = r.items.find(i => i.id === it.id); if (m.why) { log(`${it.name}: standard model (${m.why})`); if (now && ids) toast(`There are not enough clear photos of the ${it.name.toLowerCase()}.`); continue; } if (!now) continue;
      c.width = m.tex.w; c.height = m.tex.h; c.getContext('2d').putImageData(new ImageData(m.tex.px, m.tex.w, m.tex.h), 0, 0); const pic = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .88)); if (!pic) continue;
      for (let k = 1; k < m.uv.length; k += 2) m.uv[k] = 1 - m.uv[k]; await keep.put(lookKey(r, it.id), { pos: m.pos, nor: m.nor, uv: m.uv, idx: m.idx, pic, w: m.w, d: m.d, h: m.h }); now.look = Date.now(); log(`${it.name}: built from ${m.views} photos in ${m.ms} ms, ${Math.round(m.seen * 100)}% seen`); save(); if (room() === r && !drag && !sheet.open) sync();
    }
    w.terminate();
  } catch (e) { console.warn(e); log('building furniture: ' + (e?.message || e)); } finally { making = null; bars(); if (me.next) grow(...me.next); }
}
/* ---------- Naming what was found (after the camera is off) ---------- */
const pictures = new Map();
// The naming model is a big download, so it only starts after a yes. Once it is on the phone nobody is asked again.
let offer = null;
async function allowNames(tier) {
  try { if (await (await caches.open('roomshift-models')).match(MODELS[tier].url)) return true; } catch { /* no cache storage */ }
  return new Promise(ok => { offer = { mb: Math.round(MODELS[tier].bytes / 1e6), ok: yes => { offer = null; ok(yes); render(); } }; if (tab === 'room') { const y = scrollY; render(); scrollTo(0, y); } });
}
function offerBlock() { return offer ? `<div class="note" role="status"><h3>Name the things I found?</h3><p class="sm">This needs a one-time download of about ${offer.mb} MB, so Wi-Fi is best. Your pictures stay on this phone.</p><div class="chips"><button class="chip" data-names="yes">Download</button><button class="chip" data-names="no">Not now</button></div></div>` : ''; }
function nameScan(r, targets, shots) {
  if (eye) { eye.w?.terminate(); eye = null; } // the scanner's model is let go first, so the two never share memory
  offer = null; nameThings(r, targets, shots, { allow: allowNames, db, save, render: renamed, toast, log, pictures, worker: () => new Worker(new URL('./recognise.js', import.meta.url), { type: 'module' }) });
}
// layouts hold copies of the pieces, so they are planned again when names change
// only when a kind of thing changed. Names that arrive while someone is typing, dragging or elsewhere wait their turn.
let later = 0;
function renamed(now) {
  clearTimeout(later); if (now !== true && (tab !== 'room' || drag || sheet.open || document.activeElement?.id === 'q')) { later = setTimeout(renamed, 800); return; }
  const r = room(), y = scrollY, by = new Map((r?.items || []).map(i => [i.id, i])), O = res?.options;
  const fits = O?.length && O.every(o => o.items.every(i => i.added || (by.get(i.id)?.type === i.type && by.get(i.id).locked === i.locked))) && [...by.keys()].every(id => O.some(o => o.items.some(i => i.id === id)));
  if (res?.plan && !fits) return go(res.plan);
  if (fits) for (const o of O) { for (const i of o.items) { const q = by.get(i.id); if (q && !i.added) Object.assign(i, { name: q.name, thing: q.thing, store: q.store }); } for (const m of o.moves) if (by.has(m.id)) m.name = by.get(m.id).name; }
  render(); scrollTo(0, y);
}
function otherSheet(key) {
  const r = room();
  open(`<form method="dialog"><h2>What is this?</h2><label class="fld"><span>Name</span><input class="in" name="what" maxlength="28" autocomplete="off"></label><button class="btn main wide" value="ok">Done</button></form>`);
  const f = $('form', sheet); f.onsubmit = () => { answer(db, r, key, f.elements.what.value); save(); renamed(true); };
}
const waiting = text => { scanner.innerHTML = `<div class="lv"><div class="over" role="status">${esc(text)}</div></div>`; };
const work = (me, msg) => new Promise(ok => { const late = setTimeout(() => ok({ f: null, part: 0, slow: true }), 90000); me.finish = d => { clearTimeout(late); ok(d); }; me.brain.postMessage(msg); });
// One question at a time. Resolves with { value }, { more }, { skip } or { done }.
function askCheck({ ask: a, doubt }) {
  const box = (n, l) => `<label class="fld"><span>${l}</span><input class="in" name="${n}" type="number" inputmode="decimal" min="0" step="any"></label>`;
  const body = a.kind === 'yesno' ? `<div class="row"><button class="btn" data-a="no">No</button><button class="btn main" data-a="yes">Yes</button></div>`
    : a.kind === 'tape' ? `<form id="tape">${doubt ? '<p>That is far from what the camera saw. Check you measured between those two walls, then enter it again.</p>' : ''}<div class="two">${box('ft', 'Feet')}${box('in', 'Inches')}</div><div class="row"><button type="button" class="btn" data-a="skip">Skip</button><button class="btn main">Use this</button></div></form>`
      : `<div class="row"><button class="btn" data-a="skip">Skip</button><button class="btn main" data-a="more">Turn the camera on</button></div>`;
  scanner.innerHTML = `<div class="lv"><div class="lbot"><p role="status"><b>${esc(a.text)}</b></p><p class="stat">${esc(a.why)}</p>${body}<button class="btn" data-a="done">Show my room now</button></div></div>`;
  return new Promise(ok => {
    $$('[data-a]', scanner).forEach(b => b.onclick = () => ok({ yes: { value: true }, no: { value: false }, skip: { skip: true }, more: { more: true }, done: { done: true } }[b.dataset.a]));
    const f = $('#tape', scanner); if (f) f.onsubmit = e => { e.preventDefault(); const v = (parseFloat(f.elements.ft.value) || 0) * 12 + (parseFloat(f.elements.in.value) || 0); if (v > 0) ok({ value: v }); };
  });
}
// The camera comes back on and the same scan carries on.
async function moreViews(req) {
  const me = sc; Object.assign(me, { done: false, req, held: null, log: [], pose: null, speed: 0 }); me.st = { ...me.st, ask: null };
  scanner.innerHTML = `<div class="lv"><video playsinline muted autoplay></video><canvas class="ov" aria-hidden="true"></canvas><div class="ltop"><p class="hint" role="status"></p><div class="map" role="button" tabindex="0" aria-label="Room size. Tap to change it" data-s="size" hidden></div></div><div class="lbot"></div></div>`;
  me.brain.postMessage({ type: 'resume' }); paint(); liveEditor(me); await camera(); if (sc !== me || me.done) return;
  try { me.lock = await navigator.wakeLock?.request('screen'); } catch { /* the screen may dim */ }
  if (sc !== me || me.done) { me.lock?.release(); return; }
  eye.busy = false; eye.on = onSeen; me.raf = requestAnimationFrame(tick); paint(); mark('scanning');
}
// leaving the second round keeps the room that was already measured
const quit = () => sc.checking ? sc.checking() : sc.frozen ? thaw(sc) : sc.good ? cameraOff() : closeScan();
scanner.addEventListener('cancel', e => { e.preventDefault(); if (sc && (!sc.done || sc.checking)) quit(); });
scanner.addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (!b || !sc) return; ({ size: () => { const me = sc; if (!me.live || me.done) return; const quick = !me.frozen; if (quick) { if (!me.pics[1].width) return; freeze(me); } touch(me, { size: 1 }, changed, quick); }, thaw: () => { sc.told = 1; thaw(sc); }, undo: () => { const z = sc.frozen, b = z?.past.pop(); if (!b) return; const now = JSON.parse(JSON.stringify(draft)); putBack(draft, b); tapes(sc, now, draft); sc.brain.postMessage({ type: 'fix', list: fixesOf(now, draft, z) }); paint(); sc.ed.draw(); }, off: () => eye.state === 'ok' ? cameraOff() : quit(), close: quit, cam: camera, reload: () => { startEye(); eye.on = onSeen; paint(); } })[b.dataset.s]?.(); });
addEventListener('pagehide', () => { mark(false); try { localStorage.removeItem(FRONT); } catch { /* fine */ } }); // closed on purpose, not a crash
document.addEventListener('visibilitychange', () => { if (sc && !sc.done) mark(document.hidden ? false : 'scanning'); if (!document.hidden && sc && !sc.done) { if (sc.stream?.getTracks().some(t => t.readyState === 'ended')) camera(); else $('video', scanner)?.play?.().catch(() => {}); } });

/* ---------- News ---------- */
let nk = 'all', nState = 'idle', nItems = null;
const ago = t => { const d = (Date.now() - t) / 864e5; return d < 1 && d > -1 ? 'Today' : d < 2 ? 'Yesterday' : d < 14 ? `${Math.floor(d)} days ago` : new Date(t).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }); };
function newsView() {
  const c = news.cached(), all = nItems || c?.items || news.STARTER, list = all.filter(i => nk === 'all' || i.kind === nk);
  return `<div class="head"><h1>New in organizing</h1><button class="btn quiet" data-do="news" ${nState === 'load' ? 'disabled' : ''}>${nState === 'load' ? 'Loading…' : 'Refresh'}</button></div>
    <div class="chips" style="margin-top:0">${[['all', 'Everything'], ['cabinets', 'Cabinets and closets'], ['furniture', 'Furniture'], ['organizing', 'Organizing']].map(([k, t]) => `<button class="chip" data-nk="${k}" aria-pressed="${nk === k}">${t}</button>`).join('')}</div>
    ${nState === 'fail' ? `<p class="err" role="alert">Could not reach the news feeds. ${c ? 'These are the last stories saved.' : 'These are starter stories.'} Check your connection, then refresh.</p>` : ''}
    ${list.length ? list.map(i => `<a class="story" href="${esc(i.link)}" target="_blank" rel="noopener noreferrer"><b>${esc(i.title)}</b><span class="mute sm">${esc(i.source)}, ${ago(i.date).replace(/^(Today|Yesterday)/, m => m.toLowerCase())}</span></a>`).join('') : `<p class="mute">Nothing in this group right now. Try Everything.</p>`}`;
}
async function loadNews() { if (nState === 'load') return; nState = 'load'; nItems = null; render(); const part = l => { nItems = l; if (tab === 'news') render(); }; try { nItems = (await news.refresh(part)).items; nState = 'ok'; } catch { nItems = null; nState = 'fail'; } if (tab === 'news') render(); }

/* ---------- Books ---------- */
const COL = ['#1b5e9e', '#8c3b2e', '#2f6b52', '#6b4a86', '#16283b', '#8a5a12', '#28707a', '#9a3d62'];
let hand = null, bi = 0, dropIn = false;
let decorSeed = 0, decorStyle = null;
function decorView() {
  const r = room(); if (!r) return `<div class="head"><h1>Decor</h1></div><p class="mute">Scan a room first, or look at the sample room. Advice here is sized to your room.</p><button class="power" data-do="on">${CAM}Camera on</button>`;
  const t = ROOM[r.kind], st = stylesFor(r, decorSeed), pick = STYLES.find(x => x.name === decorStyle) || st[0], tips = advice(r);
  return `<div class="head"><h1>Decor</h1><button class="btn main" data-do="dshuffle">Shuffle styles</button></div>
    <p class="mute">${esc(r.name)}${t && t.name !== r.name.replace(/ \d+$/, '') ? `, ${esc(t.name.toLowerCase())}` : ''}. Sizes are worked out from your scan.</p>
    <div class="styles" role="group" aria-label="Styles that suit this room">${st.map(x => `<button class="style" data-style="${esc(x.name)}" aria-pressed="${x === pick}"><span class="swatch">${x.colors.map(c => `<i style="background:${c}"></i>`).join('')}</span><b>${esc(x.name)}</b></button>`).join('')}</div>
    <section class="book"><h2>${esc(pick.name)}</h2><p class="pal">${pick.colors.map((c, i) => `<span><i style="background:${c}"></i>${['Walls and big pieces, 60%', 'Second color, 30%', 'Accent, 10%', 'Wood or metal', 'Lines and frames'][i]}</span>`).join('')}</p>
      <p><b>Materials.</b> ${esc(pick.materials)}.</p><p><b>Pieces that say it.</b> ${esc(cap1(pick.pieces))}.</p><p><b>Rule.</b> ${esc(pick.tip)}</p></section>
    <h2 style="margin-top:26px">For this room</h2><ul class="advice">${tips.map(a => `<li><span class="t">${esc(a.t)}</span><span class="n">${esc(a.n)}</span><span class="w">${esc(a.why)}</span></li>`).join('')}</ul>
    <p class="mute sm">Not the right kind of room? <button class="btn quiet" data-do="kind">Change room type</button></p>`;
}
const cap1 = x => x.charAt(0).toUpperCase() + x.slice(1);
function booksView() {
  hand ||= deal(6); const b = hand[bi], kept = db.saved.includes(b.id);
  const html = `<div class="head"><h1>Books to read</h1><button class="btn main" data-do="shuffle">Shuffle</button></div>
    <div class="shelf" role="group" aria-label="Books on the shelf">${hand.map((x, i) => `<button class="spine${dropIn ? ' in' : ''}" data-b="${i}" aria-pressed="${i === bi}" aria-label="${esc(x.title)} by ${esc(x.author)}" style="--i:${i};background:${COL[x.id % COL.length]};height:${196 + x.id * 37 % 62}px"><span>${esc(x.title)}</span></button>`).join('')}</div>
    <section class="book" aria-live="polite"><h2>${esc(b.title)}</h2><p class="mute">${esc(b.author)}, ${TOPIC[b.topic].toLowerCase()}</p><p>${esc(b.why)}</p><div class="row"><button class="btn" data-do="keep">${kept ? 'Remove from list' : 'Save to read'}</button><a class="btn" style="color:inherit;text-decoration:none" target="_blank" rel="noopener noreferrer" href="https://openlibrary.org/search?q=${encodeURIComponent(b.title + ' ' + b.author.split(/ &| and /)[0])}">Find a copy</a></div></section>
    ${db.saved.length ? `<h2 style="margin-top:30px">Your reading list</h2><ul class="saved">${db.saved.map(i => BOOKS[i]).filter(Boolean).map(x => `<li><span>${esc(x.title)}<small>${esc(x.author)}</small></span><button class="btn quiet" data-unsave="${x.id}" aria-label="Remove ${esc(x.title)}">Remove</button></li>`).join('')}</ul>` : ''}`;
  dropIn = false; return html;
}

/* ---------- The 3D front: a shelf in the room, and the room itself ---------- */
// js/shell.js draws it; everything it shows and every change it makes goes through here. The pages above still hold all the
// tools and open as a panel over it. Where 3D cannot run, none of this starts and the pages are used on their own.
const stage = $('#stage'), hud = $('#hud'), sayBox = $('#say'), root = document.documentElement;
let front = null, at = 'home', panel = false, mounting = 0, fails = 0, said = '', spot = [0, 0], before = '', example = null;
const SHELF = [
  ['Declutter', 'Where to start when there is simply too much.', /^(The Life-Changing|Decluttering at|It.s All Too|Making Space|Spark Joy)/],
  ['Systems', 'Bins, labels and places that stay tidy.', /^(The Home Edit|Real Life|Organizing Solutions|Remodelista)/],
  ['Habits', 'Small routines that keep a room clear.', /^(How to |Outer Order|Organized Enough)/],
  ['Small rooms', 'Living well with less floor.', /^(Goodbye, Things|The Minimalist Home|The Gentle Art)/],
  ['Cozy homes', 'Arranging a room so it feels finished.', /^(Cozy Minimalist|Styled|The Interior Design)/],
  ['The classics', 'The ones worth reading twice.', /^(A Pattern|Organizing from|The Organized Mind)/]];
let volumes = null;
const mixUp = l => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const fill = () => { const left = new Set(BOOKS); volumes = SHELF.map(([name, cover, re]) => { const mine = BOOKS.filter(b => re.test(b.title)); mine.forEach(b => left.delete(b)); return { name, cover, mine }; }); volumes[5].mine.push(...left); return volumes.map(v => ({ name: v.name, pages: [{ cover: v.cover }, ...mixUp(v.mine).map(b => ({ id: b.id, t: b.title, a: b.author, w: b.why }))] })); };
let shelfBooks = null;
const stories = () => (nItems || news.cached()?.items || news.STARTER).slice(0, 4).map(i => ({ title: i.title, link: i.link, by: `${i.source}, ${ago(i.date).replace(/^(Today|Yesterday)/, m => m.toLowerCase())}` }));
// the wall takes the clearest color of a look: its first color is nearly always white
const wallColor = s => { const f = h => { const n = parseInt(h.slice(1), 16), v = [n >> 16 & 255, n >> 8 & 255, n & 255], l = (v[0] * .3 + v[1] * .59 + v[2] * .11) / 255; return (Math.max(...v) - Math.min(...v)) / 255 + (l < .3 ? -1 : l > .9 ? -.3 : 0); }; return s.colors.slice(1, 4).reduce((a, b) => f(b) > f(a) + .02 ? b : a); };
const CHOSEN = { Scandinavian: '#a8b5a2', Japandi: '#c8bba7', 'Mid-century modern': '#2f6c6a', Bohemian: '#d98b5f', Coastal: '#9cc3cf' }; // picked by eye; the fan opens with these
const looks = r => { // five looks that suit the room, no two walls alike
  const o = [], near = (a, b) => [1, 3, 5].reduce((t, i) => t + Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)), 0) < 45;
  for (const s of [...(decorSeed ? stylesFor(r, decorSeed) : Object.keys(CHOSEN).map(n => STYLES.find(s => s.name === n))), ...STYLES]) { if (!s) continue; const c = CHOSEN[s.name] || wallColor(s); if (o.length < 5 && !o.some(x => x.name === s.name || near(x.c, c))) o.push({ name: s.name, c }); } return o;
};
const shown = () => room() || (example ||= sample());
const PAINT = '#a3c0cf', painted = () => room()?.paint || db.paint || PAINT;
let coat = '', newsSig = '';
function tint(c) { const n = parseInt(c.slice(1), 16), m = v => Math.round(v + (255 - v) * .62); root.style.setProperty('--wall', `rgb(${m(n >> 16 & 255)},${m(n >> 8 & 255)},${m(n & 255)})`); $('meta[name=theme-color]').content = c; }
// bring the 3D view in line with whatever just changed
function sync() {
  if (!SHELL) return; const r = shown(), after = res?.options?.length && res.show === 'after', o = after ? res.options[res.i] : null;
  if (front) {
    try {
      front.setRoom(r, o ? o.items : r.items, r.name, after ? 'after' : 'before'); front.setStyles(looks(r)); const n = stories(), k = JSON.stringify(n); if (k !== newsSig) { newsSig = k; front.setNews(n); }
      if (painted() !== coat) { coat = painted(); front.paint(coat); tint(coat); }
    } catch (e) { console.error(e); log('3D view: ' + e.message); }
  }
  bars();
}
function bars() {
  if (!SHELL) return; const r = room(), x = '<button class="orb" data-h="home" aria-label="Back to the shelf"><svg viewBox="0 0 22 22" aria-hidden="true"><path d="M5 5l12 12M17 5 5 17"/></svg></button>', b = (h, t, k = '') => `<button class="cap" data-h="${h}" ${k}>${t}</button>`; let html = '';
  if (at === 'room') {
    const O = res?.options, after = O?.length && res.show === 'after', o = after && O[res.i], gain = after ? headline(o) : '';
    html = (making?.of && making.r === r && !after ? `<p class="line" role="status">Building your furniture from the photos, ${making.n} of ${making.of}</p>` : res?.busy ? `<p class="line" role="status">Finding a better layout…</p>` : after ? `<div class="line"><span><b>${esc(o.title)}</b>${gain ? ` <em>${esc(gain)}</em>` : ''}</span>${O.length > 1 ? `<button data-h="next">Next of ${O.length}</button>` : ''}<button data-h="use" class="yes">Use it</button></div>` : '') +
      `<div class="row3">${x}<div class="two" role="group" aria-label="Layout" data-on="${after || res?.busy ? 1 : 0}"><button data-h="now" aria-pressed="${!after && !res?.busy}">Now</button><button data-h="new" aria-pressed="${!!(after || res?.busy)}">New</button></div>${b('panel', 'Details')}</div>`;
  } else if (at === 'books') { const [i, p] = spot, id = shelfBooks?.[i]?.pages[p]?.id; html = `<div class="row3">${x}${id === undefined ? (db.saved.length ? b('list', 'Reading list') : '') : b('save', db.saved.includes(id) ? 'Saved' : 'Save', `aria-pressed="${db.saved.includes(id)}"`) + b('find', 'Find a copy')}</div>`; }
  else if (at === 'news') html = `<div class="row3">${x}${b('panel', 'More news')}</div>`; else if (at === 'decor') html = `<div class="row3">${x}${b('looks', 'Other looks')}${b('panel', 'About this look')}</div>`;
  if (hud.dataset.html !== at + html) { hud.dataset.html = at + html; hud.innerHTML = html; } hud.classList.toggle('on', !!html && !!front);
  const q = notice || (offer ? 'I can put names to the things I found. Open Details to choose.' : r && askBlock(r, pictures) ? 'I have a question about something I found. It is under Details.' : ''), on = !!front && !panel && q && q !== said && (at === 'room' || (at === 'home' && !!notice));
  if (sayBox.dataset.q !== q) { sayBox.dataset.q = q; sayBox.innerHTML = q ? `<p>${esc(q)}</p><button data-h="ok" aria-label="Close this message">OK</button>` : ''; } sayBox.classList.toggle('on', !!on);
}
function visit(k, i) { // go to one of the places on the shelf
  if (k === 'scan') { act.on(); return; }
  if (k === 'room' && !room()) { const s = shown(); example = null; db.rooms.push(s); db.cur = s.id; save(); notice = 'This is a sample room. To see your own, go back to the shelf and tap the camera.'; }
  if (panel) closePanel(); front?.go(k, i);
}
function arrive(k) { at = k; if (k !== 'home' && k !== 'scan') tab = k; else tab = 'room'; if (k === 'books') { const q = front.page(); spot = q; } if (k === 'news' && Date.now() - (news.cached()?.at || 0) > 108e5) loadNews(); render(); }
function openPanel() { panel = true; root.classList.add('panel'); render(); scrollTo(0, 0); view.focus({ preventScroll: true }); }
function closePanel() { panel = false; root.classList.remove('panel'); if (res && !res.options?.length && !res.busy) res = null; render(); }
document.addEventListener('click', e => {
  const b = e.target.closest('[data-h]'); if (!b) return; const r = room();
  ({ home: () => visit('home'), go: () => visit(...JSON.parse(b.dataset.to)), panel: openPanel, done: closePanel, ok: () => { said = sayBox.dataset.q; bars(); },
    now: () => { if (res?.busy) act.back(); else show('before'); }, new: () => { if (res?.busy) return; if (res?.options?.length) show('after'); else if (r?.items.length) act.auto(); else toast('There is no furniture in this room yet. Scan it, or add pieces under Details.'); },
    next: () => { res.i = (res.i + 1) % res.options.length; res.show = 'after'; render(); }, use: () => act.use(), looks: () => { decorSeed++; render(); },
    save: () => { const id = shelfBooks[spot[0]].pages[spot[1]].id; db.saved = db.saved.includes(id) ? db.saved.filter(i => i !== id) : [...db.saved, id]; save(); bars(); },
    find: () => { const q = shelfBooks[spot[0]].pages[spot[1]]; window.open(`https://openlibrary.org/search?q=${encodeURIComponent(q.t + ' ' + q.a.split(/ &| and /)[0])}`, '_blank', 'noopener'); }, list: listSheet })[b.dataset.h]?.();
});
function listSheet() {
  const li = db.saved.map(i => BOOKS[i]).filter(Boolean); open(`<h2>Your reading list</h2>${li.length ? `<ul class="saved">${li.map(x => `<li><span>${esc(x.title)}<small>${esc(x.author)}</small></span><button class="btn quiet" data-un="${x.id}" aria-label="Remove ${esc(x.title)}">Remove</button></li>`).join('')}</ul>` : '<p class="mute">Nothing saved yet.</p>'}<button class="btn wide" data-shut>Close</button>`, bars);
  $('[data-shut]', sheet).onclick = () => sheet.close(); $$('[data-un]', sheet).forEach(b => b.onclick = () => { db.saved = db.saved.filter(i => i !== +b.dataset.un); save(); listSheet(); });
}
const hooks = {
  change: arrive, tap: (k, i) => { visit(k, i); return false; }, peek: () => { if (!room()) sync(); }, story: s => window.open(s.link, '_blank', 'noopener'), page: (i, p) => { spot = [i, p]; bars(); },
  paint: (name, c) => { decorStyle = name; coat = c; tint(c); const r = room(); if (r) r.paint = c; else db.paint = c; save(); },
  look: (r, id) => keep.get(lookKey(r, id)),
  item: (id, pile) => { const r = room(); if (pile) clutterSheet(+id.slice(4)); else if (r?.items.some(i => i.id === id)) itemSheet(id); else toast('This piece is part of the new layout. Tap “Use it” to keep it.'); },
  grab: () => { before = JSON.stringify(room()); },
  move: (id, x, y) => { const r = room(), it = r?.items.find(i => i.id === id); if (!it) return null; it.x = x; it.y = y; keepIn(r, it); stick(r, it); return it; },
  moved: (id, undo) => { if (undo) putBack(room(), JSON.parse(before)); res = null; save(); render(); },
  lost: () => { log('3D view: the phone took its memory back'); unmount(); if (!sc) setTimeout(() => mountFront(at), 400); },
};
function unmount() { mounting++; front?.dispose(); front = null; stage.classList.remove('up'); bars(); }
async function mountFront(to = 'home') {
  if (!SHELL || front) return; const me = ++mounting; at = to; stage.classList.remove('up');
  try { const n = +localStorage.getItem(FRONT) || 0; localStorage.setItem(FRONT, n + 1); } catch { /* private mode */ }
  const calm = () => { try { localStorage.removeItem(FRONT); } catch { /* fine */ } };
  try {
    const m = await import('./shell.js'), c = document.createElement('canvas'); c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'A shelf built into the wall of your room'); $('canvas', stage)?.remove(); stage.prepend(c); newsSig = coat = '';
    const f = await m.mount(c, new URL('../assets/3d/', import.meta.url).href, { books: shelfBooks ||= fill(), news: stories(), styles: looks(shown()) }, hooks);
    if (me !== mounting) { f.dispose(); return; } front = f; if (window.TEST3D) window.front3d = f; sync(); if (to === 'room') f.go('room'); await f.start({ from: to === 'home' && !hello ? 'room' : to === 'room' ? 'room' : 'home' }); hello = true;
    if (me !== mounting) return; stage.classList.add('up'); fails = 0; setTimeout(calm, 3000); sync();
  } catch (e) {
    console.warn(e); if (me !== mounting) return; log('3D view did not start: ' + (e?.message || e)); unmount(); if (++fails < 2) return setTimeout(() => mountFront(to), 800); calm(); simple(navigator.onLine === false ? 'The 3D view needs a connection the first time. Here is the simple view for now.' : 'The 3D view could not start on this phone, so here is the simple view.');
  }
}
let hello = false;
function simple(text) { SHELL = false; panel = false; root.classList.remove('shell', 'panel'); notice ||= text; tab = 'room'; render(); }
function startFront() {
  if (!SHELL) return; let n = 0; try { n = +localStorage.getItem(FRONT) || 0; } catch { /* fine */ }
  if (n >= 2) { try { localStorage.removeItem(FRONT); } catch { /* fine */ } db.flat = 1; save(); SHELL = false; notice ||= 'The 3D view stopped twice on this phone, so Roomshift switched to the simple view. You can turn 3D back on under Scanner details.'; return; }
  root.classList.add('shell'); tint(painted()); $('#places').innerHTML = [['Your room', ['room']], ...SHELF.map(([n], i) => ['Book: ' + n, ['books', i]]), ['News', ['news']], ['Decor', ['decor']], ['Scan a room', ['scan']]].map(([t, to]) => `<button data-h="go" data-to='${JSON.stringify(to)}'>${esc(t)}</button>`).join(''); mountFront('home');
}
// The camera on the shelf comes up to your eye; the real one takes over once the lens fills the screen. The 3D view is then let
// go completely, because the scanner needs the phone's memory.
let scanRoom = null, gone = 0;
function toEye() { if (!SHELL) return; if (panel) closePanel(); scanRoom = db.rooms.length; if (front) { scanner.classList.add('iris'); at = 'scan'; front.go('scan'); } clearTimeout(gone); gone = setTimeout(() => { scanner.classList.remove('iris'); if (sc) unmount(); }, 1700); }
function fromScan() { if (!SHELL) return; clearTimeout(gone); scanner.classList.remove('iris'); setTimeout(() => { const to = scanRoom !== null && db.rooms.length > scanRoom ? 'room' : 'home'; scanRoom = null; said = ''; if (front) { front.go(to); } else mountFront(to); }, 0); }

/* ---------- Wiring ---------- */
function render() {
  if (draft) return; // nothing behind the camera needs drawing
  view.innerHTML = { room: roomView, news: newsView, books: booksView, decor: decorView }[tab]();
  $$('#tabs button').forEach(b => b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  sync();
}
const act = {
  flat: () => { db.flat = SHELL ? 1 : 0; try { localStorage.removeItem(FRONT); } catch { /* fine */ } save(); location.href = location.pathname; },
  photos: checkPhotos, guide: () => guideSheet(), on: () => { if (!db.me && !db.askedH && !db.rooms.some(r => r.scan)) return heightSheet(); notice = ''; render(); cameraOn(); }, auto: () => { ask = askErr = notice = ''; go(autoPlan(room())); }, sample: () => { const s = sample(); db.rooms.push(s); db.cur = s.id; save(); render(); scrollTo(0, 0); },
  blank: () => { const r = newRoom(); db.rooms.push(r); db.cur = r.id; ask = askErr = ''; save(); render(); sizeSheet(); },
  rooms: roomsSheet, add: addSheet, kind: kindSheet, dshuffle: () => { decorSeed++; render(); }, dstyle: () => {}, size: sizeSheet, back: () => { run++; res = null; notice = askErr = ''; render(); scrollTo(0, 0); }, retry: () => go(res.plan),
  more: async () => { if (!res?.options || res.moreBusy) return; const me = res, r = room(); me.moreBusy = 'Looking for more ways'; render(); try { const had = me.options.length; await moreLayouts(r, me.plan, me, s => { if (res === me) me.moreBusy = s; const el = $('[role=status]'); if (el && res === me) el.textContent = s; }); if (me.options.length > had) { me.i = had; me.show = 'after'; } } catch (e) { console.error(e); me.done = true; } me.moreBusy = ''; if (res === me) { render(); if (me.show === 'after') show('after'); } },
  use: () => { const o = res.options[res.i]; res = null; undoable('Plan updated to the new layout', r => { r.items = o.items.map(({ added, ...i }) => i); }); scrollTo(0, 0); },
  copylog: () => { const t = [`Roomshift, ${navigator.userAgent}`, `setting ${MODES[mode()]}, isolated ${self.crossOriginIsolated}, cores ${navigator.hardwareConcurrency}`, ...(db.log || [])].join('\n'); navigator.clipboard?.writeText(t).then(() => toast('Copied. Paste it in a message to whoever is helping.'), () => toast('Copying is blocked here. Take a screenshot instead.')); }, news: loadNews, shuffle: () => { hand = deal(6); bi = 0; dropIn = true; render(); $('[data-do=shuffle]').focus({ preventScroll: true }); }, keep: () => { const id = hand[bi].id; db.saved = db.saved.includes(id) ? db.saved.filter(i => i !== id) : [...db.saved, id]; save(); render(); },
};
view.addEventListener('input', e => { if (e.target.id === 'q') ask = e.target.value; });
view.addEventListener('keydown', e => { if (e.target.id === 'q' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(e.target.value); } });
view.addEventListener('submit', e => { e.preventDefault(); submit($('#q').value); });
view.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.do) act[d.do]?.();
  else if (d.cl !== undefined) clutterSheet(+d.cl);
  else if (d.names) offer?.ok(d.names === 'yes');
  else if (d.say !== undefined) { const named = answer(db, room(), +d.say, d.name); save(); named ? renamed(true) : render(); }
  else if (d.other !== undefined) otherSheet(+d.other);
  else if (d.ex) { const q = $('#q'); ask = q.value.trim() ? q.value.trim().replace(/[,.]?$/, ', ') + d.ex.toLowerCase() : d.ex; q.value = ask; }
  else if (d.drop) { const p = res.plan, c = chips(p)[d.drop]; if (c.key === 'goals') delete p.goals[c.val]; else if (c.key === 'lockAll') p.lockAll = false; else p[c.key] = p[c.key].filter(v => v !== c.val); if (Object.keys(p.goals).length || p.remove.length || p.add.length || p.near.length) go(p); else act.back(); }
  else if (d.opt) { res.i = +d.opt; $$('.opt').forEach((x, i) => x.setAttribute('aria-pressed', i === res.i)); const y = scrollY; const svg = $('#stagep svg').cloneNode(true); res.show = 'after'; render(); $('#stagep').replaceChildren(svg); svg.getBoundingClientRect(); show('after'); scrollTo(0, y); $$('.opt')[res.i].focus({ preventScroll: true }); }
  else if (d.show) show(d.show);
  else if (d.nk) { nk = d.nk; render(); }
  else if (d.b) { bi = +d.b; render(); $$('.spine')[bi].focus({ preventScroll: true }); }
  else if (d.mode) { db.mode = d.mode; save(); if (eye) { eye.w?.terminate(); eye = null; } log('setting: ' + MODES[d.mode]); render(); }
  else if (d.style) { decorStyle = d.style; render(); }
  else if (d.unsave) { db.saved = db.saved.filter(i => i !== +d.unsave); save(); render(); }
});
$('#tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (tab === b.dataset.tab && tab === 'room' && res) act.back(); tab = b.dataset.tab; if (tab === 'books') { hand = deal(6); bi = 0; dropIn = true; } render(); scrollTo(0, 0); if (tab === 'news' && Date.now() - (news.cached()?.at || 0) > 108e5) loadNews(); });
let lastW = innerWidth; addEventListener('resize', () => { if (innerWidth !== lastW && !drag) { lastW = innerWidth; render(); } });
if (window.TEST3D) Object.assign(window, { hotspots: () => sc?.ed?.hot, making: () => !!making, regrow: () => grow(room()) });
startFront(); render();
// photos and models of rooms that are gone; and pieces that were still waiting to be built when the app was closed
setTimeout(() => { const on = new Set(db.rooms.map(r => r.id)); keep.drop(k => /^(photos|look):/.test(k) && !on.has(k.split(':')[1])); const r = room(); if (r?.photos && !r.grown) grow(r).then(() => { r.grown = 1; save(); }); }, 4000);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
try { if (!SHELL && localStorage.getItem('roomshift.warm')) setTimeout(startEye, 800); } catch { /* private mode */ } // already downloaded: have it ready before the camera goes on
// your height, typed under Scanner details
document.addEventListener('change', e => { if (e.target.id !== 'myh') return; const h = readHeight(e.target.value); db.me = h > 48 && h < 90 ? Math.round(h) : 0; save(); log(db.me ? `height set to ${db.me} in` : 'height cleared'); render(); });
