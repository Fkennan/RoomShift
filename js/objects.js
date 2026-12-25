// Furniture and floor clutter, worked out on the floor plan from every measured view together.
// Each view says, along many directions: the floor is clear up to here, then a thing of this kind starts (its front),
// and the top of it is at this angle. Many views give each piece's outline; the clear floor around it trims the outline,
// and a piece whose back cannot be seen is grown back to the wall behind it or to the usual depth for its kind.
// Anything the model does not know becomes an "Other piece" of the measured size; low things lying on the floor
// (clothes, bags, toys, boxes) become clutter patches instead of furniture.
import { OBJ, UNKNOWN, GROUPS, CLUTTER_NAME, clutterScore } from './classes.js';
import { CATALOG, make, cat } from './catalog.js';
import { keepIn, rect } from './engine.js';
import { kindFor } from './furniture.js';
import { look } from './live.js';

// Outdoors the same shapes are other things: [catalog type, what it is, name].
const OUTSIDE = { stove: ['other', 'grill', 'Grill'], dining: ['dining', 'table', 'Patio table'], desk: ['dining', 'table', 'Patio table'], coffee: ['coffee', 'lowtable', 'Low patio table'], chair: ['chair', 'seat', 'Patio chair'], armchair: ['armchair', 'seat', 'Lounge chair'],
  couch: ['couch', 'sofa', 'Outdoor sofa'], bed: ['other', 'lounger', 'Lounger'], plant: ['plant', 'planter', 'Planter'], dresser: ['other', 'deckbox', 'Deck box'], wardrobe: ['other', 'deckbox', 'Storage cupboard'], washer: ['other', 'deckbox', 'Deck box'], counter: ['other', 'bar', 'Outdoor counter'] };

const G = 3, NG = GROUPS.length, GI = Object.fromEntries(GROUPS.map((g, i) => [g, i])), RAD = Math.PI / 180, OTHER = GI.other, CLUT = GI.clutter;
const info = k => OBJ[k] || UNKNOWN, med = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const HEIGHT = { fridge: [69, .06], stove: [36, .06], sink: [36, .07], counter: [36, .06], dishwasher: [34, .07], desk: [30, .08], dining: [30, .08], wardrobe: [76, .1], washer: [38, .08] };

