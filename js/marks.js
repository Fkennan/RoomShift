// What the camera screen draws on top of the picture: a film over every wall and every piece, points on the corners, names
// and sizes. The same drawing is used live and on the photos afterwards, where all of it can be dragged.
// A view is { x, y, z, fwd, right, up, f, W, H }: where the phone was on the plan (inches, z up from the floor), which way
// it looked (plan axes: x right, y down the plan, z up), and the picture's size.
import { edgesOf } from './ring.js';
import { rect } from './engine.js';
import { heightOf } from './fix.js';
const NEAR = 3, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const inches = v => { v = Math.round(v); return v < 36 ? `${v} in` : `${Math.floor(v / 12)} ft${v % 12 ? ` ${v % 12} in` : ''}`; };

export class Lens {
  constructor(v, box) { Object.assign(this, v); this.F = v.f * Math.max(v.W, v.H); this.box = box; } // box: { x, y, k } picture pixels -> screen
  turn(X, Y, Z) { const d = [X - this.x, Y - this.y, Z - this.z]; return [dot(d, this.right), dot(d, this.up), dot(d, this.fwd)]; }
  flat([a, b, c]) { return [(this.W / 2 + this.F * a / c) * this.box.k + this.box.x, (this.H / 2 - this.F * b / c) * this.box.k + this.box.y]; }
  at(X, Y, Z) { const q = this.turn(X, Y, Z); return q[2] < NEAR ? null : this.flat(q); }
  // a flat shape in the room as it looks on screen; parts behind the phone are cut off
  shape(P) { const q = P.map(p => this.turn(...p)), o = []; q.forEach((a, i) => { const b = q[(i + 1) % q.length]; if (a[2] >= NEAR) o.push(a); if (a[2] >= NEAR !== b[2] >= NEAR) { const t = (NEAR - a[2]) / (b[2] - a[2]); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]); } }); return o.length > 2 ? o.map(p => this.flat(p)) : null; }
  ray(sx, sy) { const u = ((sx - this.box.x) / this.box.k - this.W / 2) / this.F, v = (this.H / 2 - (sy - this.box.y) / this.box.k) / this.F; return this.fwd.map((c, i) => c + u * this.right[i] + v * this.up[i]); }
  // the spot at height z under a point of the screen, or null when it looks over it
  level(sx, sy, z = 0) { const r = this.ray(sx, sy), h = z - this.z; if (Math.abs(r[2]) < .02 || h / r[2] <= 0 || h / r[2] > 900) return null; const t = h / r[2]; return [this.x + r[0] * t, this.y + r[1] * t]; }
}
const hull = P => { const s = [...P].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = l => { const o = []; for (const p of l) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (p[1] - o.at(-2)[1]) - (o.at(-1)[1] - o.at(-2)[1]) * (p[0] - o.at(-2)[0]) <= 0) o.pop(); o.push(p); } o.pop(); return o; }; return [...half(s), ...half(s.reverse())]; };
const inside = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > y !== P[j][1] > y && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
// does a wall stand between two spots on the plan?
const blocked = (E, x0, y0, x1, y1, skip) => E.some((e, i) => { if (i === skip) return false; const s = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]), A = [x0, y0], B = [x1, y1]; return s(e.a, e.b, A) * s(e.a, e.b, B) < -1 && s(A, B, e.a) * s(A, B, e.b) < -1; });

