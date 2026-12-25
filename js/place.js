// What kind of place is being scanned, worked out from the labels over many views.
// Indoors the labels are left alone (apart from mirrors). Outdoors the model's words for the ground, for fences,
// hedges and the sky are turned into the few things the measuring understands: ground you can use (floor) and where
// it stops (wall). Then it says what the edges are, and what to ask the person.
import { CODE, C } from './classes.js';
import { look } from './live.js';

const set = a => new Set(a);
// ADE20K label numbers
const SKY = 2, CEILING = 5, PANE = 8, MIRROR = 27, PLANT = 17, FLOOR = 3, WALL = 0;
const HARD = set([3, 28, 6, 11, 52, 54, 53, 121]), SOFT = set([9, 13, 29, 46, 91, 94]);
const OPEN_AIR = set([6, 9, 11, 13, 29, 46, 52, 91, 94]), GREEN = set([4, 9, 72]);
const BUILT = set([1, 25, 32, 38]);
const INSIDE = set([7, 10, 18, 24, 35, 37, 44, 47, 50, 57, 62, 65, 45]);
// outdoors these stop the usable floor, however far away they look
const STOPS = set([1, 2, 4, 16, 21, 25, 26, 32, 34, 38, 42, 48, 60, 61, 68, 72, 84, 93, 95, 113, 128, 5, 22, 100]);
const SIDE_KIND = [['house', set([0, 1, 14, 25, 8, 58])], ['fence', set([32])], ['railing', set([38, 95])], ['hedge', set([4, 17, 72])], ['edge', set([9, 13, 29, 46, 91, 94, 3, 11, 6, 52])], ['open', set([2, 16, 21, 26, 61, 68])]];

