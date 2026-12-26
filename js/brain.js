// Background worker for the scan's arithmetic. Frames queue up here in order, so none are lost while a long sum runs.
import { Scan } from './scan.js';
import { cam } from './path.js';
import { report } from './place.js';
import { OBJ } from './classes.js';
import { targetsOf } from './crops.js';
import { CATALOG } from './catalog.js';
import { Things } from './objects.js';
let s = null, jobs = new Map(), n = 0, born = 0, last = null;
const dot = ({ x, y }) => ({ x, y });
/* ---------- the live picture: a rough fit, shown over the camera while filming ---------- */
// The room is still measured properly only once, after the camera stops. This uses the rough fit that the movement tracker
// needs anyway, plus its own copy of the furniture finder, so showing it cannot change the final result.
let peek = null, rough = null, cost = 0, fixes = [];
const turned = (f, v) => { const s = Math.sin(f.th), c = Math.cos(f.th); return [v[0] * c - v[1] * s, -(v[0] * s + v[1] * c), v[2]]; };
const viewOf = (f, fr) => ({ id: fr.jid, ...s.fit.place(fr.pos, f), z: f.camH, fwd: turned(f, fr.pose.fwd), right: turned(f, fr.pose.right), up: turned(f, fr.pose.up), f: cam.f, W: fr.W, H: fr.H });
const ceiling = f => s.fit.upSure ? Math.round(Math.max(78, Math.min(200, (1 + s.fit.up) * f.camH))) : 96;
// which stretch of each of the four sides has really been seen, in plan inches along it; null for a side not seen yet
function sidesOf(f) {
  const S = Math.sin(f.th), c = Math.cos(f.th), d = f.d, at = [[], [], [], []], n = [new Set(), new Set(), new Set(), new Set()];
  s.fit.frames.forEach((fr, i) => { for (const p of fr.pts) { if (!p.base) continue; const x = fr.pos[0] + p.x, y = fr.pos[1] + p.y, P = x * S + y * c, R = x * c - y * S; [P, R, -P, -R].forEach((u, k) => { if (Math.abs(u - d[k]) < Math.max(.16, d[k] * .08)) { at[k].push(k % 2 ? (d[0] - P) / (d[0] + d[2]) * f.L : (R + d[3]) / (d[1] + d[3]) * f.W); n[k].add(i); } }); } });
  return at.map((v, k) => { if (v.length < 14 || n[k].size < 2) return null; v.sort((a, b) => a - b); return [v[Math.floor(v.length * .03)], v[Math.floor(v.length * .97)]]; });
}
function live(fr) {
  const f = s.fit.fit; if (!f || s.fit.frames.filter(r => r.ok).length < 4 || !(f.W > 0 && f.L > 0)) return null; const t = performance.now();
  if (!rough || cost < 90 || s.fit.frames.length % 3 === 0) { peek ||= new Things(); peek.build(s.fit, false); rough = peek.result(); } cost = cost * .5 + (performance.now() - t) * .5;
  return { room: { W: f.W, L: f.L, H: ceiling(f), cuts: (f.cuts || []).map(q => ({ ...q })), poly: null, doors: [], windows: [], ...rough }, view: viewOf(f, fr), th: f.th, camH: f.camH, sides: sidesOf(f), fixes: mapped(f) };
}
// A change made by hand is remembered from where the phone stood in the picture it was made on, so it lands in the right
// place however the fit moves afterwards. p: [right, forward] in phone heights from that spot.
const spot = (f, id, p) => { const fr = s.fit.frames.find(r => r.jid === id); if (!fr) return null; const q = s.fit.place([fr.pos[0] + p[0], fr.pos[1] + p[1]], f); return [q.x, q.y]; };
const mapped = f => fixes.map(({ id, at, ...o }) => ({ ...o, at: at.map(p => spot(f, id, p)) })).filter(o => o.at.every(Boolean));
function state() {
  // nothing is shown until the scan stops
  const f = null, out = { items: [], clutter: [] }, last = s.fit.frames[s.fit.frames.length - 1], at = born;
  // need 'up': two views in a row showed wall but nothing to measure it by, so the hint does not flicker
  const base = { type: 'state', lens: cam.f, camH: f?.camH ?? 54, turn: f?.th ?? 0, around: s.around, dark: s.dark, frames: s.fit.frames.length, floor: s.fit.frames.filter(r => r.ok).length, sd: f?.sd ?? 1, room: null,
    need: s.fit.frames.slice(-2).filter(r => !r.pts.length && r.wall.length > 30).length === 2 ? 'up' : '', close: !!last && !last.ok && last.wall.length > last.gw * last.gh * .3, flip: s.fit.frames.length >= 4 && s.upright < -.25,
    tracks: out.items.map(i => ({ id: i.id, kind: 'floor', ok: true, type: i.type, at, away: 0, it: { x: i.x, y: i.y, w: i.w, d: i.d, r: i.r, h: i.h } }))
      .concat(out.clutter.map((c, k) => ({ id: 'c' + k, kind: 'clutter', ok: true, name: c.name, at, away: 0, it: { x: (c.x0 + c.x1) / 2, y: (c.y0 + c.y1) / 2, w: c.x1 - c.x0, d: c.y1 - c.y0, r: 0, h: 0 } }))) };
  // while scanning nothing is fitted yet: list the kinds of things seen in several views
  const cnt = new Map(); for (const fr of s.fit.frames) for (const o of fr.obs) { const I = OBJ[o.k]; if (I && I.group !== 'skip') { const n = I.group === 'clutter' ? 'things on the floor' : (CATALOG[I.type]?.label || I.type).toLowerCase(); cnt.set(n, (cnt.get(n) || 0) + 1); } }
  const here = report(s); base.outdoor = here.outdoor; const poor = here.questions.find(q => q.id === 'light' || q.id === 'blurry') || null;
  base.seen = [...cnt].filter(([, v]) => v >= 12).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k]) => k);
  // what to ask while filming; worked out now and then, not for every view
  if (s.fit.frames.length % 6 === 0) s.hinted = s.ask(true); base.ask = poor ? { ...poor, id: 'light', text: poor.text.replace(', then scan again', '') } : s.hinted || null; try { base.live = live(last); } catch (e) { console.warn('live view: ' + e); base.live = null; } return base;
}
function done() {
  const part = s.around, f = s.finish(), frames = s.fit.frames.length, floor = s.fit.frames.filter(r => r.ok).length, unc = f && s.fit.uncertainty(f);
  const out = f ? s.things.result() : null; let targets = []; try { if (f) targets = targetsOf(f, s.fit.frames, out); } catch (e) { console.warn('naming views: ' + e); }
  last = { type: 'done', place: report(s), targets, part, frames, floor, f: f && { W: f.W, L: f.L, camH: f.camH, sd: f.sd, cuts: f.cuts || [], poly: f.poly || null, guessed: f.guessed || 0, taped: f.taped || null, H: ceiling(f) }, fixes: f ? mapped(f) : [], unc: unc && { W: unc.W, L: unc.L }, ask: f ? s.ask(false) : null, lens: cam.f, sure: s.path.info > 4000, openings: f ? s.fit.openings() : null, out };
  postMessage(last);
}
onmessage = ({ data: d }) => {
  try {
    if (d.type === 'start') { cam.f = d.lens || .76; s = new Scan({ height: d.height, lens: !!d.lens }); jobs.clear(); peek = rough = null; fixes = []; cost = 0; born = Date.now() - 1000; return; } if (!s) return;
    if (d.type === 'see') { s.see(new Uint8ClampedArray(d.gray), d.w, d.h, d.pose); if (d.ask) { const j = s.take(); if (j) { j.at = d.at; jobs.set(++n, j); } postMessage({ type: 'job', id: j ? n : 0, kind: j ? j.kind : 'rest', ask: d.ask }); }
      if (d.n % 2 === 0 && s.fit.fit) { const q = s.here; if (q) postMessage({ type: 'here', at: dot(s.fit.place(q)) }); } }
    if (d.type === 'fix') { for (const o of d.list) { const k = fixes.findIndex(q => q.key === o.key); if (k >= 0) fixes[k] = o; else fixes.push(o); } }
    if (d.type === 'tape') { s.fit.tapes = s.fit.tapes.filter(t => Math.abs(Math.sin(t.az - d.az)) > .7); if (d.inches) s.fit.tapes.push({ az: d.az, inches: d.inches }); s.fit.solve(); }
    if (d.type === 'pause') { const l = s.limit; s.resume(); s.limit = Math.max(l, s.limit); }
    // every measured view with its labels, for checking the room on the photos and for building the furniture from them
    if (d.type === 'views') { const f = s.fit.fit; postMessage({ type: 'done', views: s.fit.frames.filter(r => r.jid !== undefined && r.g && !r.noisy).map(r => ({ ...viewOf(f, r), gw: r.g.gw, gh: r.g.gh, cls: r.g.cls })) }); }
    if (d.type === 'lost') { s.drop(jobs.get(d.id)); jobs.delete(d.id); }
    if (d.type === 'measured') { const j = jobs.get(d.id); if (!j) return; jobs.delete(d.id); s.measured(j, d.grid, d.W, d.H); if (j.key.fr) j.key.fr.jid = d.id; postMessage(state()); }
    // the scan is kept after it is worked out, so that answers and more views can be added to it
    if (d.type === 'finish') done();
    if (d.type === 'resume') s.resume();
    if (d.type === 'did') s.asked.push(d.req.id);
    if (d.type === 'skip') { s.asked.push(d.req.id); postMessage({ ...last, ask: s.ask(false) }); }
    if (d.type === 'reply') { if (!s.reply(d.req, d.value)) postMessage({ ...last, ask: d.req, doubt: true }); else if (d.req.kind === 'tape' || d.value === false) done(); else postMessage({ ...last, ask: s.ask(false) }); }
  } catch (e) { postMessage({ type: 'oops', text: String(e?.stack || e), finish: ['finish', 'skip', 'reply', 'views'].includes(d.type) }); }
};