// Everything to draw for one view. seen (optional, live): for each wall [from, to] as shares of its length, or null when that wall has not been seen yet.
export function lay(room, L, seen) {
  const E = edgesOf(room), H = heightOf(room), n = E.length, walls = [], items = [];
  E.forEach((e, i) => {
    const s = seen ? seen(e, i) : [0, 1]; if (!s || (L.x - e.a[0]) * e.n[0] + (L.y - e.a[1]) * e.n[1] < 2) return; const at = t => [e.a[0] + (e.b[0] - e.a[0]) * t, e.a[1] + (e.b[1] - e.a[1]) * t];
    let a = null, b = null; for (let k = 0; k <= 24; k++) { const t = s[0] + (s[1] - s[0]) * k / 24, p = at(t), q = [p[0] + e.n[0], p[1] + e.n[1]]; if (n > 4 && blocked(E, L.x, L.y, ...q, i)) { if (a !== null) break; continue; } a ??= t; b = t; } if (a === null || b - a < .02) return;
    const p = at(a), q = at(b), P = L.shape([[...p, 0], [...q, 0], [...q, H], [...p, H]]); if (!P) return; const dots = []; for (const [t, v] of [[a, i], [b, (i + 1) % n]]) if (t < .001 || t > .999) for (const z of [0, H]) { const d = L.at(...at(t), z); if (d) dots.push({ kind: z ? 'top' : 'corner', wall: i, v, p: d, xy: at(t) }); }
    walls.push({ i, e, P, dots, foot: [L.at(...p, 0), L.at(...q, 0)], ends: [p, q], open: [a > .001, b < .999], len: e.len, a, b });
  });
  for (const it of [...room.items, ...(room.clutter || []).map((c, k) => ({ pile: k, name: c.name, x: (c.x0 + c.x1) / 2, y: (c.y0 + c.y1) / 2, w: c.x1 - c.x0, d: c.y1 - c.y0, h: Math.max(3, Math.min(c.h || 5, 18)), r: 0 }))]) {
    const b = rect(it), h = it.h || 30, dx = Math.max(b.x0 - L.x, 0, L.x - b.x1), dy = Math.max(b.y0 - L.y, 0, L.y - b.y1), dist = Math.hypot(dx, dy); if (dist < 4 || blocked(E, L.x, L.y, it.x, it.y)) continue;
    const C = [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]], S = C.map(c => [L.at(...c, 0), L.at(...c, h)]); if (S.flat().filter(Boolean).length < 6) continue; const all = S.flat().filter(Boolean), P = hull(all);
    // the sides that face the phone, and the top when it is looked down on
    const side = [L.y < b.y0, L.x > b.x1, L.y > b.y1, L.x < b.x0], faces = side.map((on, k) => on ? k : -1).filter(k => k >= 0), top = L.z > h, dots = []; C.forEach((c, k) => { const near = side[k] || side[(k + 3) % 4]; if (near && S[k][0]) dots.push({ kind: 'foot', id: it.id, v: k, p: S[k][0], xy: c }); if ((near || top) && S[k][1]) dots.push({ kind: 'lid', id: it.id, v: k, p: S[k][1], xy: c }); });
    items.push({ it, b, S, P, faces, top, dots, dist, h });
  }
  items.sort((a, b) => b.dist - a.dist); return { E, H, walls, items };
}

