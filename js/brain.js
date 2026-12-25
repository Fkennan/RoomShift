// Background worker for the scan's arithmetic. Frames queue up here in order, so none are lost while a long sum runs.
import { Scan } from './scan.js';
import { cam } from './path.js';
import { report } from './place.js';
import { OBJ } from './classes.js';
import { targetsOf } from './crops.js';
import { CATALOG } from './catalog.js';
let s = null, jobs = new Map(), n = 0, born = 0, last = null;
const dot = ({ x, y }) => ({ x, y });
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
  if (s.fit.frames.length % 6 === 0) s.hinted = s.ask(true); base.ask = poor ? { ...poor, id: 'light', text: poor.text.replace(', then scan again', '') } : s.hinted || null; if (f) { base.room = { W: f.W, L: f.L, cuts: f.cuts || [], ...s.fit.openings(), items: out.items, clutter: out.clutter }; base.stand = dot(s.fit.place(s.here)); } return base;
}
function done() {
  const part = s.around, f = s.finish(), frames = s.fit.frames.length, floor = s.fit.frames.filter(r => r.ok).length, unc = f && s.fit.uncertainty(f);
  const out = f ? s.things.result() : null; let targets = []; try { if (f) targets = targetsOf(f, s.fit.frames, out); } catch (e) { console.warn('naming views: ' + e); }
  last = { type: 'done', place: report(s), targets, part, frames, floor, f: f && { W: f.W, L: f.L, camH: f.camH, sd: f.sd, cuts: f.cuts || [], poly: f.poly || null, guessed: f.guessed || 0, taped: f.taped || null }, unc: unc && { W: unc.W, L: unc.L }, ask: f ? s.ask(false) : null, lens: cam.f, sure: s.path.info > 4000, openings: f ? s.fit.openings() : null, out };
  postMessage(last);
}
onmessage = ({ data: d }) => {
  try {
    if (d.type === 'start') { cam.f = d.lens || .76; s = new Scan({ height: d.height, lens: !!d.lens }); jobs.clear(); born = Date.now() - 1000; return; } if (!s) return;
    if (d.type === 'see') { s.see(new Uint8ClampedArray(d.gray), d.w, d.h, d.pose); if (d.ask) { const j = s.take(); if (j) { j.at = d.at; jobs.set(++n, j); } postMessage({ type: 'job', id: j ? n : 0, kind: j ? j.kind : 'rest', ask: d.ask }); } }
    if (d.type === 'lost') { s.drop(jobs.get(d.id)); jobs.delete(d.id); }
    if (d.type === 'measured') { const j = jobs.get(d.id); if (!j) return; jobs.delete(d.id); s.measured(j, d.grid, d.W, d.H); if (j.key.fr) j.key.fr.jid = d.id; postMessage(state()); }
    // the scan is kept after it is worked out, so that answers and more views can be added to it
    if (d.type === 'finish') done();
    if (d.type === 'resume') s.resume();
    if (d.type === 'did') s.asked.push(d.req.id);
    if (d.type === 'skip') { s.asked.push(d.req.id); postMessage({ ...last, ask: s.ask(false) }); }
    if (d.type === 'reply') { if (!s.reply(d.req, d.value)) postMessage({ ...last, ask: d.req, doubt: true }); else if (d.req.kind === 'tape' || d.value === false) done(); else postMessage({ ...last, ask: s.ask(false) }); }
  } catch (e) { postMessage({ type: 'oops', text: String(e?.stack || e), finish: ['finish', 'skip', 'reply'].includes(d.type) }); }
};