export class Things {
  constructor() { this.items = []; this.clutter = []; this.room = null; this.prev = []; this.hts = []; }
  build(fit, full) {
    const f = fit.fit; if (!f) return; const k = f.camH, W = f.W, L = f.L, s = Math.sin(f.th), c = Math.cos(f.th), d = f.d, cuts = f.cuts || [];
    const nx = Math.ceil(W / G), ny = Math.ceil(L / G), N = nx * ny, PX = (x, y) => (x * c - y * s + d[3]) / (d[1] + d[3]) * W, PY = (x, y) => (d[0] - x * s - y * c) / (d[0] + d[2]) * L;
    const cell = (x, y) => x >= 0 && y >= 0 && x < W && y < L ? Math.floor(y / G) * nx + Math.floor(x / G) : -1; // cut-outs included: a piece standing in a corner can look like a missing corner, and is how one is told apart
    const free = new Float32Array(N), occ = new Float32Array(N), vote = new Float32Array(N * NG), last = new Int32Array(N).fill(-1), obs = [];
    this.room = { W, L, cuts };
    fit.frames.forEach((fr, fi) => {
      const [ox, oy] = fr.pos;
      for (const [a1, g0, g1, a0] of fr.free) { // clear floor
        const end = g1 - G / k * .6, n = Math.ceil((end - g0) * k / (G * .7)); if (n < 1) continue;
        for (let t = 0; t <= n; t++) { const g = g0 + (end - g0) * t / n, a = a0 + (a1 - a0) * t / n, wx = ox + g * Math.sin(a), wy = oy + g * Math.cos(a), i = cell(PX(wx, wy), PY(wx, wy)); if (i >= 0 && last[i] !== fi) { last[i] = fi; free[i]++; } }
      }
      for (const o of fr.obs) { // the front of a thing, and roughly how deep it goes
        const I = info(o.k), gr = GI[I.group] ?? OTHER, hc = I.h / k, C = CATALOG[I.type] || CATALOG.other; if (I.group === 'skip') continue; let near, far;
        if ((o.hid || o.cut) && !o.g && I.group !== 'clutter' && I.group !== 'tv') { // foot not seen: its top edge and usual height say where it is
          if (o.eT === null) continue;
          if (o.eT < -2 * RAD && hc < .78) { far = (1 - hc) / Math.tan(-o.eT); near = far - C.d * .8 / k; } // a low piece: the top's far edge
          else if (o.eT > 2 * RAD && hc > 1.22) { near = (hc - 1) / Math.tan(o.eT); far = near + C.d * .6 / k; } // a tall piece: the front's top
          else continue;
          if (o.hid) near = Math.max(near, o.front + 4 / k); if (o.cut && o.gB) { near = Math.min(near, o.gB); far = Math.max(far, near + 2 / k); } if (!(far > near) || far > 9 || near < .15) continue;
          const n = Math.max(1, Math.ceil((far - near) * k / (G * .7))), sa = Math.sin(o.az), ca = Math.cos(o.az); let i0 = -1;
          for (let t = 0; t <= n; t++) { const g = near + (far - near) * t / n, i = cell(PX(ox + g * sa, oy + g * ca), PY(ox + g * sa, oy + g * ca)); if (i < 0) continue; if (i0 < 0) i0 = i; occ[i] += .35; vote[i * NG + gr] += .35; }
          if (i0 >= 0) obs.push({ o, fr, I, gr, near, far, i0, vx: sa, vy: ca }); continue;
        }
        if (I.solid) { if (!o.g && !(I.group === 'clutter' && o.far && o.eB < -3 * RAD)) continue; near = o.g || (1 - hc / 2) / Math.tan(-o.eB); // low clutter running off the bottom of the view still shows where it ends
          far = o.eT !== null && o.eT < -2 * RAD && hc < .92 ? (1 - hc) / Math.tan(-o.eT) : near + C.d * .4 / k; }
        else { const ha = Math.max(.05, hc - 5 / k); near = o.eB < -3 * RAD ? (1 - ha) / Math.tan(-o.eB) : 0; if (o.g) { const top = o.eT !== null ? 1 + o.g * Math.tan(o.eT) : hc; near = !near || top > hc * .6 && top < hc * 1.6 ? o.g : Math.min(near, o.g); } if (!near) continue; far = o.eT !== null && o.eT < -2 * RAD && hc < .92 ? (1 - hc) / Math.tan(-o.eT) : near + C.d * .5 / k; }
        if (o.far) far = Math.min(far, o.far); if (near > 9) continue;
        const most = (I.group === 'clutter' ? 40 : 1.2 * Math.max(C.w, C.d)) / k; far = Math.max(near + 2 / k, Math.min(far, near + most));
        const n = Math.max(1, Math.ceil((far - near) * k / (G * .7))), sa = Math.sin(o.az), ca = Math.cos(o.az); let i0 = -1;
        for (let t = 0; t <= n; t++) { const g = near + (far - near) * t / n, i = cell(PX(ox + g * sa, oy + g * ca), PY(ox + g * sa, oy + g * ca)); if (i < 0) continue; if (i0 < 0) i0 = i; const w = t ? .45 : 1; occ[i] += w; vote[i * NG + gr] += w; }
        if (i0 >= 0) obs.push({ o, fr, I, gr, near, far, i0, vx: sa, vy: ca });
      }
    });
    // occupied: hit by things more than the floor there was seen clear
    const grp = new Int8Array(N).fill(-1);
    for (let i = 0; i < N; i++) if (occ[i] >= 1 && occ[i] > .6 * free[i]) { let b = 0; for (let g = 1; g < NG; g++) if (vote[i * NG + g] > vote[i * NG + b]) b = g; grp[i] = b; }
    // pieces: touching occupied cells of the same kind (clutter may have small gaps)
    const comp = new Int32Array(N).fill(-1), parts = [];
    for (let i = 0; i < N; i++) {
      if (grp[i] < 0 || comp[i] >= 0) continue; const g0 = grp[i], id = parts.length, cells = [i], R = g0 === CLUT ? 2 : 1; comp[i] = id;
      for (let h = 0; h < cells.length; h++) { const j = cells[h], x = j % nx, y = (j - x) / nx; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= nx || Y >= ny) continue; const q = Y * nx + X, gq = grp[q]; if (gq < 0 || comp[q] >= 0) continue; if (gq === g0 || gq === OTHER || (g0 === OTHER && gq !== CLUT)) { comp[q] = id; cells.push(q); } } }
      parts.push({ cells, obs: [] });
    }
    for (const b of obs) { const id = comp[b.i0]; if (id >= 0) parts[id].obs.push(b); }
    const items = [], clutter = [], need = full ? 3 : 2.5, isFree = i => free[i] >= 1 && free[i] >= occ[i] * .8;
    for (const p of parts) {
      let wt = 0; const gw = new Float32Array(NG), kinds = new Map(); for (const i of p.cells) for (let g = 0; g < NG; g++) { gw[g] += vote[i * NG + g]; wt += vote[i * NG + g]; }
        if (wt < need || p.obs.length < 3 || new Set(p.obs.map(b => b.fr)).size < (full ? 3 : 2)) continue; let main = 0; for (let g = 1; g < NG; g++) if (gw[g] > gw[main]) main = g; if (main === OTHER) { let b = -1; for (let g = 0; g < NG; g++) if (g !== OTHER && (b < 0 || gw[g] > gw[b])) b = g; if (gw[b] > .3 * wt) main = b; }
      for (const b of p.obs) if (b.gr === main || main === OTHER) kinds.set(b.o.k, (kinds.get(b.o.k) || 0) + 1); const k0 = [...kinds].sort((a, b) => b[1] - a[1])[0]?.[0]; let I = k0 !== undefined ? info(k0) : UNKNOWN;
      const xs = p.cells.map(i => (i % nx) * G), ys = p.cells.map(i => Math.floor(i / nx) * G), cut = (a, q) => { const s2 = [...a].sort((u, v) => u - v); return s2[Math.min(s2.length - 1, Math.max(0, Math.round(q * (s2.length - 1))))]; };
      const tr = p.cells.length > 14 ? .04 : 0; let x0 = cut(xs, tr), x1 = cut(xs, 1 - tr) + G, y0 = cut(ys, tr), y1 = cut(ys, 1 - tr) + G;
      let vx = 0, vy = 0; for (const b of p.obs) { vx += PX(b.fr.pos[0] + b.vx, b.fr.pos[1] + b.vy) - PX(...b.fr.pos); vy += PY(b.fr.pos[0] + b.vx, b.fr.pos[1] + b.vy) - PY(...b.fr.pos); }
      const low = main === CLUT, C = CATALOG[I.type] || CATALOG.other, along = Math.abs(vx) > Math.abs(vy) ? 'x' : 'y', backDir = along === 'x' ? (vx > 0 ? 1 : 3) : (vy > 0 ? 2 : 0);
      if (!low) { // grow sides that were never seen clear: the back to the wall or the usual depth, the ends to the usual width
        const span = (a0, a1, b0, b1, vert) => { let n = 0, fr = 0; for (let a = a0; a < a1; a += G) { const i = vert ? cell(b0 + 1, a + 1) : cell(a + 1, b0 + 1); if (i < 0) return -1; n++; if (isFree(i)) fr++; } return n ? fr / n : -1; };
        const acr = along === 'x' ? y1 - y0 : x1 - x0, side = Math.abs(acr - C.d) < Math.abs(acr - C.w), deep = side ? C.w * 1.15 : C.d * 1.2, wide = Math.max(C.w, C.d) * 1.15; // seen end-on, a piece's length runs away from you
        for (const dir of [0, 1, 2, 3]) {
          const back = dir === backDir, cap = back ? deep : wide; let grown = 0;
          for (let step = 0; step < 40; step++) {
            const sz = dir % 2 ? x1 - x0 : y1 - y0; if (sz >= cap * (back ? 1.3 : 1)) break; const lay = dir === 0 ? span(x0, x1, y0 - G, 0, false) : dir === 2 ? span(x0, x1, y1, 0, false) : dir === 1 ? span(y0, y1, x1, 0, true) : span(y0, y1, x0 - G, 0, true);
            if (lay < 0 || lay > .3) break; // reached the room's edge, or floor seen clear
            if (sz >= (back ? deep : cap)) { const toWall = [y0, W - x1, L - y1, x0][dir]; if (!back || toWall > 12) break; } // close to a wall: it stands against it
            if (dir === 0) y0 -= G; else if (dir === 2) y1 += G; else if (dir === 1) x1 += G; else x0 -= G; grown++;
          }
          const gap = [y0, W - x1, L - y1, x0][dir]; if (gap < 7 && (back || grown)) { if (dir === 0) y0 = 0; else if (dir === 2) y1 = L; else if (dir === 1) x1 = W; else x0 = 0; }
        }
        // deeper than its kind ever is, and not against a wall behind: trim the back
        const a = along === 'x' ? x1 - x0 : y1 - y0, lim = deep * 1.1, gb = [y0, W - x1, L - y1, x0][backDir];
        if (a > lim && gb > 2) { const cutBy = a - lim; if (backDir === 0) y0 += cutBy; else if (backDir === 2) y1 -= cutBy; else if (backDir === 1) x1 -= cutBy; else x0 += cutBy; }
      }
      // height: tops above eye level are the front's top; lower tops are the far top edge, where the ray leaves the outline
      const hs = [], hf = [];
      for (const b of p.obs) {
        const { o } = b; if (o.eT === null || b.gr !== main && main !== OTHER) continue;
        if (o.eT > 2 * RAD && o.g) { hs.push(1 + o.g * Math.tan(o.eT)); continue; }
        if (o.eT < -2 * RAD) { const t = exit(b, PX, PY, x0, y0, x1, y1); if (t > b.near) hf.push(1 + t * Math.tan(o.eT)); }
      }
      const hAll = hs.concat(hf), hRaw = hAll.length >= 2 ? Math.max(2, Math.min(96, med(hAll) * k)) : null; let h = hRaw ?? I.h; h = Math.round(Math.max(I.h * .45, Math.min(I.h * 1.8, Math.max(3, Math.min(96, h)))));
      // clutter or furniture: the label counts, but so do height, size, shape and distance from the walls
      const bw = x1 - x0, bd = y1 - y0, cs = clutterScore({ group: GROUPS[main], frac: gw[CLUT] / wt, h: hRaw, big: Math.max(bw, bd), sm: Math.min(bw, bd), fill: Math.min(1, p.cells.length * G * G / Math.max(1, bw * bd)), gap: Math.min(y0, W - x1, L - y1, x0), k0 });
      if (cs > 0 && (wt >= (full ? 3 : 2.5) && p.cells.length >= 3)) { if (Math.min(bw, bd) >= 5) clutter.push({ kind: I.type, x0, y0, x1, y1, area: p.cells.length * G * G, h: Math.round(Math.max(2, Math.min(hRaw ?? 6, 30))) }); continue; }
      if (cs > 0) continue; if (low) { I = UNKNOWN; h = Math.round(Math.max(8, hRaw ?? 24)); }
      const t = typeOf(I, k0, x1 - x0, y1 - y0, h, low ? OTHER : main); if (!t) continue;
      // which way it faces: back to the nearest wall when one is close, otherwise away from where it was seen from
      const gaps = [y0, W - x1, L - y1, x0], wall = gaps.indexOf(Math.min(...gaps)), r = gaps[wall] < 14 ? wall : backDir, w = r % 2 ? y1 - y0 : x1 - x0, dd = r % 2 ? x1 - x0 : y1 - y0;
      const kind = kindFor(t, x1 - x0, y1 - y0, h), it = make(kind || t, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.round(Math.max(8, w)), d: Math.round(Math.max(6, dd)), h, r });
      it.k0 = k0; it.fire = k0 === 49; it.n = p.obs.length; it.hs = hs.length >= 2 ? med(hs) : null; it.hf = hf.length >= 2 ? med(hf) : null; it.atWall = gaps[r] < 2; items.push(it);
    }
    // pieces of one kind that overlap or nearly touch are one piece seen in parts
    for (let again = true; again;) { again = false; for (let a = 0; a < items.length && !again; a++) for (let b = a + 1; b < items.length && !again; b++) {
      const A = items[a], B = items[b], ra = box(A), rb = box(B), gap = Math.max(ra.x0 - rb.x1, rb.x0 - ra.x1, ra.y0 - rb.y1, rb.y0 - ra.y1), ov = Math.max(0, Math.min(ra.x1, rb.x1) - Math.max(ra.x0, rb.x0)) * Math.max(0, Math.min(ra.y1, rb.y1) - Math.max(ra.y0, rb.y0));
      const same = groupOf(A.type) === groupOf(B.type), U = { x0: Math.min(ra.x0, rb.x0), y0: Math.min(ra.y0, rb.y0), x1: Math.max(ra.x1, rb.x1), y1: Math.max(ra.y1, rb.y1) }, C = CATALOG[A.n >= B.n ? A.type : B.type], big = Math.max(C.w, C.d) * 1.35;
      if ((same && gap < 7 && Math.max(U.x1 - U.x0, U.y1 - U.y0) <= big) || (ov > .5 * Math.min(area(ra), area(rb)) && (same || A.type === 'other' || B.type === 'other'))) {
        const K = A.n >= B.n ? A : B, r = K.r, w = r % 2 ? U.y1 - U.y0 : U.x1 - U.x0, d = r % 2 ? U.x1 - U.x0 : U.y1 - U.y0;
        Object.assign(K, { x: (U.x0 + U.x1) / 2, y: (U.y0 + U.y1) / 2, w: Math.round(w), d: Math.round(d), n: A.n + B.n, hs: K.hs ?? (K === A ? B : A).hs, hf: K.hf ?? (K === A ? B : A).hf });
        if (groupOf(K.type) === 'sofa') K.type = Math.max(w, d) > 50 ? 'couch' : 'armchair'; items.splice(items.indexOf(K === A ? B : A), 1); again = true;
      } } }
    for (const it of items) { const o = this.prev.find(q => q.type === it.type && Math.hypot(q.x - it.x, q.y - it.y) < 30); if (o) { it.id = o.id; this.prev = this.prev.filter(q => q !== o); } }
    this.items = items.sort((a, b) => b.n - a.n).slice(0, full ? 24 : 16); this.prev = this.items.map(i => ({ id: i.id, type: i.type, x: i.x, y: i.y })); this.clutter = merge(clutter).filter(q => !this.items.some(i => { const r = rect(i), cx = (q.x0 + q.x1) / 2, cy = (q.y0 + q.y1) / 2; return cx > r.x0 - 2 && cx < r.x1 + 2 && cy > r.y0 - 2 && cy < r.y1 + 2; })); // bedding on a bed, clothes on a chair: not floor clutter
    const more = lying(fit.frames, k, PX, PY, W, L, full, this.items.map(rect)).filter(q => this.clutter.reduce((s, o) => s + Math.max(0, Math.min(q.x1, o.x1) - Math.max(q.x0, o.x0)) * Math.max(0, Math.min(q.y1, o.y1) - Math.max(q.y0, o.y0)), 0) < .4 * (q.x1 - q.x0) * (q.y1 - q.y0));
    this.clutter = this.clutter.concat(more.sort((a, b) => b.area - a.area)).slice(0, 20);
    this.hts = this.items.filter(i => HEIGHT[i.type]).flatMap(i => { const [inch, sd] = HEIGHT[i.type], v = i.hs && inch > 50 ? i.hs : i.atWall && i.hf && ['counter', 'sink', 'stove', 'dishwasher'].includes(i.type) ? i.hf : 0; return v ? [[v, inch, sd]] : []; });
  }
  heights() { return this.hts; }
  result() {
    const items = this.items.map(({ n, hs, hf, atWall, k0, ...i }) => ({ ...i, locked: !!CATALOG[i.type].fixed })), room = this.room || { W: 144, L: 132, cuts: [] };
    const kitchen = items.some(i => ['fridge', 'stove', 'dishwasher'].includes(i.type));
    for (const i of items) { const to = kitchen && { desk: 'dining', shelf: 'counter', dresser: 'counter' }[i.type]; if (to) { Object.assign(i, { type: to, locked: !!CATALOG[to].fixed }); keepIn(room, i); } const k = kindFor(i.type, i.w, i.d, i.h); if (k) i.kind = k; else delete i.kind; i.name = cat(i).label; }
    for (const i of items) if (['chair', 'stool', 'coffee'].includes(i.type)) { // seats face their table, a coffee table faces away from its couch
      const to = items.filter(o => (i.type === 'coffee' ? ['couch'] : ['desk', 'dining', 'counter', 'cart']).includes(o.type)).map(o => [Math.hypot(o.x - i.x, o.y - i.y), o]).sort((a, b) => a[0] - b[0])[0];
      if (to && to[0] < 60) i.r = i.type === 'coffee' ? to[1].r : Math.abs(to[1].x - i.x) > Math.abs(to[1].y - i.y) ? (to[1].x > i.x ? 3 : 1) : (to[1].y > i.y ? 0 : 2);
      if (i.r % 2) [i.w, i.d] = [Math.max(i.w, i.d), Math.min(i.w, i.d)]; keepIn(room, i);
    }
    if (this.outdoor) for (const i of items) {
      const [type, what, name] = i.fire ? ['other', 'firepit', 'Fire pit'] : OUTSIDE[i.type] || [i.type, null, null]; if (!what) continue;
      Object.assign(i, { type, outdoor: what, name, locked: false }); delete i.kind; keepIn(room, i);
    }
    for (const i of items) delete i.fire;
    const n = {}, c = {}; for (const i of items) n[i.type] = (n[i.type] || 0) + 1; for (const i of items) if (n[i.type] > 1) i.name += ' ' + (c[i.type] = (c[i.type] || 0) + 1);
    const small = {}, clutter = this.clutter.map(q => ({ ...q, name: CLUTTER_NAME[q.kind] || CLUTTER_NAME.other }));
    for (const q of clutter) { const s = small['floor ' + q.name] ||= { label: q.name, group: 'floor', area: 0, n: 0 }; s.n++; s.area += q.area / 144; }
    return { items, small, clutter };
  }
}
const box = i => { const hw = (i.r % 2 ? i.d : i.w) / 2, hd = (i.r % 2 ? i.w : i.d) / 2; return { x0: i.x - hw, y0: i.y - hd, x1: i.x + hw, y1: i.y + hd }; }, area = r => (r.x1 - r.x0) * (r.y1 - r.y0);
const GROUP_OF = { bed: 'bed', nightstand: 'storage', dresser: 'storage', wardrobe: 'storage', shelf: 'storage', desk: 'table', dining: 'table', coffee: 'table', side: 'table', chair: 'seat', stool: 'seat', bench: 'seat', armchair: 'sofa', couch: 'sofa', counter: 'counter', sink: 'counter', cart: 'counter', fridge: 'appliance', stove: 'appliance', dishwasher: 'appliance', washer: 'appliance', toilet: 'bath', tub: 'bath', tv: 'tv' }, groupOf = t => GROUP_OF[t] || t;
// Distance along a view's ray at which it leaves a rectangle on the plan (in phone heights), or 0.
function exit(b, PX, PY, x0, y0, x1, y1) {
  const [ox, oy] = b.fr.pos, a = PX(ox, oy), e = PY(ox, oy), u = PX(ox + b.vx, oy + b.vy) - a, v = PY(ox + b.vx, oy + b.vy) - e; // inches per phone height along the ray
  const tx = [(x0 - a) / (u || 1e-9), (x1 - a) / (u || 1e-9)].sort((p, q) => p - q), ty = [(y0 - e) / (v || 1e-9), (y1 - e) / (v || 1e-9)].sort((p, q) => p - q), t0 = Math.max(tx[0], ty[0]), t1 = Math.min(tx[1], ty[1]);
  return t1 > t0 && t1 > 0 ? t1 : 0;
}
// Kinds the model mixes up share a group; the measured size and height pick the kind within the group.
function typeOf(I, k0, sx, sy, h, main) {
  const big = Math.max(sx, sy), small = Math.min(sx, sy), g = GROUPS[main];
  if (g === 'bed') return small < 26 && big < 40 ? 'nightstand' : 'bed';
  // a low bookcase is as tall as a dresser: when the model says bookcase or shelf, believe it
  if (g === 'storage') return h <= 54 && (k0 === 62 || k0 === 24) && big >= 22 ? 'shelf' : h > 54 ? (k0 === 62 || k0 === 24 ? 'shelf' : big > 60 && small < 16 ? 'shelf' : 'wardrobe') : big < 28 ? 'nightstand' : big > 70 && small > 50 ? 'bed' : 'dresser';
  if (g === 'table') return h < 22 ? (big < 26 ? 'side' : 'coffee') : k0 === 33 ? 'desk' : big < 26 ? 'side' : 'dining';
  if (g === 'counter') return k0 === 47 ? 'sink' : k0 === 73 && big < 50 ? 'cart' : 'counter';
  if (g === 'seat') return k0 === 69 || big > 36 ? 'bench' : k0 === 110 || k0 === 97 || h < 28 ? 'stool' : 'chair';
  if (g === 'sofa') return big > 50 ? 'couch' : 'armchair';
  if (g === 'appliance') return ({ 50: 'fridge', 71: 'stove', 118: 'stove', 129: 'dishwasher', 107: 'washer' })[k0] || (h > 55 ? 'fridge' : 'stove');
  if (g === 'bath') return k0 === 65 ? 'toilet' : 'tub';
  if (g === 'tv') return 'tv';
  if (g === 'fixed') return k0 === 146 ? 'radiator' : 'other';
  if (g === 'plant') return 'plant'; if (g === 'lamp') return 'lamp'; if (g === 'small') return big > 30 ? 'other' : 'bin';
  if (g === 'clutter') return null;
  return CATALOG[I.type] ? I.type : 'other';
}
// A very messy floor hides itself: the piles run into each other and only the nearest front shows where they meet the
// floor. So every spot labelled as a loose thing that rests on the floor (nothing but loose things between it and
// floor or the foot of the picture, so not a cushion on a couch) is also put straight down onto the plan, as something
// a few inches high.
function lying(frames, camH, PX, PY, W, L, full, pieces) {
  const nx = Math.ceil(W / 6), ny = Math.ceil(L / 6), seen = new Float32Array(nx * ny), floor = new Float32Array(nx * ny), kinds = new Array(nx * ny);
  for (const fr of frames) {
    const g = fr.g; if (!g || fr.noisy) continue; const { gw, gh, cls } = g, hit = new Set(), clear = new Set();
    for (let x = 0; x < gw; x++) {
      let rests = true;
      for (let y = gh - 1; y >= 0; y--) {
        const k = cls[y * gw + x], isFloor = k === 3 || k === 28, I = OBJ[k], loose = I?.group === 'clutter';
        if (isFloor) rests = true; else if (!loose) rests = false;
        if (!rests || (y & 1) || (!isFloor && !loose)) continue;
        const l = look(fr.pose, 0, (x + .5) * fr.W / gw, (y + .5) * fr.H / gh, fr.W, fr.H); if (!(l.el < -.2)) continue;
        const d = (1 - (loose ? 3 / camH : 0)) / Math.tan(-l.el); if (d > 4) continue;
        const wx = fr.pos[0] + d * Math.sin(l.az), wy = fr.pos[1] + d * Math.cos(l.az), px = PX(wx, wy), py = PY(wx, wy); if (px < 0 || py < 0 || px >= W || py >= L) continue;
        const i = Math.floor(py / 6) * nx + Math.floor(px / 6); (loose ? hit : clear).add(i); if (loose) kinds[i] = I.type;
      }
    }
    for (const i of hit) seen[i]++; for (const i of clear) floor[i]++;
  }
  const inPiece = i => { const x = (i % nx) * 6 + 3, y = Math.floor(i / nx) * 6 + 3; return pieces.some(r => x > r.x0 - 3 && x < r.x1 + 3 && y > r.y0 - 3 && y < r.y1 + 3); };
  const on = i => seen[i] >= (full ? 3 : 2) && seen[i] > floor[i] * .7 && !inPiece(i), tile = i => Math.floor((i % nx) / 8) + ',' + Math.floor(Math.floor(i / nx) / 8), done = new Uint8Array(nx * ny), out = [];
  for (let i = 0; i < nx * ny; i++) {
    if (done[i] || !on(i)) continue; const q = [i]; done[i] = 1;
    for (let h = 0; h < q.length; h++) { const j = q[h], x = j % nx; for (const t of [x > 0 ? j - 1 : -1, x < nx - 1 ? j + 1 : -1, j - nx, j + nx]) if (t >= 0 && t < nx * ny && !done[t] && on(t) && tile(t) === tile(i)) { done[t] = 1; q.push(t); } }
    if (q.length < 2) continue; const xs = q.map(j => (j % nx) * 6), ys = q.map(j => Math.floor(j / nx) * 6), count = new Map(); for (const j of q) count.set(kinds[j], (count.get(kinds[j]) || 0) + 1);
    out.push({ kind: [...count].sort((a, b) => b[1] - a[1])[0][0], x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs) + 6, y1: Math.max(...ys) + 6, area: q.length * 36, h: 4 });
  }
  return out;
}
// Clutter patches close together are one patch.
function merge(a) {
  const out = []; for (const q of a.sort((p, r) => r.area - p.area)) { const o = out.find(p => q.x0 < p.x1 + 12 && q.x1 > p.x0 - 12 && q.y0 < p.y1 + 12 && q.y1 > p.y0 - 12); if (o) { o.x0 = Math.min(o.x0, q.x0); o.y0 = Math.min(o.y0, q.y0); o.x1 = Math.max(o.x1, q.x1); o.y1 = Math.max(o.y1, q.y1); o.area += q.area; } else out.push({ ...q }); }
  return out.filter(q => q.area >= 54).slice(0, 12);
}