// What share of one picture each clue takes.
export function viewStats({ cls, gw, gh }) {
  const n = gw * gh, half = (gh >> 1) * gw, feet = (gh - (gh >> 2)) * gw; let sky = 0, ceil = 0, ground = 0, green = 0, pane = 0, inside = 0, built = 0, hard = 0, soft = 0;
  for (let i = 0; i < n; i++) {
    const k = cls[i];
    if (k === SKY) sky++; else if (k === PANE) pane++; else if (INSIDE.has(k)) inside++;
    if (GREEN.has(k)) green++; if (BUILT.has(k)) built++;
    if (i < half) { if (k === CEILING) ceil++; continue; }
    if (OPEN_AIR.has(k)) ground++; if (i < feet) continue; if (HARD.has(k)) hard++; else if (SOFT.has(k)) soft++;
  }
  return { sky: sky / n, ceil: ceil / half, ground: ground / (n - half), green: green / n, pane: pane / n, inside: inside / n, built: built / n, hard: hard / (n - feet), soft: soft / (n - feet) };
}
// Indoors or outdoors, from all the views together. Fences, railings and the outsides of houses count for outdoors. Windows also show sky and trees, so outdoors needs open air in
// many directions and no ceiling, and big areas of window glass or indoor furniture count against it.
export function decide(views) {
  if (views.length < 4) return { outdoor: false, confidence: .5, score: 0 };
  const share = f => views.filter(f).length / views.length;
  const sky = share(v => v.sky > .03), ground = share(v => v.ground > .25), green = share(v => v.green > .06), ceil = share(v => v.ceil > .05), pane = share(v => v.pane > .25), inside = share(v => v.inside > .1), built = share(v => v.built > .08);
  const air = sky + green * .7 + ground * .5 + built * .5;
  const score = 1.3 * sky + 1.6 * ground + .7 * green - 3 * ceil - 1.5 * pane - .8 * inside + .8 * built;
  const outdoor = score > .6 && air > .35;
  const margin = Math.abs(score - .6);
  return { outdoor, confidence: Math.min(.99, .5 + margin * .6), score };
}
// Connected patches of cells that pass the test: [cells, ...]
function patches(cls, gw, gh, test) {
  const n = gw * gh, seen = new Uint8Array(n), out = [];
  for (let i = 0; i < n; i++) {
    if (seen[i] || !test(cls[i])) continue; const q = [i]; seen[i] = 1;
    for (let h = 0; h < q.length; h++) { const j = q[h], x = j % gw; for (const t of [x > 0 ? j - 1 : -1, x < gw - 1 ? j + 1 : -1, j - gw, j + gw]) if (t >= 0 && t < n && !seen[t] && test(cls[t])) { seen[t] = 1; q.push(t); } }
    out.push(q);
  }
  return out;
}
// The grid the measuring should see. mode: null (indoors), 'paved' (grass and earth mark the edge) or 'yard' (they are the floor).
export function relabel(grid, mode) {
  const { gw, gh } = grid, src = grid.cls; let cls = null, fm = null;
  const put = (i, k) => {
    if (!cls) { cls = src.slice(); fm = grid.fm.slice(); }
    const was = CODE[src[i]] === C.floor, is = CODE[k] === C.floor; cls[i] = k; if (was !== is) fm[i] = is ? .5 : -.5;
  };
  if (mode) {
    for (let i = 0; i < src.length; i++) {
      const k = src[i];
      if (HARD.has(k)) { if (k !== FLOOR) put(i, FLOOR); } else if (SOFT.has(k)) put(i, mode === 'yard' ? FLOOR : WALL); else if (STOPS.has(k)) put(i, WALL);
    }
    // a hedge is often called "plant": a wide band of it is an edge, a small one is a plant in a pot
    for (const p of patches(src, gw, gh, k => k === PLANT)) { let a = gw, b = 0; for (const i of p) { const x = i % gw; a = Math.min(a, x); b = Math.max(b, x); } if (b - a + 1 >= gw * .45) for (const i of p) put(i, WALL); }
  }
  // a mirror is a piece of wall, and the floor "seen" in it is not floor
  for (const p of patches(src, gw, gh, k => k === MIRROR)) {
    for (const i of p) put(i, WALL);
    if (p.length < 12) continue;
    let x0 = gw, x1 = 0, y0 = gh, y1 = 0; for (const i of p) { const x = i % gw, y = (i - x) / gw; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (CODE[src[y * gw + x]] === C.floor) put(y * gw + x, WALL);
  }
  // a small island of "floor" in the middle of a wall or ceiling is a mistake: floor reaches the foot of the picture,
  // or shows between the legs of things
  for (const p of patches(cls || src, gw, gh, k => CODE[k] === C.floor)) {
    if (p.length >= 60 || p.some(i => i >= src.length - gw * 3)) continue; const now = cls || src, own = new Set(p); let walls = 0, all = 0;
    for (const i of p) { const x = i % gw; for (const t of [x > 0 ? i - 1 : -1, x < gw - 1 ? i + 1 : -1, i - gw, i + gw]) if (t >= 0 && t < src.length && !own.has(t)) { all++; const c = CODE[now[t]]; if (c === C.wall || c === C.ceiling || c === C.window || c === C.door) walls++; } }
    if (walls > all * .75) for (const i of p) put(i, WALL);
  }
  return cls ? { ...grid, cls, fm } : grid;
}

const lum = g => { let t = 0, n = 0; for (let i = 0; i < g.length; i += 7) { t += g[i]; n++; } return t / Math.max(1, n); };

export class Place {
  constructor() { this.views = []; this.lums = []; this.mode = null; this.info = { outdoor: false, confidence: .5 }; }
  // How bright the picture is, one reading for each view that gets labelled.
  light(gray) { this.lums.push(lum(gray)); }
  // A newly labelled grid: remember its clues and hand back the grid to measure from.
  see(grid) {
    this.views.push(viewStats(grid)); this.info = decide(this.views);
    // what is at your feet says what you stand on: seen further off, a lawn beyond a balcony rail is not floor
    const hard = this.views.reduce((s, v) => s + v.hard, 0), soft = this.views.reduce((s, v) => s + v.soft, 0);
    this.mode = !this.info.outdoor ? null : hard > soft * .8 ? 'paved' : 'yard';
    const out = relabel(grid, this.mode); out.orig = grid; out.mode = this.mode; return out;
  }
  // Views labelled before the answer was clear are brought into line. Changed views are measured afresh by the next fit.
  adapt(fit) {
    for (const fr of fit.frames) {
      const g = fr.g; if (!g.orig || g.mode === this.mode) continue;
      const out = relabel(g.orig, this.mode); out.orig = g.orig; out.mode = this.mode; fr.g = out; fr.f = 0;
    }
  }
}
export const isOutdoor = s => !!(s?.outdoor ?? s?.place?.info?.outdoor);

// What stands on each side of a finished outdoor space: [{ side (0 top, 1 right, 2 bottom, 3 left), kind, seen }].
export function edgesOf(fit) {
  const f = fit.fit; if (!f) return [];
  const count = [0, 1, 2, 3].map(() => new Map()), feet = [0, 0, 0, 0];
  for (const fr of fit.frames) {
    const g = fr.g.orig || fr.g, { gw, gh } = fr.g, code = fr.g.cls;
    for (let x = 1; x < gw; x += 2) {
      let y = gh - 1; while (y >= 0 && CODE[code[y * gw + x]] === C.floor) y--;
      if (y === gh - 1 || y < 0) continue;
      const k = g.cls[y * gw + x], l = look(fr.pose, 0, (x + .5) * fr.W / gw, (y + 1) * fr.H / gh, fr.W, fr.H); if (!(l.el < -.05)) continue;
      const r = 1 / Math.tan(-l.el), t = fit.reach(f, fr.pos, l.az); if (fit.inCut || r < t * .6 || r > t * 1.6) continue;
      const side = sideOf(fit, f, l.az, t, fr.pos); feet[side]++;
      // the thing above the floor's end names the edge; a little higher up often says more (grass, then a fence)
      for (let up = 0; up < 9 && y - up >= 0; up += 2) { const j = g.cls[(y - up) * gw + x], name = SIDE_KIND.find(([, s]) => s.has(j))?.[0]; if (name) count[side].set(name, (count[side].get(name) || 0) + (up ? .5 : 1)); }
    }
  }
  return count.map((m, side) => {
    const best = [...m].filter(([n]) => n !== 'edge' && n !== 'open').sort((a, b) => b[1] - a[1])[0], all = [...m].reduce((s, [, v]) => s + v, 0);
    const other = [...m].sort((a, b) => b[1] - a[1])[0];
    const kind = feet[side] < 8 ? 'unseen' : best && best[1] > all * .3 ? best[0] : other ? other[0] : 'open';
    return { side, kind, seen: feet[side] };
  });
}
function sideOf(fit, f, az, t, pos) {
  if (f.poly) { const [x, y] = fit.at, d = [y, f.W - x, f.L - y, x]; return d.indexOf(Math.min(...d)); }
  const [p, r] = fit.hit, d = [Math.abs(p - f.d[0]), Math.abs(r - f.d[1]), Math.abs(p + f.d[2]), Math.abs(r + f.d[3])]; return d.indexOf(Math.min(...d));
}

// What kind of outdoor space it is, from its edges and size.
export function outdoorKind(out, W, L) {
  const rails = out.edges.filter(e => e.kind === 'railing').length;
  return out.yard ? 'yard' : rails && W * L < 14400 ? 'balcony' : rails >= 2 ? 'deck' : 'patio';
}
// Everything the app needs to know after (or during) a scan, with the questions to put to the person.
export function report(scan) {
  const P = scan.place, F = scan.fit, info = P.info, questions = [], out = { outdoor: info.outdoor, confidence: info.confidence, yard: P.mode === 'yard', edges: [], questions };
  const lums = P.lums, dim = lums.length >= 4 && [...lums].sort((a, b) => a - b)[lums.length >> 1] < 55;
  const unclear = F.frames.length >= 8 && F.frames.filter(r => r.noisy).length > F.frames.length * .3;
  if (dim) questions.push({ id: 'light', text: 'It is quite dark here. Turn on more lights, then scan again.' });
  else if (unclear) questions.push({ id: 'blurry', text: 'Many views were unclear. Wipe the camera lens, add light and turn more slowly.' });
  if (F.frames.length >= 6 && info.confidence < .62) questions.push({ id: 'place', text: 'Is this space indoors or outside? Scan a bit more, including up.' });
  if (!F.fit) return out;
  if (info.outdoor) {
    out.edges = edgesOf(F);
    for (const e of out.edges.filter(e => e.kind === 'open' || e.kind === 'unseen' || e.kind === 'edge').slice(0, 2)) questions.push({ id: 'edge-' + e.side, text: `Where does the space stop on side ${e.side + 1}? Scan again and walk along that edge.` });
  } else {
    const n = F.fit.n || [], k = n.findIndex(v => v < .03); if (k >= 0) questions.push({ id: 'wall-' + k, text: `Wall ${k + 1} was hardly seen. Scan again and point the camera along the bottom of it.` });
  }
  return out;
}
