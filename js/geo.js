// Measures the room from the live video: no typed sizes, no aiming, and it is fine to walk. Pure geometry.
// Each measuring frame gives, for a coarse grid of spots in the picture, a label (wall, floor, door...) and a relative
// depth. The phone's tilt says exactly how far away every spot of visible floor is, in multiples of the phone's height,
// so the floor calibrates the depth of everything else in that frame. Then one sum finds the rectangle and the path the
// phone took that best explain every frame together.
import { look } from './live.js';
import { cam } from './path.js';
import { C, CODE, OBJ, UNKNOWN } from './classes.js';
import { CATALOG } from './catalog.js';
export const L = { wall: 1, floor: 2, ceiling: 3, window: 4, door: 5, other: 0 };
export const ARM = .27; // without other clues, assume the phone circles the person at about a quarter of its height
// Labels that sit on top of other things rather than standing on the floor themselves.
const ON = new Set([89, 47, 36, 17, 125, 135, 66, 67, 98, 112, 57, 39, 131, 92, 81, 41, 115, 108, 45, 70, 71, 118, 124, 143, 74, 141, 130, 137, 142, 147]);
const stacks = (a, b) => a === b || ON.has(b) || (OBJ[a] && OBJ[b] && OBJ[a].group === OBJ[b].group);
const RAD = Math.PI / 180, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), q = (a, f) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * f))]; };
const wq = (a, f) => { a = a.sort((x, y) => x[0] - y[0]); let t = 0; for (const p of a) t += p[1]; let c = 0; for (const p of a) if ((c += p[1]) >= t * f) return p[0]; return a.length ? a[a.length - 1][0] : 0; };

