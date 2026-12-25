// Ties one scan together: motion sensors, movement tracking, room measuring and furniture. The app and the tests both
// drive this same class. see() gets every small grey frame; take() says whether the model should label this moment.
import { Path } from './path.js';
import { RoomFit, fill } from './geo.js';
import { Things } from './objects.js';
import { outline, outsideRects } from './outline.js';
import { rect } from './engine.js';
import { next, believable } from './coach.js';
import { Place } from './place.js';
// Nobody walks faster than this while filming a room (phone heights per second), and the app looks about ten times a second.
const PACE = 1.1, TICK = .1;
const turn = (a, b) => Math.acos(Math.max(-1, Math.min(1, a.fwd.reduce((s, v, i) => s + v * b.fwd[i], 0)))) * 57.3;
export class Scan {
  constructor({ height, lens } = {}) { this.path = new Path(lens); this.fit = new RoomFit(height); this.things = new Things(); this.rec = null; this.pend = []; this.walking = true; this.dark = 0; this.at = 0; this.limit = 160; this.round = 0; this.loops = []; this.tried = new Set(); this.fit.loops = this.loops; this.asked = []; this.result = null; this.place = new Place(); }
  see(gray, w, h, pose) { this.gray = [gray, w, h]; this.pose = pose; this.at++; const k = this.path.key; if (!k) return; this.rec = this.path.step(gray, w, h, pose); if (this.rec) this.rec.at = this.at;
    if (turn(pose, k.pose) > 7 || this.path.alive < .6) { const rec = this.rec, n = this.path.begin(gray, w, h, pose); n.before = rec; n.relay = true; n.at = this.at; this.rec = { key: n, pose, pts: [], at: this.at }; } } // fresh points between measurements
  // Worth labelling now? When the view has turned or the phone has moved since the last labelled view. Holding still
  // costs nothing: the model rests.
  get due() {
    const k = this.main; if (!k || this.renew) return true; if (this.pend.length || this.fit.frames.length >= this.limit) return false;
    if (turn(this.pose, k.pose) > 8) return true; const m = Scan.since(this.rec); if (m && !m.gap && Math.hypot(m.t[0], m.t[1]) > .22) return true;
    return this.at - k.at > 25 && turn(this.pose, k.pose) > 3; // a slow drift still adds a view now and then
  }
  take() {
    if (!this.due) return null; this.place.light(this.gray[0]); const rec = this.rec, key = this.path.begin(...this.gray, this.pose); key.before = rec; key.walking = this.walking; key.at = this.at; key.img = Uint8Array.from(this.gray[0]); key.round = this.round;
    this.rec = { key, pose: this.pose, pts: [], at: this.at }; this.main = key; this.renew = false; this.pend.push(key); return { kind: 'measure', key, pose: this.pose };
  }
  drop(job) { if (job?.kind === 'measure') { this.pend = this.pend.filter(k => k !== job.key); this.renew = true; job.key.lost = true; } }
  measured(job, grid, W, H) {
    const { key } = job; this.pend = this.pend.filter(k => k !== key); const mv = Scan.since(key.before, this.path.lens);
    const fr = this.fit.add(this.place.see(grid), key.pose, W, H, mv, key.walking), up = Path.borrow(key), have = fr.meas; key.fr = fr; fr.key = key; this.dark = fr.ok ? 0 : this.dark + 1;
    if (up && have < fr.raw.length * .5) { // little measured in view: carry distances over from the view before, then fill the gaps
      const { gw, gh } = fr, inv = fr.raw.slice(); for (let i = 0; i < inv.length; i++) if (!inv[i]) inv[i] = up((i % gw + .5) / gw, (Math.floor(i / gw) + .5) / gh) || 0; fr.inv = fill(inv, gw, gh); key.rough = true;
    }
    key.depth = this.fit.depthOf(fr) || up; this.place.adapt(this.fit); this.settle(fr);
    // Nothing is measured or shown while scanning: the room, its size, its shape and the furniture are all worked out
    // once, after the camera stops. Only a rough, hidden guess of where the walls are is kept up now and then, because
    // following the phone's movement goes much better when it knows roughly how far away the walls are.
    if (this.fit.frames.length % 3 === 0 && this.fit.frames.filter(f => f.ok).length >= 4) this.fit.solve();
    return fr.ok;
  }
  // Movement since the last measured view, added up over any views in between. null when the trail is broken.
  static since(rec, learn) {
    if (!rec) return null; const k = rec.key; if (!k.fr) { if (!k.before) return null; if (k.sum === undefined) { const s = Scan.since(k.before, learn); if (!s && !Scan.root(k.before)) return null; k.sum = s; } if (k.sum === null) return null; k.depth ||= Path.borrow(k); }
    if (rec.mv === undefined) rec.mv = !rec.pts.length ? { t: [0, 0, 0], s: rec.pose === k.pose ? 0 : .14 } : Path.moved(rec, learn) || { t: [0, 0, 0], s: .14, gap: 1 }; // a short gap: position unknown to about a foot
    // a move faster than anyone walks is a wrong match
    const m = rec.mv; if (!m.gap && rec.at > k.at && Math.hypot(m.t[0], m.t[1]) > .15 + PACE * TICK * (rec.at - k.at)) { m.t = [0, 0, 0]; m.s = .14; m.gap = 1; }
    if (k.fr) return m; return { t: [m.t[0] + k.sum.t[0], m.t[1] + k.sum.t[1], 0], gap: m.gap || k.sum.gap, s: m.gap || k.sum.gap ? Math.min(.3, m.s + k.sum.s) : Math.hypot(m.s, k.sum.s) };
  }
  // Where the movement could not be followed while walking, the person most likely kept going as before.
  settle(fr) {
    const F = this.fit.frames, i = F.length - 1, key = fr.key; if (i < 1) return;
    const before = Scan.since(key.before);
    if (key.round !== F[i - 1].key?.round) { // the camera was paused: find an earlier view like this one, else trust the walls
      fr.move.s = 1.2; const hit = this.look(i); if (hit) { const a = F[hit.i].pos; fr.pos = [a[0] + hit.x, a[1] + hit.y]; fr.move.x = fr.pos[0] - F[i - 1].pos[0]; fr.move.y = fr.pos[1] - F[i - 1].pos[1]; this.loops.push(hit); } return;
    }
    if (before && !before.gap) { fr.seen = true; return; } const a = F[i - 1], b = F[i - 2];
    if (key.walking && a?.seen && b?.seen) { const x = (a.move.x + b.move.x) / 2, y = (a.move.y + b.move.y) / 2; if (Math.hypot(x, y) > .08) { fr.move.x = x; fr.move.y = y; fr.pos = [a.pos[0] + x, a.pos[1] + y]; } }
  }
  // Is view i the same scene as an earlier view? Returns how far the phone had moved between them.
  look(i) {
    const F = this.fit.frames, fr = F[i], cand = [];
    for (let j = 0; j < i - 7; j++) { const o = F[j]; if (!o.ok || !o.key?.img) continue; const t = turn(o.pose, fr.pose), far = Math.hypot(o.pos[0] - fr.pos[0], o.pos[1] - fr.pos[1]); if (t < 16 && far < 1.4) cand.push([t / 16 + far, j]); }
    for (const [, j] of cand.sort((a, b) => a[0] - b[0]).slice(0, 3)) { const o = F[j], m = Path.match({ img: o.key.img, w: o.key.w, h: o.key.h, pose: o.key.pose, depth: o.key.depth }, fr.key); if (m) return { i: j, j: i, x: m.t[0], y: m.t[1], s: Math.max(.05, m.s) }; }
    return null;
  }
  // Views seen again later tie the two ends of the walk together.
  close() {
    const F = this.fit.frames; let found = 0;
    for (let i = 8; i < F.length && found < 40; i++) { if (i % 2 || this.tried.has(F[i]) || !F[i].ok || !F[i].key?.img) continue; this.tried.add(F[i]); const hit = this.look(i); if (hit) { this.loops.push(hit); found++; } }
    this.fit.loops = this.loops;
  }
  static root(rec) { let k = rec?.key; while (k && !k.fr && k.relay) k = k.before?.key; return k?.fr || null; }
  static at(rec) { const f = Scan.root(rec); if (!f) return null; const m = Scan.since(rec); return m ? [f.pos[0] + m.t[0], f.pos[1] + m.t[1]] : [...f.pos]; }
  // Furniture of standard height helps to set the scale.
  sizes() { this.fit.sizes = this.things.heights(); }
  // A tall piece standing in a corner can look like a missing corner. A cut-out mostly filled by furniture is dropped.
  unblock(f) { if (f.poly) return; const it = this.things.items.map(i => rect(i)), keep = f.cuts.map(c => it.reduce((s, r) => s + Math.max(0, Math.min(r.x1, c.x1) - Math.max(r.x0, c.x0)) * Math.max(0, Math.min(r.y1, c.y1) - Math.max(r.y0, c.y0)), 0) < .3 * (c.x1 - c.x0) * (c.y1 - c.y0)); f.cw = f.cw.filter((_, i) => keep[i]); f.cuts = f.cuts.filter((_, i) => keep[i]); }
  // How much of the full turn has been measured, 0 to 1.
  get around() { const b = new Uint8Array(24); for (const f of this.fit.frames) { const k = Math.floor((f.head * 57.2958 + 360) % 360 / 15); for (let i = -1; i < 2; i++) b[(k + i + 24) % 24] = 1; } return b.reduce((a, v) => a + v, 0) / 24; }
  get here() { return Scan.at(this.rec) || this.fit.frames[this.fit.frames.length - 1]?.pos || [0, 0]; }
  // Is the picture upside down compared with the motion sensors? (Some iPhone home screen apps get the camera turned.)
  get upright() { const F = this.fit.frames; return F.length < 3 ? 1 : F.reduce((s, f) => s + f.upright, 0) / F.length; }
  // After a first fit: the walls now say how far away every spot of every view was, so the movement between views is
  // worked out again with those distances, then the room fitted again.
  retrack() {
    const F = this.fit.frames, seen = new Set();
    for (const fr of F) { fr.f = 0; this.fit.prep(fr); if (fr.key) { const d = this.fit.depthOf(fr); if (d) { fr.key.depth = d; fr.key.rough = fr.meas < fr.raw.length * .5; } } }
    for (const fr of F) { let r = fr.key?.before; while (r && !seen.has(r)) { seen.add(r); r.mv = undefined; const k = r.key; if (k.fr) break; k.sum = undefined; if (k.relay) k.depth = undefined; r = k.before; } }
    for (const fr of F.slice(1)) { const m = fr.key && Scan.since(fr.key.before); if (m && !m.gap) fr.move = { x: m.t[0], y: m.t[1], s: m.s }; }
  }
  finish() {
    if (this.fit.frames.filter(f => f.ok).length < 4) return null; this.sizes(); let f = this.fit.solve(true); if (!f) return null;
    const F = this.fit.frames;
    for (let pass = 0; pass < 2; pass++) { // keep each new try only if the walls agree better
      const keep = F.map(r => [r.pos, r.move, r.s]), a = this.fit.misfit(f); this.retrack(); const f2 = this.fit.solve(true);
      if (f2 && this.fit.misfit(f2) < a * .97) f = f2; else { F.forEach((r, i) => [r.pos, r.move, r.s] = keep[i]); this.fit.fit = f; break; }
    } this.close();
    if (this.loops.length) { const keep = F.map(r => [r.pos, r.move, r.s]), a = this.fit.misfit(f), f2 = this.fit.solve(true); if (f2 && this.fit.misfit(f2) < a * 1.04) f = f2; else { F.forEach((r, i) => [r.pos, r.move, r.s] = keep[i]); this.fit.loops = []; this.fit.fit = f; } this.fit.loops = this.loops; }
    this.things.outdoor = this.place.info.outdoor; this.things.build(this.fit, true); this.unblock(f); this.sizes();
    const s = this.fit.scale(f); if (Math.abs(s.h - f.camH) > .2) { f = this.fit.solve(false) || f; this.unblock(f); } this.things.build(this.fit, true);
    // the room's true outline, whatever its shape
    const o = outline(this.fit, this.things);
    if (o && !o.rect) { const k = f.camH; f.d[3] -= o.dx / k; f.d[0] -= o.dy / k; f.W = o.W; f.L = o.L; f.d[1] = o.W / k - f.d[3]; f.d[2] = o.L / k - f.d[0]; f.cw = []; f.poly = o.poly; f.cuts = outsideRects(o.poly, o.W, o.L); this.things.build(this.fit, true); }
    this.fit.applyPoly(f); this.result = f; return f;
  }
  // What the coach gets to look at. After a fit: the whole picture. While filming: the rough hidden fit.
  coachState(live = !this.result) {
    const f = this.fit.fit, F = this.fit.frames, recent = F.slice(-6), st = { live, asked: this.asked, heading: this.pose ? Math.atan2(this.pose.fwd[0], this.pose.fwd[1]) : 0 };
    st.dark = F.length < 6 ? 0 : (live ? recent : F).filter(r => r.noisy).length / (live ? recent : F).length; st.floor = F.length < 6 ? 1 : (live ? recent : F).filter(r => r.ok).length / (live ? recent : F).length;
    if (!f || (live && (this.around < .9 || F.length < 20))) return st;
    const u = this.fit.uncertainty(f); st.unc = { W: u.W, L: u.L }; st.sides = u.sides; st.size = { W: f.W, L: f.L }; st.taped = f.taped || {};
    st.wallAz = [0, 1, 2, 3].map(k => f.th + k * Math.PI / 2); st.ext = [0, 1, 2, 3].map(k => f.d[k] + f.d[(k + 2) % 4]); if (!live) st.open = this.fit.openSpaces(f);
    return st;
  }
  // The next thing to ask, or null when there is nothing worth asking.
  ask(live) { return next(this.coachState(live)); }
  // The person's reply. yes / no for an opening, inches for a tape. Returns false if a tape number cannot be right.
  reply(req, value) {
    if (req.kind === 'tape') {
      const f = this.result || this.fit.fit; if (value === null) { this.asked.push(req.id); return true; }
      // far from what the camera saw: ask once more, and believe the person if they say the same again
      if (!believable(value, req.axis === 'W' ? f.W : f.L) && !(Math.abs(value / this.doubt - 1) < .02)) { this.doubt = value; return false; }
      this.fit.tapes.push({ az: req.az, inches: value });
    }
    if (req.kind === 'yesno') { if (value === false) this.fit.closed.push({ az: req.az, at: req.at }); else this.fit.kept.push(req.az); }
    this.asked.push(req.id); return true;
  }
  // The camera comes back on and the same scan carries on.
  resume() { this.round++; this.limit = this.fit.frames.length + 70; this.path.key = null; this.rec = null; this.main = null; this.pend = []; this.renew = false; this.dark = 0; }
}
