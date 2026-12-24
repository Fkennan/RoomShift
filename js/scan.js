// Ties one scan together: motion sensors, movement tracking, room measuring and furniture. The app and the tests both
// drive this same class. see() gets every small grey frame; take() says whether the model should label this moment.
import { Path } from './path.js';
import { RoomFit, fill } from './geo.js';
import { Things } from './objects.js';
import { outline, outsideRects } from './outline.js';
import { rect } from './engine.js';
import { Place } from './place.js';
const turn = (a, b) => Math.acos(Math.max(-1, Math.min(1, a.fwd.reduce((s, v, i) => s + v * b.fwd[i], 0)))) * 57.3;
export class Scan {
  constructor({ height, lens } = {}) { this.path = new Path(lens); this.fit = new RoomFit(height); this.things = new Things(); this.rec = null; this.pend = []; this.walking = true; this.dark = 0; this.at = 0; this.place = new Place(); }
  see(gray, w, h, pose) { this.gray = [gray, w, h]; this.pose = pose; this.at++; const k = this.path.key; if (!k) return; this.rec = this.path.step(gray, w, h, pose);
    if (turn(pose, k.pose) > 7 || this.path.alive < .6) { const rec = this.rec, n = this.path.begin(gray, w, h, pose); n.before = rec; n.relay = true; this.rec = { key: n, pose, pts: [] }; } } // fresh points between measurements
  // Worth labelling now? When the view has turned or the phone has moved since the last labelled view. Holding still
  // costs nothing: the model rests.
  get due() {
    const k = this.main; if (!k || this.renew) return true; if (this.pend.length || this.fit.frames.length >= 160) return false;
    if (turn(this.pose, k.pose) > 8) return true; const m = Scan.since(this.rec); if (m && !m.gap && Math.hypot(m.t[0], m.t[1]) > .22) return true;
    return this.at - k.at > 25 && turn(this.pose, k.pose) > 3; // a slow drift still adds a view now and then
  }
  take() {
    if (!this.due) return null; this.place.light(this.gray[0]); const rec = this.rec, key = this.path.begin(...this.gray, this.pose); key.before = rec; key.walking = this.walking; key.at = this.at;
    this.rec = { key, pose: this.pose, pts: [] }; this.main = key; this.renew = false; this.pend.push(key); return { kind: 'measure', key, pose: this.pose };
  }
  drop(job) { if (job?.kind === 'measure') { this.pend = this.pend.filter(k => k !== job.key); this.renew = true; job.key.lost = true; } }
  measured(job, grid, W, H) {
    const { key } = job; this.pend = this.pend.filter(k => k !== key); const mv = Scan.since(key.before, this.path.lens);
    const fr = this.fit.add(this.place.see(grid), key.pose, W, H, mv, key.walking), up = Path.borrow(key), have = fr.meas; key.fr = fr; fr.key = key; this.dark = fr.ok ? 0 : this.dark + 1;
    if (up && have < fr.raw.length * .5) { // little measured in view: carry distances over from the view before, then fill the gaps
      const { gw, gh } = fr, inv = fr.raw.slice(); for (let i = 0; i < inv.length; i++) if (!inv[i]) inv[i] = up((i % gw + .5) / gw, (Math.floor(i / gw) + .5) / gh) || 0; fr.inv = fill(inv, gw, gh); key.rough = true;
    }
    key.depth = this.fit.depthOf(fr) || up; this.place.adapt(this.fit);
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
    const m = rec.mv; if (k.fr) return m; return { t: [m.t[0] + k.sum.t[0], m.t[1] + k.sum.t[1], 0], gap: m.gap || k.sum.gap, s: m.gap || k.sum.gap ? Math.min(.3, m.s + k.sum.s) : Math.hypot(m.s, k.sum.s) };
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
    } this.things.outdoor = this.place.info.outdoor; this.things.build(this.fit, true); this.unblock(f); this.sizes();
    const s = this.fit.scale(f); if (Math.abs(s.h - f.camH) > .2) { f = this.fit.solve(false) || f; this.unblock(f); } this.things.build(this.fit, true);
    // the room's true outline, whatever its shape
    const o = outline(this.fit, this.things);
    if (o && !o.rect) { const k = f.camH; f.d[3] -= o.dx / k; f.d[0] -= o.dy / k; f.W = o.W; f.L = o.L; f.d[1] = o.W / k - f.d[3]; f.d[2] = o.L / k - f.d[0]; f.cw = []; f.poly = o.poly; f.cuts = outsideRects(o.poly, o.W, o.L); this.things.build(this.fit, true); }
    return f;
  }
}