// How much each kind of evidence counts toward the stated uncertainty. Set from simulated scans (tests/guided.mjs),
// so it is only as good as the simulator until checked against real rooms.
export const FIT = { step: .008, loop: .03 }; // the least a step, or a match between two far-apart views, is ever wrong by
export const CAL = { floor: .006, wall: 1, drift: .1, misfit: .05, nofloor: .1, scale: .75 };
export class RoomFit {
  // known: what earlier scans taught about how high this person holds the phone, { h, sd } in inches
  constructor(known) { this.frames = []; this.fit = null; this.known = known || { h: 54, sd: .09 }; this.hups = []; this.loops = []; this.closed = []; this.kept = []; this.tapes = []; }
  // Is this spot past a line the person said the room ends at? (path coordinates, in phone heights)
  past2(x, y) { for (const l of this.closed) if (x * Math.sin(l.az) + y * Math.cos(l.az) > l.at + .25) return true; return false; }
  // g: { gw, gh, cls, fm, cm } from the segmentation model. move: how the phone moved since the previous frame, { t, s }, or null when that is unknown.
  add(g, pose, W, H, move, walking) {
    const head = Math.atan2(pose.fwd[0], pose.fwd[1]), p = this.frames[this.frames.length - 1], fr = { g, pose, W, H, head, pos: [0, 0], s: 1 };
    // lost track: assume the phone swung round the person
    if (p) { const a = [ARM * (Math.sin(head) - Math.sin(p.head)), ARM * (Math.cos(head) - Math.cos(p.head))]; fr.move = move ? { x: move.t[0], y: move.t[1], s: move.s, C: move.C } : { x: a[0], y: a[1], s: walking ? .3 : .1 }; fr.pos = [p.pos[0] + fr.move.x, p.pos[1] + fr.move.y]; }
    this.prep(fr); this.frames.push(fr); return fr;
  }
  // A frame is a grid of labels from the segmentation model. Walking up each column of the grid from the bottom: where
  // the floor ends, the tilt gives the exact distance of that spot (the floor is one phone height below the phone).
  //   floor ends at a wall   -> a point on that wall
  //   floor ends at a thing  -> the front of that thing; the top of its run of cells gives its height or its far edge
  //   wall meets ceiling     -> with the ceiling's height (learned where both edges show), a wall point even behind furniture
  //   floor cells            -> floor known to be clear, for finding furniture edges and rooms that are not rectangles
  prep(fr, strict) {
    if (fr.f && Math.abs(fr.f - cam.f) < (strict ? .0005 : .006)) { this.tops(fr); return; } fr.f = cam.f;
    const { g: { gw, gh, fm, cm }, pose, W, H } = fr, n = gw * gh; let { cls } = fr.g; const sx = W / gw, sy = H / gh, code = new Uint8Array(n), az = new Float32Array(n), el = new Float32Array(n), kk = new Float32Array(n);
    const dir = (x, y) => look(pose, 0, x * sx, y * sy, W, H), ground = e => e < -3 * RAD ? 1 / Math.tan(-e) : 0;
    // lone specks: a spot unlike all four neighbours takes the most common neighbouring label
    const raw = cls; cls = new Uint8Array(raw);
    for (let y = 0, i = 0; y < gh; y++) for (let x = 0; x < gw; x++, i++) {
      const nb = [x > 0 ? raw[i - 1] : -1, x < gw - 1 ? raw[i + 1] : -1, y > 0 ? raw[i - gw] : -1, y < gh - 1 ? raw[i + gw] : -1]; if (nb.includes(raw[i])) continue;
      let b = -1, bn = 0; for (const v of nb) if (v >= 0) { const m = nb.filter(u => u === v).length; if (m > bn) { bn = m; b = v; } } if (b >= 0) cls[i] = b;
    }
    for (let y = 0, i = 0; y < gh; y++) for (let x = 0; x < gw; x++, i++) {
      const l = dir(x + .5, y + .5), d = [Math.sin(l.az) * Math.cos(l.el), Math.cos(l.az) * Math.cos(l.el), Math.sin(l.el)];
      code[i] = CODE[cls[i]]; az[i] = l.az; el[i] = l.el; kk[i] = d[0] * pose.fwd[0] + d[1] * pose.fwd[1] + d[2] * pose.fwd[2];
    }
    const UP = this.up, inv = new Float32Array(n), colR = new Float32Array(gw), base = []; let nf = 0, good = 0, bad = 0;
    fr.marks = []; fr.top = []; fr.wall = []; fr.free = []; fr.obs = []; fr.ceil = []; fr.hup = []; fr.beyond = []; fr.near = [];
    // where floor gives way to something else between rows y (below) and y - 1, using how strongly each side is floor
    const edge = (x, y, m) => { const a = m[y * gw + x], b = m[(y - 1) * gw + x], t = a > 0 && b < 0 ? a / (a - b) : .5; return dir(x + .5, y + .5 - t); };
    for (let x = 0; x < gw; x++) {
      const runs = []; // bottom up: { c, y0 (lowest row), y1 (highest row), k (most common kind for things) }
      for (let y = gh - 1; y >= 0; y--) { const i = y * gw + x, c = code[i], r = runs[runs.length - 1]; if (r && r.c === c && (c || r.k === cls[i])) r.y1 = y; else runs.push({ c, y0: y, y1: y, k: cls[i] }); }
      let contact = 0, bz = 0, be = 0, lastFront = 0; // ground distance where the floor ended just below, and the direction of that spot
      for (let j = 0; j < runs.length; j++) {
        const r = runs[j], above = runs[j + 1];
        if (r.c === C.floor) {
          for (let y = r.y0; y >= r.y1; y--) { const i = y * gw + x; if (el[i] < -3 * RAD) { inv[i] = Math.sin(-el[i]) / kk[i]; nf++; good++; } else if (el[i] > 3 * RAD) bad++; }
          const g0 = r.y0 === gh - 1 ? ground(dir(x + .5, gh).el) : ground(el[r.y0 * gw + x]); contact = 0;
          const solid = r.y0 - r.y1 >= 1 || r.y0 === gh - 1; // one stray spot of floor is not enough to measure from
          if (above && solid) { const b = edge(x, r.y1, fm); contact = ground(b.el); bz = b.az; be = b.el; if (contact > 14) contact = 0; }
          const g1 = contact || ground(el[r.y1 * gw + x]); if (solid && g0 && g1 > g0) { fr.free.push([az[r.y1 * gw + x], g0, Math.min(g1, 14), az[r.y0 * gw + x]]); if (g1 < 12) fr.beyond.push([az[r.y1 * gw + x], g1, .05]); }
          continue;
        }
        if (r.c === C.wall || r.c === C.door || r.c === C.window) {
          // a wall (or door) that runs to the bottom of the picture with no floor below it: its foot is out of view, so it is no farther than the floor would be at that row
          if (j === 0 && r.c === C.wall && r.y0 === gh - 1 && r.y0 - r.y1 >= 2) { const gn = ground(el[r.y0 * gw + x]); if (gn > 0 && gn < 4) fr.near.push([az[r.y0 * gw + x], gn * 1.05]); }
          if (contact && contact > .3 && contact < 12 && runs[j - 1]?.c === C.floor) { base.push({ r: contact, az: bz, x }); colR[x] = contact; }
          for (let y = r.y0; y >= r.y1; y--) { const i = y * gw + x; if ((x + y) % 2 === 0) fr.wall.push({ az: az[i], el: el[i] }); if (r.c !== C.wall) fr.marks.push({ az: az[i], el: el[i], l: r.c }); }
          if (above?.c === C.ceiling) { const b = edge(x, r.y1, cm); if (b.el > 4 * RAD) { fr.ceil.push({ az: b.az, el: b.el, x }); fr.top.push({ az: b.az, el: b.el, l: L.ceiling }); if (colR[x] && runs[j - 1]?.c === C.floor) fr.hup.push(colR[x] * Math.tan(b.el)); } }
          // the top of a door: only well inside it (its sides are ragged), with a real stretch of wall above
          if (r.c === C.door && above?.c === C.wall && r.y0 - r.y1 >= 2 && above.y0 - above.y1 >= 2 && x > 0 && x < gw - 1 && code[r.y1 * gw + x - 1] === C.door && code[r.y1 * gw + x + 1] === C.door && code[(r.y1 - 1) * gw + x - 1] === C.wall && code[(r.y1 - 1) * gw + x + 1] === C.wall) { const i = r.y1 * gw + x; fr.top.push({ az: az[i], el: (el[i] + el[(r.y1 - 1) * gw + x]) / 2, l: L.door }); }
          contact = 0; continue;
        }
        if (r.c === C.ceiling) { for (let y = r.y0; y >= r.y1; y--) { const i = y * gw + x; if (el[i] > 4 * RAD) { inv[i] = Math.sin(el[i]) / kk[i] / UP; good++; } else if (el[i] < -4 * RAD) bad++; } contact = 0; continue; }
        if (r.c === C.skip) { contact = 0; continue; }
        // a thing: its run of cells, plus any other things stacked on it (a TV on a cabinet)
        // things stacked on it (a TV on a cabinet, a lamp on a table) belong to it; another piece rising above it (a couch
        // behind a coffee table) is a separate piece further back
        let top = j; while (runs[top + 1] && runs[top + 1].c === C.other && stacks(runs[top].k, runs[top + 1].k)) top++;
        const T = runs[top], nxt = runs[top + 1], clipped = T.y1 === 0, ti = T.y1 * gw + x, eT = clipped ? null : el[ti] + (T.y1 > 0 ? (el[(T.y1 - 1) * gw + x] - el[ti]) / 2 : 0);
        // a TV on a cabinet is a TV stand, a sink in a counter a sink
        const cnt = new Map(); for (let q = j; q <= top; q++) cnt.set(runs[q].k, (cnt.get(runs[q].k) || 0) + (q === j ? 2 : 1) * (runs[q].y0 - runs[q].y1 + 1));
        const kind = [89, 47, 71, 118, 129, 50, 65, 107].find(v => cnt.get(v) >= 2) ?? [...cnt].sort((a, b) => b[1] - a[1])[0][0], on = runs[j - 1]?.c === C.floor && contact > .2 && contact < 10;
        const far = nxt?.c === C.floor ? ground(edge(x, nxt.y0 + 1, fm).el) : 0; // floor seen again just past its top: the thing ends before there
        if (on) { const I = OBJ[kind] || UNKNOWN, Cc = CATALOG[I.type] || CATALOG.other; fr.beyond.push([bz, contact, Math.min(Cc.w, Cc.d) * .8 / this.known.h]); }
        // its foot hidden behind the piece in front, or below the bottom of the picture
        const hid = !on && runs[j - 1]?.c === C.other, cut = !on && !hid && r.y0 === gh - 1;
        if (on || far || hid || cut) fr.obs.push({ k: kind, low: r.k, hid, cut, gB: cut ? ground(dir(x + .5, gh).el) : 0, front: hid ? lastFront : 0, az: on ? bz : az[ti], g: on ? contact : 0, eB: on ? be : r.y0 === gh - 1 ? dir(x + .5, gh).el : el[r.y0 * gw + x], eT, far, x, rows: r.y0 - T.y1 + 1 });
        if (on) for (let q = j; q <= top; q++) for (let y = runs[q].y0; y >= runs[q].y1; y--) { const i = y * gw + x; inv[i] = Math.cos(el[i]) / kk[i] / contact; }
        lastFront = on ? contact : hid ? lastFront : 0; j = top; contact = 0;
      }
    }
    // wall distance in columns where the wall's foot is hidden: from the nearest column where it shows
    for (let x = 0; x < gw; x++) if (!colR[x]) for (let s = 1; s < 6 && !colR[x]; s++) { const a = colR[x - s] || 0, b = colR[x + s] || 0; if (a || b) colR[x] = a && b ? (a + b) / 2 : a || b; }
    // walls with no foot or top in view: once the room is fitted, its walls say how far away they are
    const f = this.fit, wallish = c => c === C.wall || c === C.door || c === C.window;
    let fitted = 0; const byCol = new Float32Array(gw).fill(-1); // one distance per column: the wall's distance depends only on the direction
    for (let i = 0; i < n; i++) { if (inv[i] || !wallish(code[i])) continue; const x = i % gw; let r = colR[x], gs = false; if (!r && f) { gs = true; if (byCol[x] < 0) { const v = this.reach(f, fr.pos, az[i]); byCol[x] = v < .3 || v > 12 ? 0 : v; } r = byCol[x]; } if (r) { inv[i] = Math.cos(el[i]) / kk[i] / r; if (gs) fitted++; } }
    // a picture the model could not make sense of (dark, blurred, covered) comes out as confetti: count label
    // changes down the columns; such a view still helps track movement, but nothing is measured from it
    let changes = 0; for (let x = 0; x < gw; x += 2) for (let y = 1; y < gh; y++) if (cls[y * gw + x] !== cls[(y - 1) * gw + x]) changes++;
    fr.changes = changes / Math.ceil(gw / 2); fr.noisy = fr.changes > 9;
    if (fr.noisy) { base.length = 0; fr.near = []; fr.ceil = []; fr.obs = []; fr.beyond = []; fr.free = []; fr.top = []; fr.marks = []; nf = 0; }
    fr.raw = inv.slice(); fr.meas = fr.raw.reduce((c, v) => c + (v > 0), 0) - fitted; fill(inv, gw, gh);
    fr.ok = nf >= n * .025; fr.sure = true; fr.m = 1; fr.inv = inv; fr.gw = gw; fr.gh = gh; fr.base = base; fr.upright = (good - bad) / Math.max(1, good + bad);
    this.hupsAt = -1; this.tops(fr);
  }
  // Ceiling height above the phone, in phone heights: learned where a wall shows both its foot and its top.
  get hups() { const n = this.frames.length; if (this.hupsAt !== n) { this.hupsAt = n; this._h = this.frames.flatMap(f => f.hup || []); } return this._h; } // ceiling heights seen above walls whose foot also showed, one list for all views
  set hups(v) { this._h = v; }
  get up() { const h = this.hups.filter(v => v > .2 && v < 2.5); if (h.length >= 12) return q(h, .5); if (this.upFit) return this.upFit; return (96 - this.known.h) / this.known.h; }
  get upSure() { return this.hups.length >= 12 || !!this.upFit; }
  // Once the room is fitted, every view of the ceiling's edge says how high the ceiling is.
  learnUp(f) { const v = []; for (const fr of this.frames) for (const c of fr.ceil) { const r = this.reach(f, fr.pos, c.az); if (!this.inCut && r > .3) v.push(r * Math.tan(c.el)); } if (v.length >= 30) { const m = q(v, .5); if (m > .2 && m < 2.5) this.upFit = m; } }
  // Wall points of a frame: feet of walls, exact; tops of walls under the ceiling, as good as the ceiling height is known.
  tops(fr) {
    const up = this.up, sure = this.upSure, has = new Set(fr.base.map(p => p.x)); fr.pts = fr.base.map(p => ({ r: p.r, az: p.az, base: true, w: 5 }));
    for (const c of fr.ceil) { if (has.has(c.x)) continue; const r = up / Math.tan(c.el); if (r > .3 && r < 12) fr.pts.push({ r, az: c.az, base: true, top: true, w: sure ? 2 : .6 }); }
    for (const p of fr.pts) { p.x = p.r * Math.sin(p.az); p.y = p.r * Math.cos(p.az); }
    const t = fr.pts.reduce((s, p) => s + p.w, 0) || 1; for (const p of fr.pts) p.w /= Math.max(t, 40);
  }
  // Inverse depth anywhere in a frame, for the movement tracker.
  depthOf(fr) { const { inv, gw, gh } = fr; if (!inv[0] && !inv.some(v => v)) return null; return (x, y) => inv[Math.min(gh - 1, Math.floor(y * gh)) * gw + Math.min(gw - 1, Math.floor(x * gw))]; }