const INK = '#1d2b33', FONT = '"Hanken Grotesk",system-ui,sans-serif', SKY = '150,205,232', SUN = '255,190,120', PILE = '240,150,110';
const path = (g, P, shut = true) => { g.beginPath(); P.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); if (shut) g.closePath(); };
function chip(g, x, y, lines, W, H, o = {}) { // a small white label; returns its box
  g.font = `600 14px ${FONT}`; const a = g.measureText(lines[0]).width; g.font = `500 12.5px ${FONT}`; const b = lines[1] ? g.measureText(lines[1]).width : 0, w = Math.max(a, b) + 22, h = lines[1] ? 42 : 28, X = Math.max(6, Math.min(W - w - 6, x - w / 2)), Y = Math.max(o.top || 6, Math.min(H - h - 6, y - h / 2));
  const box = [X, Y, X + w, Y + h]; if (o.taken?.some(q => q[0] < box[2] + 3 && q[2] > box[0] - 3 && q[1] < box[3] + 3 && q[3] > box[1] - 3)) return null; g.fillStyle = o.on ? INK : 'rgba(255,255,255,.95)'; g.beginPath(); g.roundRect(X, Y, w, h, lines[1] ? 13 : 14); g.fill();
  g.fillStyle = o.on ? '#fff' : INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 14px ${FONT}`; g.fillText(lines[0], X + w / 2, Y + (lines[1] ? 14 : 14.5)); if (lines[1]) { g.fillStyle = o.on ? '#c9d6dc' : '#50616a'; g.font = `500 12.5px ${FONT}`; g.fillText(lines[1], X + w / 2, Y + 30); } o.taken?.push(box); return box;
}
const knob = (g, p, r, on) => { g.beginPath(); g.arc(...p, r, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = on ? 3 : 2; g.strokeStyle = on ? INK : 'rgba(29,43,51,.75)'; g.stroke(); };
const onScreen = (p, W, H, m = 0) => p && p[0] > -m && p[1] > -m && p[0] < W + m && p[1] < H + m;
// the part of a line that is on screen, so a label can sit in its middle
function clipLine(a, b, W, H) { let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1]; for (const [p, q] of [[-dx, a[0] - 8], [dx, W - 8 - a[0]], [-dy, a[1] - 8], [dy, H - 8 - a[1]]]) { if (!p) { if (q < 0) return null; continue; } const t = q / p; if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t); } return t1 > t0 ? [(t0 + t1) / 2, t0, t1] : null; }
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

// Draws it all and returns what can be touched. sel: { id } | { wall } | null. o: { top: free space above, quiet: fewer labels }
export function paint(g, room, L, W, H, sel, o = {}) {
  H = o.bottom || H; // labels and points stay above whatever covers the foot of the screen
  const S = lay(room, L, o.seen), hot = [], taken = []; if (o.keep) taken.push(...o.keep); g.save(); g.lineJoin = g.lineCap = 'round';
  for (const w of S.walls) { const on = sel?.wall === w.i; path(g, w.P); g.fillStyle = `rgba(${SKY},${on ? .5 : .34})`; g.fill(); }
  for (const w of S.walls) { const on = sel?.wall === w.i, [p, q] = w.ends, line = z => { const P = [L.turn(...p, z), L.turn(...q, z)]; if (P[0][2] < NEAR && P[1][2] < NEAR) return null; for (const k of [0, 1]) if (P[k][2] < NEAR) { const a = P[1 - k], b = P[k], t = (NEAR - a[2]) / (b[2] - a[2]); P[k] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]; } return P.map(v => L.flat(v)); };
    w.low = line(0); g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = on ? 3.5 : 2; for (const l of [w.low, line(S.H)]) if (l) { path(g, l, false); g.stroke(); } for (const [k, c] of w.ends.entries()) { const a = L.at(...c, 0), b = L.at(...c, S.H); if (a && b) { g.setLineDash(w.open[k] ? [5, 7] : []); g.lineWidth = w.open[k] ? 1.5 : 2; path(g, [a, b], false); g.stroke(); g.setLineDash([]); } } }
  for (const q of S.items) { // far to near; a nearer piece covers what is behind it
    const on = sel?.id !== undefined && sel.id === q.it.id, pile = q.it.pile !== undefined, col = pile ? PILE : SUN; path(g, q.P); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.fill(); g.globalCompositeOperation = 'source-over'; g.fillStyle = `rgba(${col},${on ? .42 : .3})`; g.fill(); g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = on ? 3 : 1.8; if (pile) g.setLineDash([5, 5]); path(g, q.P); g.stroke();
    g.lineWidth = on ? 2 : 1.2; for (const k of q.faces) { const a = q.S[k], b = q.S[(k + 1) % 4]; if (a[0] && b[0] && a[1] && b[1]) { path(g, [a[0], b[0], b[1], a[1]]); g.stroke(); } } g.setLineDash([]); if (!pile) for (const d of q.dots) if (!on) { g.beginPath(); g.arc(...d.p, 3.6, 0, 7); g.fillStyle = '#fff'; g.fill(); }
  }
  // corners of the room; a corner behind a piece still shows, because it can still be dragged
  const done = new Set(); for (const w of S.walls) for (const d of w.dots) { const k = d.kind + d.v; if (done.has(k) || !onScreen(d.p, W, H, 14)) continue; done.add(k); const on = sel?.wall === w.i; const hid = !on && S.items.some(q => inside(q.P, ...d.p)); g.globalAlpha = hid ? .5 : 1; knob(g, d.p, hid ? 6 : d.kind === 'corner' ? (on ? 11 : 9) : on ? 9 : 7, on); g.globalAlpha = 1; hot.push({ ...d, r: 26 }); }
  // labels, nearest first, each only where there is room for it
  let named = null; const pick = S.items.find(q => q.it.id !== undefined && q.it.id === sel?.id); if (pick) { for (const d of pick.dots) if (onScreen(d.p, W, H, 14)) { knob(g, d.p, 9, true); hot.unshift({ ...d, r: 24 }); } const X = pick.P.map(p => p[0]), top = Math.min(...pick.P.map(p => p[1])), n = pick.it.name; named = chip(g, (Math.max(0, Math.min(...X)) + Math.min(W, Math.max(...X))) / 2, top - 30, [n.charAt(0).toUpperCase() + n.slice(1)], W, H, { on: true, taken, top: o.top }); sizes(pick); }
  for (const q of [...S.items].reverse()) { const big = q.P.map(p => p), x0 = Math.max(0, Math.min(...big.map(p => p[0]))), x1 = Math.min(W, Math.max(...big.map(p => p[0]))), y0 = Math.max(0, Math.min(...big.map(p => p[1]))), y1 = Math.min(H, Math.max(...big.map(p => p[1]))); if (x1 - x0 < 20 || y1 - y0 < 16) continue; const { it } = q, on = q === pick, pile = it.pile !== undefined;
    hot.push({ kind: 'item', id: it.id, pile: it.pile, P: q.P, dist: q.dist }); const text = [it.name.charAt(0).toUpperCase() + it.name.slice(1), `${Math.round(it.w)} × ${Math.round(it.d)} × ${Math.round(it.h || 30)} in`].filter(Boolean), box = on ? named : chip(g, (x0 + x1) / 2, pile ? (y0 + y1) / 2 : y0 + (y1 - y0) * .42, text, W, H, { taken, top: o.top }) || (chip(g, (x0 + x1) / 2, y0 + (y1 - y0) * .72, text.slice(0, 1), W, H, { taken, top: o.top })); if (box) hot.unshift({ kind: 'name', id: it.id, pile: it.pile, box, two: box[3] - box[1] > 36 }); }
  for (const w of S.walls) { const on = sel?.wall === w.i, l = w.low && clipLine(...w.low, W, H), m = l && lerp(...w.low, l[0]); hot.push({ kind: 'wall', wall: w.i, P: w.P }); let box = null; const t = inches(w.len) + (w.open[0] || w.open[1] ? '?' : ''); /* a wall seen only in part has a guess for its length */ if (m && l[2] - l[1] > .1) box = chip(g, m[0], m[1] - 4, [t], W, H, { on, taken, top: o.top }); if (!box) { const c = clipLine(...[0, 1].map(k => L.at(...w.ends[k], S.H * .8) || [-1e4, -1e4]), W, H); const P = [0, 1].map(k => L.at(...w.ends[k], S.H * .8)); if (c && P[0] && P[1]) { const a = lerp(...P, c[0]); box = chip(g, a[0], a[1], [t], W, H, { on, taken, top: o.top }); } } if (box) hot.unshift({ kind: 'length', wall: w.i, box }); }
  // the ceiling height, once, on the corner of the room that shows best
  { let b = null; for (const w of S.walls) for (const [k, c] of w.ends.entries()) { if (w.open[k]) continue; const p = L.at(...c, 0), q = L.at(...c, S.H), l = p && q && clipLine(p, q, W, H); if (l) { const v = (l[2] - l[1]) * Math.hypot(p[0] - q[0], p[1] - q[1]); if (v > 90 && (!b || v > b.v)) b = { v, wall: w.i, p, q, l }; } }
    if (b) for (const f of [.75, .55, .9, .35]) { const a = lerp(b.p, b.q, b.l[1] + (b.l[2] - b.l[1]) * f), box = chip(g, ...a, [`Ceiling ${inches(S.H)}`], W, H, { taken, top: o.top }); if (box) { hot.unshift({ kind: 'ceiling', wall: b.wall, box }); break; } } }
  function sizes(q) { // width, depth and height of the chosen piece, on its own edges
    const { b, h, S: C, it } = q, turned = it.r % 2, cand = (list, low) => list.filter(e => e[0] && e[1]).map(e => { const c = clipLine(...e, W, H); return c && { e, at: lerp(...e, c[0]), y: (e[0][1] + e[1][1]) / 2, len: Math.hypot(e[0][0] - e[1][0], e[0][1] - e[1][1]) * (c[2] - c[1]) }; }).filter(Boolean).sort((a, b) => (low ? b.y - a.y : b.len - a.len))[0];
    const X = cand([[C[0][0], C[1][0]], [C[3][0], C[2][0]]], true), Y = cand([[C[1][0], C[2][0]], [C[0][0], C[3][0]]].filter((e, k) => k ? q.faces.includes(3) || !q.faces.includes(1) : q.faces.includes(1)), true) || cand([[C[1][1], C[2][1]], [C[0][1], C[3][1]]], true), Z = cand(q.dots.filter(d => d.kind === 'lid').map(d => C[d.v]));
    for (const [c, key] of [[X, turned ? 'd' : 'w'], [Y, turned ? 'w' : 'd'], [Z, 'h']]) { if (!c) continue; g.strokeStyle = INK; g.lineWidth = 3; path(g, c.e, false); g.stroke(); const v = Math.round(it[key] || 30), k = clipLine(...c.e, W, H); let box = null; for (const f of [.5, .3, .7, .12, .88]) if (!box) box = chip(g, ...lerp(...c.e, k[1] + (k[2] - k[1]) * f), [`${{ w: 'W', d: 'D', h: 'H' }[key]} ${v} in`], W, H, { taken, top: o.top }); box ||= chip(g, ...c.at, [`${{ w: 'W', d: 'D', h: 'H' }[key]} ${v} in`], W, H, { top: o.top }); if (box) hot.unshift({ kind: 'size', id: it.id, key, box }); }
  }
  g.restore(); return { hot, S };
}
// What is under the finger. Labels first, then points, then the nearest film.
export function hit(hot, x, y) {
  const b = hot.find(h => h.box && x > h.box[0] - 6 && x < h.box[2] + 6 && y > h.box[1] - 6 && y < h.box[3] + 6); if (b?.two && y > (b.box[1] + b.box[3]) / 2 + 1) { const t = (x - b.box[0]) / (b.box[2] - b.box[0]); return { ...b, key: t < .36 ? 'w' : t < .62 ? 'd' : 'h' }; } if (b) return b; const d = hot.filter(h => h.r).map(h => [Math.hypot(h.p[0] - x, h.p[1] - y), h]).filter(([v, h]) => v < h.r).sort((a, b) => a[0] - b[0])[0]; if (d) return d[1];
  return hot.filter(h => h.P && inside(h.P, x, y)).sort((a, b) => (a.kind === 'wall') - (b.kind === 'wall') || (a.dist || 0) - (b.dist || 0))[0] || null;
}