  // A quick look: best rectangle if every frame's position were already right.
  box(full, t0) {
    const cap = full ? 2400 : 900, P = []; for (const f of this.frames) for (const p of f.pts) { const x = f.pos[0] + p.x * f.s, y = f.pos[1] + p.y * f.s; if (!this.past2(x, y)) P.push([x, y, p.w, p.base]); } if (P.length < 60) return null;
    const Q = P.length > cap ? P.filter((p, i) => p[3] || i % Math.ceil(P.length / cap) === 0) : P, o = [q(this.frames.map(f => f.pos[0]), .5), q(this.frames.map(f => f.pos[1]), .5)]; let best = null;
    const tryT = (th, f0 = .65) => {
      const s = Math.sin(th), c = Math.cos(th), C = Q.map(p => { const x = p[0] - o[0], y = p[1] - o[1]; return [x * s + y * c, x * c - y * s, p[2]]; }), d = [0, 0, 0, 0], n = [0, 0, 0, 0];
      for (let k = 0; k < 4; k++) { const v = []; for (const p of C) { const u = [p[0], p[1], -p[0], -p[1]][k]; if (u > .3 && Math.abs(p[k % 2 ? 0 : 1]) < u * .8) v.push([u, p[2]]); } d[k] = v.length > 8 ? wq(v, f0) : 0; }
      const g = Math.max(...d), seen = d.map(v => v > 0); for (let k = 0; k < 4; k++) if (!d[k]) d[k] = this.unseen(th, o, k, d, seen, g); let cost = 0, W = 0;
      for (let it = 0; it < 7; it++) {
        const S = [[], [], [], []]; cost = W = 0;
        for (const p of C) { const t = [p[0] > 0 ? d[0] / p[0] : 99, p[1] > 0 ? d[1] / p[1] : 99, p[0] < 0 ? -d[2] / p[0] : 99, p[1] < 0 ? -d[3] / p[1] : 99], k = t.indexOf(Math.min(...t)), v = [p[0], p[1], -p[0], -p[1]][k]; S[k].push([v, p[2]]); cost += p[2] * Math.min(.22, Math.abs(v - d[k]) / Math.max(1, d[k])); W += p[2]; }
        for (let k = 0; k < 4; k++) { n[k] = S[k].reduce((s, v) => s + v[1], 0); if (S[k].length > 8 && it < 6) { const near = S[k].filter(v => Math.abs(v[0] - d[k]) < .35 * d[k]); d[k] = wq(near.length > 5 ? near : S[k], .55); } }
      }
      if (!best || cost / W < best.v) best = { v: cost / W, th, o: [o[0] * s + o[1] * c, o[0] * c - o[1] * s], e: [...d], n: n.map(x => x / W) };
    };
    if (t0 === undefined) for (let t = 0; t < 90; t += full ? 4 : 6) { tryT(t * RAD); tryT(t * RAD, .4); if (full) tryT(t * RAD, .85); } const m = t0 ?? best.th; for (let t = -4; t <= 4; t += 1) tryT(m + t * RAD);
    const { o: [p, r], e } = best; best.d = [e[0] + p, e[1] + r, e[2] - p, e[3] - r]; return best; // measured from where the scan began
  }
  // A wall with no measured point. The phone was inside the room, so the wall is beyond every place it stood. Where the
  // wall filled the bottom of the picture with no floor under it, its foot was out of view, so it is no farther than the
  // floor would reach at that row. Between those two limits the middle is the best guess. Without a near limit the wall
  // is at least past the clear floor and the other walls' points, and in a room that looks large no nearer than before.
  unseen(th, o, k, d, seen, g) {
    const s = Math.sin(th), c = Math.cos(th), ax = k % 2, sg = k > 1 ? -1 : 1, lo = seen[ax ? 2 : 3] ? -d[ax ? 2 : 3] : -9, hi = seen[ax ? 0 : 1] ? d[ax ? 0 : 1] : 9;
    const rot = (x, y) => [x * s + y * c, x * c - y * s]; let L = -9; const U = [], us = [];
    for (const f of this.frames) {
      const [P, R] = rot(f.pos[0] - o[0], f.pos[1] - o[1]), u = sg * (ax ? R : P), lat = ax ? P : R; us.push(u);
      for (const [az, gn] of f.near || []) { const [dp, dr] = rot(Math.sin(az), Math.cos(az)), a = sg * (ax ? dr : dp), l = lat + gn * (ax ? dp : dr); if (a > .88 && l > lo - .1 && l < hi + .1) U.push(u + gn * a); }
    }
    // a few frames whose path position has drifted must not decide how far the phone went: take the 90th percentile
    us.sort((a, b) => a - b); L = (us.length ? us[Math.min(us.length - 1, Math.floor(us.length * .9))] : 0) + .07; const p = this.past(th, o, k);
    // path positions are rough at this stage: if the near limits fall well short of where the path says the phone stood, the path is wrong and the near limits (which come from the picture) win
    U.sort((a, b) => a - b);
    if (U.length >= 4) { const top = U[Math.floor(U.length * .1)], lo = Math.min(L, top - .2); return Math.max(p || 0, (lo + top) / 2, lo + .03); }
    return Math.max(Math.min(L + .15, .8), p || g);
  }
  // A wall never seen (its foot behind furniture, its top above the view) is at least past the clear floor and the
  // furniture seen in that direction.
  past(th, o, k) {
    const s = Math.sin(th), c = Math.cos(th), v = [], at = (f, az, g) => { if (this.past2(f.pos[0] + g * Math.sin(az), f.pos[1] + g * Math.cos(az))) return [0, 0]; const x = f.pos[0] + g * Math.sin(az) - o[0], y = f.pos[1] + g * Math.cos(az) - o[1], P = x * s + y * c, R = x * c - y * s; return [[P, R, -P, -R][k], k % 2 ? P : R]; };
    for (const f of this.frames) {
      for (const [az, g, add] of f.beyond) { const [u, lat] = at(f, az, g); if (u > .2) v.push(u + (Math.abs(lat) < u * .9 ? add : 0)); }
      for (const p of f.pts) { const [u] = at(f, p.az, p.r); if (u > .2) v.push(u); } // the other walls reach this far toward it
    }
    if (v.length < 6) return 0; v.sort((a, b) => b - a); return v[Math.min(v.length - 1, 4)]; // the fifth farthest: few views may face that way, and one stray point should not decide
  }
  // Room and path together, for one direction of the walls. Along each axis every unknown enters linearly.
  joint(f, th, rounds, firm = 1) {
    const F = this.frames, n = F.length, s = Math.sin(th), c = Math.cos(th), P = F.map(r => [r.pos[0] * s + r.pos[1] * c, r.pos[0] * c - r.pos[1] * s]), V = F.map(r => r.pts.map(p => [p.x * s + p.y * c, p.x * c - p.y * s, p.base])), sc = F.map(r => r.s); let d = [...f.d], cost = 0;
    // a measured step in the room's axes, with how sure it is in every direction (inverse covariance)
    const inv2 = (m, least, k = 1) => { const [xx, xy, yy] = m.C || [m.s ** 2, 0, m.s ** 2], q = least ** 2, a = (xx * s * s + 2 * xy * s * c + yy * c * c) * k + q, b = (xx * c * c - 2 * xy * s * c + yy * s * s) * k + q, d = ((xx - yy) * s * c + xy * (c * c - s * s)) * k, D = a * b - d * d; return [b / D, -d / D, a / D]; };
    const M = F.map(r => { const m = r.move; return m ? [m.x * s + m.y * c, m.x * c - m.y * s, ...inv2(m, FIT.step, firm ** 2)] : null; });
    for (let it = 0; it < rounds; it++) {
      const eq = [[], []]; cost = 0;
      for (let i = 0; i < n; i++) {
        const G = [[], [], [], [], [], [], [], []], [p, r] = P[i];
        for (const v of V[i]) { const k = v[2] ? 1 : sc[i], a = v[0] * k, b = v[1] * k; if (this.closed.length && this.past2((p + a) * s + (r + b) * c, (p + a) * c - (r + b) * s)) continue; const t = [a > 1e-6 ? (d[0] - p) / a : 99, b > 1e-6 ? (d[1] - r) / b : 99, a < -1e-6 ? -(d[2] + p) / a : 99, b < -1e-6 ? -(d[3] + r) / b : 99], w = t.indexOf(Math.min(...t)); if (t[w] > .55 && t[w] < 1.8) G[w + (v[2] ? 4 : 0)].push(v[w % 2]); }
        const off = [];
        for (let w = 0; w < 8; w++) {
          const base = w > 3, k = w % 4, g = G[w]; if (g.length < (base ? 2 : 6)) continue; const m = q(g, .5), v = m * (base ? 1 : sc[i]), plane = [d[0], d[1], -d[2], -d[3]][k], x = k % 2 ? r : p, e = x + v - plane, sp = q(g.map(u => Math.abs(u - m)), .5) / Math.sqrt(g.length);
          const sd = base ? .02 + .012 * v * v + sp : .02 + (F[i].sure ? .045 : F[i].ok ? .09 : .16) * Math.abs(v) + sp; eq[k % 2].push([i, k > 1, v, 1 / (sd * sd * (1 + (e / (2 * sd)) ** 2))]); cost += Math.log1p((e / (2 * sd)) ** 2) * (base ? 1.5 : 1);
          if (!base) off.push(Math.log(Math.max(.2, (plane - x) / m)));
        }
        if (off.length) sc[i] = Math.exp(Math.max(-.3, Math.min(.3, off.reduce((a, b) => a + b, 0) / off.length)) * (F[i].sure ? .3 : .6)); // a frame whose depth runs long or short overall
      }
      // unknowns: both coordinates of views 1..n-1, then the four walls. Everything is solved together.
      const N = 2 * n + 2, A = Array.from({ length: N }, () => new Float64Array(N)), b = new Float64Array(N), ix = (i, ax) => 2 * (i - 1) + ax, wall = (hi, ax) => N - 4 + 2 * hi + ax;
      const put = (T, y, w) => { for (const [i, k] of T) { b[i] += w * k * y; for (const [j, l] of T) A[i][j] += w * k * l; } };
      const link = (i, j, m, Wxx, Wxy, Wyy) => { // the step from view i to view j is m
        for (const [a, b2, w] of [[0, 0, Wxx], [0, 1, Wxy], [1, 0, Wxy], [1, 1, Wyy]]) for (const [u, su] of i ? [[j, 1], [i, -1]] : [[j, 1]]) { b[ix(u, a)] += su * w * m[b2]; for (const [v, sv] of i ? [[j, 1], [i, -1]] : [[j, 1]]) A[ix(u, a)][ix(v, b2)] += su * sv * w; } };
      for (let i = 1; i < n; i++) { const [mx, my, a, d2, c2] = M[i], ex = P[i][0] - P[i - 1][0] - mx, ey = P[i][1] - P[i - 1][1] - my, z = Math.sqrt(Math.max(0, a * ex * ex + 2 * d2 * ex * ey + c2 * ey * ey)), w = Math.min(1, 3 / Math.max(z, 1e-9)); link(i - 1, i, [mx, my], a * w, d2 * w, c2 * w); cost += z < 3 ? z * z / 6.25 : (6 * z - 9) / 6.25; } // firm: a measured step is not bent to suit the walls
      for (const l of this.loops || []) if (l.j < n) { // the same view seen twice: the two places are this far apart
        const m = [l.x * s + l.y * c, l.x * c - l.y * s, ...inv2(l, FIT.loop)], ex = P[l.j][0] - P[l.i][0] - m[0], ey = P[l.j][1] - P[l.i][1] - m[1], w = 1 / (1 + (m[2] * ex * ex + 2 * m[3] * ex * ey + m[4] * ey * ey) / 9); link(l.i, l.j, m, m[2] * w, m[3] * w, m[4] * w); }
      for (let ax = 0; ax < 2; ax++) { for (const [i, hi, v, w] of eq[ax]) put(i ? [[wall(+hi, ax), 1], [ix(i, ax), -1]] : [[wall(+hi, ax), 1]], v, w); put([[wall(0, ax), 1]], d[ax], .05); put([[wall(1, ax), 1]], -d[ax + 2], .05); }
      for (let i = 0; i < N; i++) A[i][i] += 1e-6; const x = chol(A, b); for (let i = 1; i < n; i++) P[i] = [x[ix(i, 0)], x[ix(i, 1)]];
      for (let ax = 0; ax < 2; ax++) if (x[wall(0, ax)] - x[wall(1, ax)] > .6) { d[ax] = x[wall(0, ax)]; d[ax + 2] = -x[wall(1, ax)]; }
    }
    return { th, d, cost, P, sc };
  }
  solve(full = false) {
    for (const f of this.frames) this.prep(f, full); if (!this.frames.length) return null;
    const keep = !full && this.fit && this.frames.length > 8 && this.frames.length % 6; let f = keep ? this.fit.raw : this.box(full); if (!f) return null; let best;
    const go = (b, span, step, rounds, firm) => { for (let t = -span; t <= span + 1e-9; t += step) { const j = this.joint(b, b.th + t * RAD, rounds, firm); if (!best || j.cost < best.cost) best = { ...j, n: b.n }; } };
    const use = () => { const s = Math.sin(best.th), c = Math.cos(best.th); this.frames.forEach((r, i) => { const [p, v] = best.P[i]; r.pos = [p * s + v * c, p * c - v * s]; r.s = best.sc[i]; }); };
    go(f, keep ? 1 : 2, 1, full ? 8 : 4); use();
    if (full) { // look again from the improved path, and let frames that saw no floor learn their depth from the walls
      const b2 = this.box(true, best.th); best = { ...best, cost: 1e9 }; const old = best; go({ ...old }, 1.5, .5, 10); const one = best; best = null; if (b2) go(b2, 1.5, .5, 10); if (!best || one.cost < best.cost) best = one;
    }
    use(); let out = this.finalize(best);
    if (full) { // a room that is not a rectangle can pull the path out of true; also try trusting the measured steps, and keep whichever fits the walls better once corners may be cut out
      const a = best, sa = this.misfit(out); best = null; go({ th: a.th, d: a.d, n: a.n }, 1.5, .5, 10, .12); const b = best; use(); const ob = this.finalize(b), sb = this.misfit(ob);
      if (sb < sa * .92) out = ob; else { best = a; use(); out = this.finalize(a); }
    }
    return out;
  }
  finalize(best) {
    const raw = { th: best.th, d: best.d, n: best.n }; let th = best.th, d = best.d, n = best.n; const start = this.frames[0].head; // call the wall nearest to where the scan started wall 1
    for (let k = 0; k < 4 && Math.abs(wrap(th - start)) > 46 * RAD; k++) { th += Math.PI / 2; d = [d[1], d[2], d[3], d[0]]; n = [n[1], n[2], n[3], n[0]]; }
    const f = { raw, th: wrap(th), d, n, v: best.cost }; const sc = this.scale(f); f.camH = sc.h; f.sd = sc.sd; const k = f.camH, lim = v => Math.max(30, Math.min(1200, v)); f.W = Math.round(lim((d[1] + d[3]) * k)); f.L = Math.round(lim((d[0] + d[2]) * k));
    f.guessed = n.filter(v => v < .015).length; f.cuts = []; f.cw = []; this.fit = f; this.cap(f); this.shape(f); this.cap(f); this.applyTapes(f); this.learnUp(f); return f;
  }
  // A side the person said ends at an opening: the wall runs straight across it.
  cap(f) {
    let moved = false; for (const l of this.closed) for (let k = 0; k < 4; k++) if (Math.cos(f.th + k * Math.PI / 2 - l.az) > .8 && Math.abs(f.d[k] - l.at) > .25) { f.d[k] = l.at; moved = true; }
    if (moved) { f.W = Math.round(Math.max(30, Math.min(1200, (f.d[1] + f.d[3]) * f.camH))); f.L = Math.round(Math.max(30, Math.min(1200, (f.d[0] + f.d[2]) * f.camH))); }
  }
  // Which of the fit's two directions a tape measurement runs along: 'W', 'L' or null.
  static axis(f, az) { return Math.abs(Math.cos(az - f.th)) > .7 ? 'L' : Math.abs(Math.sin(az - f.th)) > .7 ? 'W' : null; }
  // Tape measurements are taken as true: they set the scale of everything, and the measured direction is exactly that long.
  // A tape number that is nothing like what the camera saw on that axis (an opening it did not notice, say) sets that
  // length but is not allowed to stretch everything else.
  tapeScale(f, near) {
    const v = []; for (const t of this.tapes) { const a = RoomFit.axis(f, t.az); if (!a) continue; const k = t.inches / (a === 'W' ? f.d[1] + f.d[3] : f.d[0] + f.d[2]); if (!near || (k / near > .75 && k / near < 1.33)) v.push(k); }
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
  }
  applyTapes(f) {
    const k = this.tapeScale(f, f.camH) || (this.tapes.some(t => RoomFit.axis(f, t.az)) ? f.camH : 0); if (!k) return; const W0 = f.W, L0 = f.L, done = {}; f.camH = k; f.sd = .002;
    for (const t of this.tapes) { const a = RoomFit.axis(f, t.az); if (!a) continue; const [i, j] = a === 'W' ? [1, 3] : [0, 2], extra = t.inches / k - f.d[i] - f.d[j]; f.d[i] += extra / 2; f.d[j] += extra / 2; done[a] = t.inches; }
    f.W = done.W || Math.round((f.d[1] + f.d[3]) * k); f.L = done.L || Math.round((f.d[0] + f.d[2]) * k); f.taped = done;
    f.cuts = f.cuts.map(c => ({ x0: Math.round(c.x0 * f.W / W0), x1: Math.round(c.x1 * f.W / W0), y0: Math.round(c.y0 * f.L / L0), y1: Math.round(c.y1 * f.L / L0) }));
  }
  // The same for an outline of any shape: stretch it so the taped directions come out exactly.
  applyPoly(f) {
    if (!f.poly || !this.tapes.length) return; const done = {}; for (const t of this.tapes) { const a = RoomFit.axis(f, t.az); if (a) done[a] = t.inches; }
    const kx = done.W ? done.W / f.W : 1, ky = done.L ? done.L / f.L : 1; f.poly = f.poly.map(([x, y]) => [x * kx, y * ky]); f.cuts = f.cuts.map(c => ({ x0: c.x0 * kx, x1: c.x1 * kx, y0: c.y0 * ky, y1: c.y1 * ky })); f.W = done.W || f.W; f.L = done.L || f.L; f.taped = done;
  }
  // How far off each dimension is likely to be, as a share of it (one standard deviation). Evidence: how many views saw
  // each wall, how well they agree on where it stands, how much the movement tracking could have slipped between the
  // two walls, and how sure the scale is. Returns { W, L, scale, sides, feat }.
  uncertainty(f = this.fit) {
    const s = Math.sin(f.th), c = Math.cos(f.th), d = f.d, F = this.frames, at = [[], [], [], []], all = [0, 0, 0, 0];
    F.forEach((fr, i) => {
      const e = [[], [], [], []]; for (const p of fr.pts) {
        const k = p.base ? 1 : fr.s, x = fr.pos[0] + p.x * k, y = fr.pos[1] + p.y * k, P = x * s + y * c, R = x * c - y * s; if (this.past2(x, y)) continue;
        const u = [P, R, -P, -R]; let w = -1, b = -9; for (let j = 0; j < 4; j++) { const t = u[j] - d[j]; if (t > b) { b = t; w = j; } } all[w]++; if (Math.abs(b) < Math.max(.25, d[w] * .08)) e[w].push(b);
      }
      for (let k = 0; k < 4; k++) if (e[k].length >= 2) at[k].push([i, q(e[k], .5), e[k].length]);
    });
    const sides = at.map((v, k) => {
      const ext = d[k] + d[(k + 2) % 4], n = v.length, pts = v.reduce((t, a) => t + a[2], 0), share = pts / Math.max(1, all[k]);
      if (n < 3 || pts < 12) return { k, n, share, se: .12 * ext, when: -1 };
      const m = q(v.map(a => a[1]), .5), sp = 1.48 * q(v.map(a => Math.abs(a[1] - m)), .5);
      return { k, n, share, se: Math.hypot(sp / Math.sqrt(n / 3), .006 * ext, .15 * Math.abs(m)), when: v.reduce((t, a) => t + a[0], 0) / n, spread: sp };
    });
    const tracked = i => F[i].move ? F[i].move.s ** 2 : 0;
    const dim = (i, j) => {
      const ext = d[i] + d[j], a = sides[i], b = sides[j]; let drift = 0; if (a.when >= 0 && b.when >= 0) { for (let t = Math.round(Math.min(a.when, b.when)) + 1; t <= Math.max(a.when, b.when); t++) drift += tracked(t); if (this.loops.length) drift /= 1 + this.loops.length / 3; }
      return { wall: Math.hypot(a.se, b.se) / ext, drift: Math.sqrt(drift) / ext };
    };
    const W = dim(1, 3), L = dim(0, 2), okShare = F.filter(r => r.ok).length / Math.max(1, F.length), feat = { misfit: this.misfit(f), floor: okShare, cuts: f.cuts.length, poly: f.poly ? 1 : 0, views: F.length, W, L };
    const shape = x => Math.hypot(CAL.floor, CAL.wall * x.wall, CAL.drift * x.drift, CAL.misfit * feat.misfit, CAL.nofloor * (1 - okShare));
    const scale = this.tapes.length ? .001 : f.sd * CAL.scale, out = { scale, sides, feat };
    // a wide opening nobody has answered about yet: that length could end at it
    const gaps = this.openSpaces(f), doubt = n => gaps.filter(o => (o.k % 2 === 1) === (n === 'W')).reduce((m, o) => { const cut = d[o.k] - o.at, ext = n === 'W' ? d[1] + d[3] : d[0] + d[2]; return Math.max(m, cut / Math.max(.5, ext - cut)); }, 0) / 2;
    for (const [n, x] of [['W', W], ['L', L]]) {
      const other = n === 'W' ? 'L' : 'W';
      // a taped length is as good as the tape; with one tape the other length rests on the shape alone
      out[n] = f.taped?.[n] ? .125 / f.taped[n] : Math.min(.6, Math.hypot(shape(x), f.taped?.[other] ? 0 : scale, doubt(n)));
    }
    return out;
  }
  // Wide gaps in a wall with another wall well beyond them: an archway, an open plan, or a deep alcove. Ask which.
  openSpaces(f = this.fit) {
    const s = Math.sin(f.th), c = Math.cos(f.th), d = f.d, pts = [], found = [], B = .25;
    for (const fr of this.frames) for (const p of fr.pts) { const k = p.base ? 1 : fr.s, x = fr.pos[0] + p.x * k, y = fr.pos[1] + p.y * k; if (!this.past2(x, y)) pts.push([x * s + y * c, x * c - y * s]); }
    for (let k = 0; k < 4; k++) {
      const lo = k % 2 ? -d[2] : -d[3], hi = k % 2 ? d[0] : d[1], S = [];
      for (const [P, R] of pts) { const u = [P, R, -P, -R][k], lat = k % 2 ? P : R; if (u > .5 && lat > lo - .15 && lat < hi + .15) S.push([u, Math.max(0, Math.floor((lat - lo) / B)), lat]); }
      const nb = Math.ceil((hi - lo) / B) + 1; let best = null;
      for (let u = .6; u < d[k] + .2; u += .1) {
        const near = new Array(nb + 1).fill(0), far = new Array(nb + 1).fill(0); let nn = 0, nf = 0;
        // the two side walls have points at every distance, so their own strips do not count as a wall across this side
        for (const [v, b, l] of S) { if (b > nb) continue; if (Math.abs(v - u) < .15) { if (l > lo + .25 && l < hi - .25) { near[b]++; nn++; } } else if (v > u + .8) { far[b]++; nf++; } }
        if (nn < 16 || nf < 16 || (best && nn <= best.nn)) continue;
        // a stretch of wall (a jamb, two strips wide or more), then a gap with another wall seen somewhere behind it
        const wall = i => near[i] >= 3, run = (i, step) => { let n = 0; while (wall(i + n * step)) n++; return n; }, last = Math.floor((hi - lo) / B) - 1;
        for (let a = 1; a < nb - 1 && f.camH; a++) {
          if (wall(a) === wall(a + 1)) continue; const dir = wall(a) ? 1 : -1, edge = dir > 0 ? a : a + 1, jamb = run(edge, -dir); if (jamb < 2) continue;
          let z = edge + dir; while (z > 0 && z < last && !wall(z)) z += dir; const both = wall(z) && run(z, dir) >= 2, from = Math.min(edge, z) + 1, to = both ? Math.max(edge, z) : dir > 0 ? last + 1 : edge; const i0 = dir > 0 ? edge + 1 : both ? z + 1 : 0, i1 = both ? Math.max(edge, z) : to;
          const gap = (i1 - i0) * B * f.camH, seen = far.slice(i0, i1).filter(v => v >= 2).length / Math.max(1, i1 - i0); if (!both && jamb < 4) continue;
          if (gap >= 44 && gap <= (hi - lo) * f.camH - 48 && seen >= (both ? .3 : .6) && (!best || nn > best.nn)) best = { u, nn, gap: Math.round(gap), mid: lo + (i0 + i1) / 2 * B };
        }
      }
      if (best && this.kept.some(a => Math.cos(f.th + k * Math.PI / 2 - a) > .8)) best = null;
      if (best) found.push({ k, az: wrap(f.th + k * Math.PI / 2), at: best.u, widthIn: best.gap, mid: best.mid });
    }
    // the ones that would shrink the room most come first
    return found.sort((a, b) => (d[b.k] - b.at) - (d[a.k] - a.at));
  }
  // How badly the walls seen disagree with a finished room shape: lower is better.
  misfit(f) {
    const s = Math.sin(f.th), c = Math.cos(f.th), d = f.d; let t = 0, n = 0; const wt = [0, 0, 0, 0], wn = [0, 0, 0, 0], wc = [0, 0, 0, 0];
    for (const fr of this.frames) for (const p of fr.pts) {
      const k = p.base ? 1 : fr.s, x = fr.pos[0] + p.x * k, y = fr.pos[1] + p.y * k, P = x * s + y * c, R = x * c - y * s; if (this.past2(x, y)) continue;
      let e = Math.max(P - d[0], -d[2] - P, R - d[1], -d[3] - R), side = -1; // outside the box: distance to it
      if (e < 0) { const dd = [d[0] - P, P + d[2], d[1] - R, R + d[3]]; e = Math.min(...dd); side = dd.indexOf(e); for (const q of f.cw) { const inside = P > q.P0 && P < q.P1 && R > q.R0 && R < q.R1, g = inside ? Math.min(P - q.P0, q.P1 - P, R - q.R0, q.R1 - R) : Math.hypot(Math.max(0, q.P0 - P, P - q.P1), Math.max(0, q.R0 - R, R - q.R1)); if (g < e) { e = g; side = -1; } } }
      const w = p.base ? 3 : 1, m = Math.min(Math.abs(e), .4); t += w * m; n += w; if (side >= 0) { wt[side] += w * m; wn[side] += w; wc[side]++; }
    }
    // every wall counts, however few points it has: a wall whose points all stand far inside the box is a wrong box
    let a = 0, b = 0; for (let k = 0; k < 4; k++) if (wc[k] >= 6) { a += wt[k] / wn[k]; b++; }
    return n ? (b ? .5 * t / n + .5 * a / b : t / n) : 1;
  }
  // Rooms that are not rectangles: walls that reach past the fitted box, and corners where no floor exists.
  // Works in the room's own axes: P runs toward wall 1, R toward wall 2, both in phone heights.
  shape(f) {
    const s = Math.sin(f.th), c = Math.cos(f.th), rot = p => [p[0] * s + p[1] * c, p[0] * c - p[1] * s], pts = [];
    for (const fr of this.frames) { const cam = rot(fr.pos); for (const p of fr.pts) { const k = p.base ? 1 : fr.s, w = [fr.pos[0] + p.x * k, fr.pos[1] + p.y * k]; if (this.past2(...w)) continue; const q = rot(w); pts.push({ P: q[0], R: q[1], w: p.base ? 3 : 1, base: p.base, cam }); } }
    if (pts.length < 200) return;
    const d = [...f.d], nv = (q, k) => [q.P, q.R, -q.P, -q.R][k], lat = (q, k) => k % 2 ? q.P : q.R, lo = k => k % 2 ? -d[2] : -d[3], hi = k => k % 2 ? d[0] : d[1];
    for (let pass = 0; pass < 2; pass++) for (let k = 0; k < 4; k++) { // a wall further out than the box, seen clearly, moves that side out
      const side = pts.filter(q => nv(q, k) > d[k] * .55 && lat(q, k) > lo(k) - .2 && lat(q, k) < hi(k) + .2), out = side.filter(q => nv(q, k) > d[k] + .28);
      const firm = out.filter(q => q.base).length, wt = a => a.reduce((t, q) => t + q.w, 0); if (firm < 8 || wt(out) < .15 * wt(side)) continue;
      const span = Math.max(...out.map(q => lat(q, k))) - Math.min(...out.map(q => lat(q, k))); if (span < .4) continue;
      d[k] = wq(out.map(q => [nv(q, k), q.w]), .5);
    }
    const k0 = f.camH, W = Math.round(Math.max(30, Math.min(1200, (d[1] + d[3]) * k0))), Ln = Math.round(Math.max(30, Math.min(1200, (d[0] + d[2]) * k0)));
    const X = q => (q.R + d[3]) / (d[1] + d[3]) * W, Y = q => (d[0] - q.P) / (d[0] + d[2]) * Ln, G = 6, nx = Math.ceil(W / G), ny = Math.ceil(Ln / G), free = new Uint16Array(nx * ny), wallAt = [];
    for (const q of pts) { const x = X(q), y = Y(q), cx = X({ P: q.cam[0], R: q.cam[1] }), cy = Y({ P: q.cam[0], R: q.cam[1] }), n = Math.ceil(Math.hypot(x - cx, y - cy) / 3); for (let i = 0; i < n * .9; i++) { const u = cx + (x - cx) * i / n, v = cy + (y - cy) * i / n, gx = Math.floor(u / G), gy = Math.floor(v / G); if (gx >= 0 && gy >= 0 && gx < nx && gy < ny) free[gy * nx + gx]++; } wallAt.push([x, y, q.w]); }
    // free cells counted with a running-sum grid, so every block of the corner search costs the same however big the room
    const K = nx + 1, I = new Int32Array(K * (ny + 1)); for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) I[(y + 1) * K + x + 1] = (free[y * nx + x] > 1 ? 1 : 0) + I[y * K + x + 1] + I[(y + 1) * K + x] - I[y * K + x];
    const share = (x0, y0, x1, y1) => { const a = Math.max(0, Math.floor(x0 / G)), b = Math.max(0, Math.floor(y0 / G)), c = Math.min(nx, Math.ceil(x1 / G)), e = Math.min(ny, Math.ceil(y1 / G)); if (c <= a || e <= b) return 0; return (I[e * K + c] - I[b * K + c] - I[e * K + a] + I[b * K + a]) / ((c - a) * (e - b)); };
    const edgeSeen = (x0, y0, x1, y1, vert) => { const len = vert ? y1 - y0 : x1 - x0, bins = new Float32Array(Math.max(1, Math.floor(len / 12))), at = []; for (const [x, y, w] of wallAt) { const along = vert ? y - y0 : x - x0, off = vert ? x - x0 : y - y0; if (along >= 0 && along < len && Math.abs(off) < 9) { bins[Math.min(bins.length - 1, Math.floor(along / 12))] += w; at.push(off); } } return { cover: bins.reduce((a, b) => a + (b >= 4), 0) / bins.length, off: at.length ? at.sort((a, b) => a - b)[at.length >> 1] : 0 }; };
    const cuts = [];
    for (const [cx, cy] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { // each corner: the largest unseen block whose two inner walls were seen
      let best = null;
      for (let w = 24; w <= W * .7; w += 6) for (let h = 24; h <= Ln * .7; h += 6) {
        if (best && w * h <= best.w * best.h) continue; const x0 = cx ? W - w : 0, y0 = cy ? Ln - h : 0, x1 = x0 + w, y1 = y0 + h;
        if (share(x0, y0, x1, y1) > .05) continue; const ix = cx ? x0 : x1, iy = cy ? y0 : y1;
        const ev = edgeSeen(ix, y0, ix, y1, true), eh = edgeSeen(x0, iy, x1, iy, false); if (ev.cover < .4 || eh.cover < .4) continue;
        const sx = cx ? share(x0 - 18, y0, x0, y1) : share(x1, y0, x1 + 18, y1), sy = cy ? share(x0, y0 - 18, x1, y0) : share(x0, y1, x1, y1 + 18); if (sx < .45 || sy < .45) continue; // the floor in front of both walls was seen
        best = { w, h, x0, y0, x1, y1, ev, eh };
      }
      if (best) { const b = best, x = (cx ? b.x0 : b.x1) + b.ev.off, y = (cy ? b.y0 : b.y1) + b.eh.off; cuts.push({ x0: cx ? Math.round(x) : 0, x1: cx ? W : Math.round(x), y0: cy ? Math.round(y) : 0, y1: cy ? Ln : Math.round(y) }); }
    }
    f.d = d; f.W = W; f.L = Ln; f.cuts = cuts.filter(q => q.x1 - q.x0 >= 18 && q.y1 - q.y0 >= 18);
    f.cw = f.cuts.map(q => ({ P0: d[0] - q.y1 / Ln * (d[0] + d[2]), P1: d[0] - q.y0 / Ln * (d[0] + d[2]), R0: q.x0 / W * (d[1] + d[3]) - d[3], R1: q.x1 / W * (d[1] + d[3]) - d[3] }));
  }
  // A spot on the path, in inches on the plan.
  place(p, f = this.fit) { const s = Math.sin(f.th), c = Math.cos(f.th); return { x: (p[0] * c - p[1] * s + f.d[3]) / (f.d[1] + f.d[3]) * f.W, y: (f.d[0] - p[0] * s - p[1] * c) / (f.d[0] + f.d[2]) * f.L }; }
  // Distance along a direction to the fitted walls (in phone heights).
  reach(f, pos, az) {
    if (f.poly) { // a room of any shape: along the ray to its outline
      const { x, y } = this.place(pos, f), a = az - f.th, kx = f.W / (f.d[1] + f.d[3]), ky = f.L / (f.d[0] + f.d[2]), u = Math.sin(a) * kx, v = -Math.cos(a) * ky, P = f.poly; let t = 99, e = -1;
      for (let i = 0; i < P.length; i++) { const [x1, y1] = P[i], [x2, y2] = P[(i + 1) % P.length], ex = x2 - x1, ey = y2 - y1, den = u * ey - v * ex; if (Math.abs(den) < 1e-9) continue; const tt = ((x1 - x) * ey - (y1 - y) * ex) / den, w = ((x1 - x) * v - (y1 - y) * u) / den; if (tt > .05 && w >= 0 && w <= 1 && tt < t) { t = tt; e = i; } }
      this.inCut = false; this.edge = e; this.at = [x + u * t, y + v * t]; return Math.max(.1, Math.min(t, 12));
    }
    const s = Math.sin(f.th), c = Math.cos(f.th), p = pos[0] * s + pos[1] * c, r = pos[0] * c - pos[1] * s, a = az - f.th, u = Math.cos(a), v = Math.sin(a);
    let t = Math.min(u > 1e-6 ? (f.d[0] - p) / u : u < -1e-6 ? (-f.d[2] - p) / u : 99, v > 1e-6 ? (f.d[1] - r) / v : v < -1e-6 ? (-f.d[3] - r) / v : 99); this.inCut = false;
    for (const q of f.cw || []) { const tp = [(q.P0 - p) / (u || 1e-9), (q.P1 - p) / (u || 1e-9)].sort((x, y) => x - y), tr = [(q.R0 - r) / (v || 1e-9), (q.R1 - r) / (v || 1e-9)].sort((x, y) => x - y), t0 = Math.max(tp[0], tr[0]), t1 = Math.min(tp[1], tr[1]); if (t0 < t1 && t0 > .05 && t0 < t) { t = t0; this.inCut = true; } }
    this.hit = [p + u * t, r + v * t]; return Math.max(.1, t);
  }
  // How high the phone is, in inches: the height at which doors, ceilings and furniture of standard size come out right.
  scale(f) {
    const cam = this.seenScale(f), tk = this.tapeScale(f, cam.h); return tk ? { h: tk, sd: .002 } : cam;
  }
  seenScale(f) {
    const T = l => this.frames.flatMap(fr => fr.top.filter(t => t.l === l).map(t => 1 + this.reach(f, fr.pos, t.az) * Math.tan(t.el))), clue = [];
    const door = T(L.door).filter(h => h > 1.15 && h < 2), ceil = T(L.ceiling).filter(h => h > 1.35 && h < 2.8);
    if (door.length > 11) clue.push([q(door, .5), [[81, .9], [84, .05], [96, .05]], .035]); if (ceil.length > 11) clue.push([q(ceil, .5), [[96, .58], [108, .22], [84, .04], [90, .05], [102, .03], [120, .08]], .03]);
    for (const [h, inch, sd] of this.sizes || []) clue.push([h, [[inch, 1]], sd]);
    let sum = 0, m = 0, v = 0; const P = []; for (let h = 40; h <= 70; h += .25) { let p = -.5 * (Math.log(h / this.known.h) / this.known.sd) ** 2; for (const [r, mix, sd] of clue) p += Math.log(.04 + mix.reduce((s, [inch, w]) => s + w * Math.exp(-.5 * (Math.log(h * r / inch) / sd) ** 2), 0)); P.push([h, p]); }
    // the most likely height, averaged only over its own peak: typical ceilings come in steps (8, 8.5, 9 ft), and
    // averaging across those peaks lands between them, on a ceiling height almost nobody has
    for (let i = P.length - 1; i >= 0; i--) if (!Number.isFinite(P[i][1])) P.splice(i, 1); // a clue that came out as no number at all is dropped
    if (!P.length) return { h: this.known.h, sd: this.known.sd };
    const top = Math.max(...P.map(p => p[1])), at = P.find(p => p[1] === top)[0]; let all = 0; for (const p of P) { p[1] = Math.exp(p[1] - top); all += p[1]; if (Math.abs(Math.log(p[0] / at)) < .06) { sum += p[1]; m += p[0] * p[1]; } } m /= sum; for (const p of P) v += p[1] * (p[0] - m) ** 2; return { h: m, sd: Math.max(.015, Math.sqrt(v / all) / m) };
  }
  // Doors and windows, as stretches of wall where most views agree.
  openings() {
    const f = this.fit; if (!f) return { doors: [], windows: [] }; if (f.poly) return this.polyOpenings(f); const N = 3, len = k => k % 2 ? f.L : f.W, H = [0, 1, 2, 3].map(k => Array.from({ length: Math.ceil(len(k) / N) }, () => ({ door: 0, window: 0, all: 0, lo: 9, hi: 0 })));
    const at = (fr, m) => { const t = this.reach(f, fr.pos, m.az); if (this.inCut) return [null, 0]; const [p, r] = this.hit, e = [Math.abs(p - f.d[0]), Math.abs(r - f.d[1]), Math.abs(p + f.d[2]), Math.abs(r + f.d[3])], k = e.indexOf(Math.min(...e)), x = (r + f.d[3]) / (f.d[1] + f.d[3]) * f.W, y = (f.d[0] - p) / (f.d[0] + f.d[2]) * f.L; return [H[k][Math.max(0, Math.min(H[k].length - 1, Math.floor((k % 2 ? y : x) / N)))], 1 + t * Math.tan(m.el)]; };
    for (const fr of this.frames) { for (const m of fr.wall) { const [b] = at(fr, m); if (b) b.all += 2; } for (const m of fr.marks) { const [b, h] = at(fr, m); if (!b) continue; b.all++; if (m.l === L.door) { b.door++; b.lo = Math.min(b.lo, h); b.hi = Math.max(b.hi, h); } else b.window++; } }
    const out = { doors: [], windows: [] };
    H.forEach((bins, wall) => {
      for (const [kind, min, max, need] of [['door', 21, 76, .35], ['window', 18, 144, .3]]) {
        const on = bins.map((b, i) => { let v = 0, a = 0; for (let j = i - 1; j <= i + 1; j++) if (bins[j]) { v += bins[j][kind]; a += bins[j].all; } return a > 6 && v / a > need; });
        for (let i = 0; i < on.length; i++) if (on[i]) { let j = i; while (j < on.length && (on[j] || on[j + 1])) j++; const w = (j - i) * N, seg = bins.slice(i, j); const tall = kind !== 'door' || (Math.min(...seg.map(b => b.lo)) < .6 && Math.max(...seg.map(b => b.hi)) > 1.15);
          if (w >= min && w <= max && tall) { const width = kind === 'door' && w < 44 ? Math.max(28, Math.min(36, w)) : w, L2 = len(wall); out[kind + 's'].push({ wall, width: Math.min(width, L2), pos: Math.max(width / 2, Math.min(L2 - width / 2, (i * N + j * N) / 2)), n: seg.reduce((s, b) => s + b[kind], 0) }); } i = j; }
      }
    });
    for (const k of ['doors', 'windows']) out[k] = out[k].sort((a, b) => b.n - a.n).slice(0, k === 'doors' ? 3 : 4).map(({ n, ...o }) => o); return out;
  }
}
// Doors and windows of a room of any shape: the same vote, along each side of its outline.
RoomFit.prototype.polyOpenings = function (f) {
  const P = f.poly, n = P.length, N = 3, sgn = Math.sign(P.reduce((a, p, i) => a + p[0] * P[(i + 1) % n][1] - P[(i + 1) % n][0] * p[1], 0)) || 1;
  const E = P.map((a, i) => { const b = P[(i + 1) % n], len = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, b, len, ux: (b[0] - a[0]) / len, uy: (b[1] - a[1]) / len, bins: Array.from({ length: Math.max(1, Math.ceil(len / N)) }, () => ({ door: 0, window: 0, all: 0, lo: 9, hi: 0 })) }; });
  const at = (fr, m) => { const t = this.reach(f, fr.pos, m.az), e = E[this.edge]; if (!e) return [null, 0]; const along = (this.at[0] - e.a[0]) * e.ux + (this.at[1] - e.a[1]) * e.uy; return [e.bins[Math.max(0, Math.min(e.bins.length - 1, Math.floor(along / N)))], 1 + t * Math.tan(m.el)]; };
  for (const fr of this.frames) { for (const m of fr.wall) { const [b] = at(fr, m); if (b) b.all += 2; } for (const m of fr.marks) { const [b, h] = at(fr, m); if (!b) continue; b.all++; if (m.l === L.door) { b.door++; b.lo = Math.min(b.lo, h); b.hi = Math.max(b.hi, h); } else b.window++; } }
  const out = { doors: [], windows: [] };
  for (const e of E) for (const [kind, min, max, need] of [['door', 21, 76, .35], ['window', 18, 144, .3]]) {
    const B = e.bins, on = B.map((b, i) => { let v = 0, a = 0; for (let j = i - 1; j <= i + 1; j++) if (B[j]) { v += B[j][kind]; a += B[j].all; } return a > 6 && v / a > need; });
    for (let i = 0; i < on.length; i++) if (on[i]) { let j = i; while (j < on.length && (on[j] || on[j + 1])) j++; const w = (j - i) * N, seg = B.slice(i, j), tall = kind !== 'door' || (Math.min(...seg.map(b => b.lo)) < .6 && Math.max(...seg.map(b => b.hi)) > 1.15);
      if (w >= min && w <= max && tall) { const width = Math.min(e.len, kind === 'door' && w < 44 ? Math.max(28, Math.min(36, w)) : w), c = Math.max(width / 2, Math.min(e.len - width / 2, (i + j) * N / 2)), x = e.a[0] + e.ux * c, y = e.a[1] + e.uy * c;
        const ox = e.uy * sgn, oy = -e.ux * sgn, wall = Math.abs(ox) > Math.abs(oy) ? (ox > 0 ? 1 : 3) : (oy > 0 ? 2 : 0); // outward side, as one of the four plan sides
        out[kind + 's'].push({ wall, width, pos: wall % 2 ? y : x, at: { x: Math.round(x), y: Math.round(y), a: Math.round(Math.atan2(e.uy, e.ux) * 180 / Math.PI), ox: Math.round(ox * 100) / 100, oy: Math.round(oy * 100) / 100 }, n: seg.reduce((s, b) => s + b[kind], 0) }); } i = j; }
  }
  for (const k of ['doors', 'windows']) out[k] = out[k].sort((a, b) => b.n - a.n).slice(0, k === 'doors' ? 3 : 4).map(({ n, ...o }) => o); return out;
};
// Spots with no distance of their own (things floating in view, specks) take their neighbours', so the movement
// tracker can use every patch it follows.
export function fill(inv, gw, gh) {
  const n = gw * gh; for (let pass = 0; pass < gw + gh; pass++) { let left = 0; const src = inv.slice(); for (let i = 0; i < n; i++) { if (src[i]) continue; const x = i % gw; let t = 0, m = 0; for (const j of [x > 0 ? i - 1 : -1, x < gw - 1 ? i + 1 : -1, i - gw, i + gw]) if (j >= 0 && j < n && src[j]) { t += src[j]; m++; } if (m) inv[i] = t / m; else left++; } if (!left || left === n) break; }
  return inv;
}
// Solves A x = b for a symmetric matrix that is empty far from its diagonal except in its last rows: leading zeros are skipped.
function chol(A, b) {
  const n = b.length, x = Float64Array.from(b), f = new Int32Array(n);
  for (let i = 0; i < n; i++) { const R = A[i]; let k0 = 0; while (k0 < i && !R[k0]) k0++; f[i] = k0; for (let j = k0; j <= i; j++) { let s = R[j]; const Q = A[j]; for (let k = Math.max(k0, f[j]); k < j; k++) s -= R[k] * Q[k]; R[j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / Q[j]; } }
  for (let i = 0; i < n; i++) { let s = x[i]; for (let k = f[i]; k < i; k++) s -= A[i][k] * x[k]; x[i] = s / A[i][i]; }
  for (let i = n - 1; i >= 0; i--) { x[i] /= A[i][i]; for (let k = f[i]; k < i; k++) x[k] -= A[i][k] * x[i]; } return x;
}
