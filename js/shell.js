// The 3D front of the app: a shelf built into a wall of the room you scanned. Books, a newspaper, a paint fan and a camera
// stand on it and open the app's pages; the camera pulls back to show the whole room, built from the saved plan.
// All lighting was worked out beforehand (assets/3d), so the phone only has to draw. One scene unit is one metre.
import * as T from '../vendor/three/three.js';
import { CATALOG } from './catalog.js';
const V = (x, y, z) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => clamp((t - a) / (b - a)), ease = t => t * t * t * (t * (t * 6 - 15) + 10), out = t => 1 - Math.pow(1 - t, 3);
const D2R = Math.PI / 180, IN = .0254, INK = '#1d2b33', SOFT = '#50616a', SERIF = '"Libre Caslon Text", Georgia, serif', SANS = '"Hanken Grotesk", system-ui, sans-serif', WALL_H = 2.7;
const hex = h => { const n = parseInt(h.slice(1), 16); return V((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); };
const lum = h => hex(h).dot(V(.3, .59, .11));
export const BASE = '#a3c0cf';

// A spring with no bounce: it can be grabbed, reversed or sent elsewhere at any moment.
export class Spring {
  constructor(x = 0, k = 5) { this.x = x; this.v = 0; this.to = x; this.k = k; this.held = false; }
  step(dt) { if (this.held || this.x === this.to) return; const w = this.k, d = this.x - this.to, e = Math.exp(-w * dt), t = (this.v + w * d) * dt; this.v = (this.v - w * t) * e; this.x = this.to + (d + t) * e; if (Math.abs(this.x - this.to) < 4e-5 && Math.abs(this.v) < 4e-4) { this.x = this.to; this.v = 0; } }
  set(x) { this.x = this.to = x; this.v = 0; }
}

/* ---------- plan geometry (inches, no drawing) ---------- */
// The outline of a room as one ring of points: its polygon, or its rectangle with the cut-out corners taken off.
export function ringOf(r) {
  if (r.poly?.length > 2) return r.poly.map(p => [p[0], p[1]]);
  const cuts = (r.cuts || []).filter(c => !c.auto), box = [[0, 0], [r.W, 0], [r.W, r.L], [0, r.L]]; if (!cuts.length) return box;
  const u = (a, max) => [...new Set([0, max, ...a.map(v => clamp(v, 0, max))])].sort((p, q) => p - q), xs = u(cuts.flatMap(c => [c.x0, c.x1]), r.W), ys = u(cuts.flatMap(c => [c.y0, c.y1]), r.L);
  const inn = (i, j) => { if (i < 0 || j < 0 || i >= xs.length - 1 || j >= ys.length - 1) return false; const x = (xs[i] + xs[i + 1]) / 2, y = (ys[j] + ys[j + 1]) / 2; return !cuts.some(c => x > c.x0 && x < c.x1 && y > c.y0 && y < c.y1); };
  const next = new Map(), put = (a, b) => { const k = a.join(); next.has(k) ? next.get(k).push(b) : next.set(k, [b]); };
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) { if (!inn(i, j)) continue; const a = [xs[i], ys[j]], b = [xs[i + 1], ys[j]], c = [xs[i + 1], ys[j + 1]], d = [xs[i], ys[j + 1]];
    if (!inn(i, j - 1)) put(a, b); if (!inn(i + 1, j)) put(b, c); if (!inn(i, j + 1)) put(c, d); if (!inn(i - 1, j)) put(d, a); }
  let best = [];
  while (next.size) { const start = next.keys().next().value, ring = []; let k = start; for (let n = 0; n < 400; n++) { const l = next.get(k); if (!l) break; const p = l.pop(); if (!l.length) next.delete(k); ring.push(k.split(',').map(Number)); k = p.join(); if (k === start) break; } if (area(ring) > area(best)) best = ring; }
  const n = best.length, keep = best.filter((p, i) => { const a = best[(i + n - 1) % n], b = best[(i + 1) % n]; return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-6; }); return keep.length > 2 ? keep : box;
}
const area = p => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return Math.abs(a) / 2; };
export function edgesOf(r) {
  const p = ringOf(r); let s = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; s += p[i][0] * q[1] - q[0] * p[i][1]; } const k = s > 0 ? 1 : -1;
  return p.map((a, i) => { const b = p[(i + 1) % p.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { a, b, len, n: [-(b[1] - a[1]) / len * k, (b[0] - a[0]) / len * k] }; }).filter(e => e.len > 1);
}
// Where doors and windows are: the point on the wall, and which edge that is.
export function openingsOf(r, E = edgesOf(r)) {
  const f = (o, kind) => { const [x, y] = o.at ? [o.at.x, o.at.y] : [[o.pos, 0], [r.W, o.pos], [o.pos, r.L], [0, o.pos]][o.wall] || [0, 0]; let best = null, bd = 1e9;
    E.forEach((e, i) => { const ux = (e.b[0] - e.a[0]) / e.len, uy = (e.b[1] - e.a[1]) / e.len, t = clamp((x - e.a[0]) * ux + (y - e.a[1]) * uy, 0, e.len), d = Math.hypot(e.a[0] + ux * t - x, e.a[1] + uy * t - y); if (d < bd) { bd = d; best = { kind, edge: i, t, width: Math.min(o.width || 32, e.len) }; } }); return best; };
  return [...(r.doors || []).map(o => f(o, 'door')), ...(r.windows || []).map(o => f(o, 'window'))].filter(Boolean);
}
// The stretch of wall the shelf is built into: long enough, no door or window in it, and not behind a tall piece.
export function shelfSite(r) {
  const E = edgesOf(r), O = openingsOf(r, E), HALF = 25; let best = null;
  const side = e => (Math.abs(e.n[1]) >= Math.abs(e.n[0]) ? (e.n[1] > 0 ? 0 : 2) : e.n[0] > 0 ? 3 : 1);
  E.forEach((e, i) => { const ux = (e.b[0] - e.a[0]) / e.len, uy = (e.b[1] - e.a[1]) / e.len, room = e.len - HALF * 2, N = Math.max(1, Math.round(Math.max(0, room) / 6));
    for (let s = 0; s <= N; s++) { const t = room > 0 ? HALF + room * s / N : e.len / 2; let c = room < 0 ? -room * 4 : 0;
      for (const o of O) if (o.edge === i) c += Math.max(0, HALF + o.width / 2 + 3 - Math.abs(o.t - t)) * 6;
      for (const it of r.items || []) { const dx = it.x - e.a[0], dy = it.y - e.a[1], along = dx * ux + dy * uy, off = dx * e.n[0] + dy * e.n[1], big = Math.max(it.w, it.d) / 2, tall = it.h || 30; if (off > 40 || tall < 40) continue; c += Math.max(0, HALF + big - Math.abs(along - t)) * (tall > 55 ? 2.5 : .8); }
      const kind = (r.edges || []).find(q => q.side === side(e))?.kind; if (r.outdoor && kind !== 'house') c += 60;
      c += side(e) * 1.5 + Math.abs(t / e.len - .3) * 4 - Math.min(e.len, 200) * .03; if (!best || c < best.c) best = { c, edge: i, t }; } });
  const e = E[best.edge], k = best.t / e.len; return { ...best, x: mix(e.a[0], e.b[0], k), y: mix(e.a[1], e.b[1], k), n: e.n, turn: Math.atan2(-e.n[0], e.n[1]) };
}
export const feetIn = v => { v = Math.round(v); return `${Math.floor(v / 12)} ft${v % 12 ? ` ${v % 12} in` : ''}`; };

/* ---------- files ---------- */
const dec = (s, A) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new A(u.buffer); };
async function pack(url) { const r = await fetch(url); if (!r.ok) throw new Error(`${url} ${r.status}`); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json(); }
const geo = d => { const q = dec(d.p, Uint16Array), U = dec(d.uv, Uint16Array), N = dec(d.nm, Int8Array), n = d.n, P = new Float32Array(n * 3), Q = new Float32Array(n * 2), W = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const j = i * 3; P[j] = d.lo[0] + q[j] / 65535 * d.rg[0]; P[j + 1] = d.lo[2] + q[j + 2] / 65535 * d.rg[2]; P[j + 2] = -(d.lo[1] + q[j + 1] / 65535 * d.rg[1]); Q[i * 2] = U[i * 2] / 65535; Q[i * 2 + 1] = U[i * 2 + 1] / 65535; W[j] = N[j] / 127; W[j + 1] = N[j + 2] / 127; W[j + 2] = -N[j + 1] / 127; }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('uv', new T.BufferAttribute(Q, 2)); g.setAttribute('normal', new T.BufferAttribute(W, 3)); g.setIndex(new T.BufferAttribute(dec(d.i, d.w === 2 ? Uint16Array : Uint32Array), 1)); return g; };

const VS = `varying vec2 vU;varying vec3 vW;varying vec3 vN;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`;
const COMMON = `uniform float uDim,uWave;uniform vec3 uA,uB,uHit;
vec3 finish(vec3 c){float g=dot(c,vec3(.3,.59,.11));return mix(c,vec3(g),uDim*.12)*mix(vec3(1.),vec3(.5,.56,.62),uDim);}
vec3 painted(vec3 s,vec3 w){float d=distance(w,uHit),an=atan(w.y-uHit.y,w.x-uHit.x);float e=.05*sin(an*5.+d*3.)+.03*sin(an*11.);vec3 r=mix(uB,uA,smoothstep(uWave-.05,uWave+.03,d+e*min(uWave,1.)))*s;float over=max(0.,max(r.r,max(r.g,r.b))-.93);return mix(min(r,vec3(.985)),vec3(.985),clamp(over*1.2,0.,.6));}`;

// which model stands in for each kind of piece, and how far the model has to be turned to put its back to the wall
const MODEL = { nightstand: 'night', armchair: 'arm' }, PRE = { desk: -Math.PI / 2, chair: Math.PI / 2 };
export const MODELS = ['bed', 'night', 'dresser', 'wardrobe', 'shelf', 'desk', 'chair', 'arm', 'couch', 'coffee', 'side', 'dining', 'stool', 'bench', 'tv', 'fridge', 'stove', 'sink', 'dishwasher', 'counter', 'cart', 'washer', 'toilet', 'tub', 'radiator', 'piano', 'treadmill', 'bike', 'bin', 'box', 'plant', 'lamp', 'other'];
export const modelFor = t => { const m = MODEL[t] || t; return MODELS.includes(m) ? m : 'other'; };
const FOOT = { bed: [5.2, 7], night: [1.6, 1.5], desk: [2.1, 4.3], chair: [1.8, 1.8], arm: [2.8, 2.8], plant: [3, 3], shirt: [2.8, 2.8], shirt2: [2.8, 2.8], dresser: [4.6, 1.8], wardrobe: [3.6, 2.2], shelf: [2.8, 1.1], couch: [6.8, 3.1], coffee: [3.8, 2], side: [1.6, 1.6], dining: [4.1, 2.8], stool: [1.5, 1.5], bench: [3.8, 1.5], tv: [4.6, 1.5], fridge: [2.9, 2.8], stove: [2.6, 2.5], sink: [3.1, 2.4], dishwasher: [2.1, 2.4], counter: [4.1, 2.4], cart: [3.1, 1.6], washer: [2.4, 2.7], toilet: [1.7, 2.5], tub: [5.1, 2.7], radiator: [3.1, .8], piano: [5, 2.2], treadmill: [2.9, 6], bike: [5.7, 1.8], bin: [1.2, 1.2], box: [1.8, 1.4], lamp: [1.1, 1.1], other: [2.1, 1.7] };

// base: where assets/3d is. data: { books: [{ name, pages }], news: [], styles: [] }. on: callbacks to the app.
export async function mount(canvas, base, data, on = {}) {
  const still = matchMedia('(prefers-reduced-motion: reduce)'), core = await pack(base + 'core.bin');
  const R = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' }); R.outputColorSpace = T.LinearSRGBColorSpace; R.toneMapping = T.NoToneMapping;
  const S = new T.Scene(), cam = new T.PerspectiveCamera(30, .46, .02, 400), M = core.meta, k = M.S, X = p => (p - 195) * k, Y = p => .5 + (844 - p) * k;
  let alive = true, ready = false, wake = 0; const stir = (ms = 400) => { wake = Math.max(wake, performance.now() + ms); };
  const u = { uDim: { value: 0 }, uRoom: { value: 0 }, uWave: { value: 99 }, uHit: { value: V(0, 1.5, 0) }, uA: { value: hex(BASE) }, uB: { value: hex(BASE) } };
  const loader = new T.TextureLoader(), waits = [];
  const load = name => { let ok; const p = new Promise(r => { ok = r; }), t = loader.load(base + name + '.webp', () => { stir(); ok(); }, undefined, () => ok()); t.colorSpace = T.NoColorSpace; t.anisotropy = 8; t.ready = p; return t; };
  const tex = name => { const t = load(name); waits.push(t.ready); return t; };
  const baked = (map, o = {}) => new T.ShaderMaterial({ uniforms: { ...u, map: { value: map }, map2: { value: o.map2 || map }, uMix: { value: 0 }, uSeam: { value: M.seam || 1 } }, vertexShader: VS, fragmentShader: `uniform sampler2D map,map2;uniform float uMix,uSeam,uRoom;varying vec2 vU;varying vec3 vW;varying vec3 vN;${COMMON}
    void main(){vec3 c=texture2D(map,vU).rgb;${o.map2 ? 'c=mix(c,texture2D(map2,vU).rgb,uMix);' : ''}
    ${o.wall ? 'vec3 s=c/vec3(.640,.753,.812);float l=dot(s,vec3(.3,.45,.25));s=mix(s,vec3(l),.35);if(vW.z>-.02){float k=max(smoothstep(.49,.615,abs(vW.x)),smoothstep(2.5,2.68,vW.y));k=max(k,max(1.-smoothstep(.85,.87+.3*uRoom,vW.y),.4*uRoom));float ao=1.-.1*exp(-max(vW.y,0.)*7.);s=mix(s,vec3(ao),k);}c=painted(s,vW);' : ''}gl_FragColor=vec4(finish(c),1.);}` });
  const flat = (map, o = {}) => new T.ShaderMaterial({ uniforms: { ...u, map: { value: map }, uLum: { value: o.lum ?? 1 }, uFade: { value: 1 }, uK: { value: o.k ?? 0 } }, transparent: !!o.clear, depthWrite: !o.clear, side: o.side ?? T.DoubleSide, vertexShader: VS, fragmentShader: `uniform sampler2D map;uniform float uLum,uFade,uK;varying vec2 vU;varying vec3 vW;varying vec3 vN;${COMMON}
    void main(){vec4 c=texture2D(map,vU);float n=abs(dot(normalize(vN),normalize(vec3(-.15,.45,.88))));c.rgb*=uLum*mix(1.,.55+.5*n,uK);gl_FragColor=vec4(${o.world ? 'finish(c.rgb)' : 'c.rgb'},c.a*uFade);}` });
  const plain = (c, kP = 0, o = {}) => new T.ShaderMaterial({ uniforms: { ...u, c: { value: hex(c) }, k: { value: kP } }, side: o.side ?? T.FrontSide, vertexShader: VS, fragmentShader: `uniform vec3 c;uniform float k;varying vec2 vU;varying vec3 vW;varying vec3 vN;${COMMON} void main(){vec3 q=mix(c,uB,k)*mix(.86,1.,clamp(vN.y*.5+.5+vN.z*.35,0.,1.));gl_FragColor=vec4(finish(q),1.);}` });
  const add = (name, o = {}, p = 0, par = S, map = name) => { const m = new T.Mesh(geo(core.geo[name][p]), o.mat || baked(tex(map), o)); par.add(m); return m; };

  /* paper things are drawn at run time, so the app can print anything on them */
  const redraw = new Set();
  const card = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); fn(g, w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.NoColorSpace; t.anisotropy = 8; t.again = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); fn(g, w, h); t.needsUpdate = true; stir(); }; t.gone = () => { redraw.delete(t); t.dispose(); c.width = c.height = 1; }; redraw.add(t); return t; };
  const lines = (g, s, w, max = 99) => { const o = []; let l = ''; for (const q of String(s).split(' ')) { if (l && g.measureText(l + ' ' + q).width > w) { o.push(l); l = q; } else l = l ? l + ' ' + q : q; } o.push(l); if (o.length > max) { o.length = max; let z = o[max - 1]; while (z && g.measureText(z + '…').width > w) z = z.slice(0, -1); o[max - 1] = z.trim() + '…'; } return o; };
  const wrap = (g, s, x, y, w, lh, max) => { for (const l of lines(g, s, w, max)) { g.fillText(l, x, y); y += lh; } return y; };
  const track = (g, v) => { try { g.letterSpacing = v; } catch { /* older Safari */ } };

  /* ---------- the shelf ---------- */
  { const g = geo(core.geo.shelf[0]), v = g.attributes.position; for (let i = 0; i < v.count; i++) { let x = v.getX(i), y = v.getY(i), z = v.getZ(i); if (z > -.02) { if (Math.abs(x) > .6125) { x = .6205 * Math.sign(x); z = 0; } if (y > 2.692) { y = WALL_H; z = 0; } v.setXYZ(i, x, y, z); } } S.add(new T.Mesh(g, baked(tex('niche'), { wall: true }))); }
  const board = new T.Group(); S.add(board); // the sideboard under it, with the lamp and the picture: it makes way when the real room comes into view
  const pt = tex('props'); add('props', { mat: baked(pt) }); add('side', {}, 0, board, 'trim'); { const m = new T.Mesh(geo(core.geo.lamp[0]), baked(pt)); board.add(m); } add('frame', {}, 0, board);
  const F = M.FR, fw = F.w - .022, fh = F.h - .022; let plan = null; // the framed plan
  const planTex = card(1024, Math.round(1024 * fh / fw), (g, W, H) => { g.fillStyle = '#f7f6f2'; g.fillRect(0, 0, W, H); g.strokeStyle = g.fillStyle = INK; g.textAlign = 'center';
    if (plan) { const { ring, items, turn } = plan, c = Math.cos(turn), s = Math.sin(turn), q = ([x, y]) => [x * c + y * s, -x * s + y * c], P = ring.map(q), x0 = Math.min(...P.map(p => p[0])), x1 = Math.max(...P.map(p => p[0])), y0 = Math.min(...P.map(p => p[1])), y1 = Math.max(...P.map(p => p[1])), z = Math.min(W * .62 / (x1 - x0), H * .56 / (y1 - y0)); g.save(); g.translate(W / 2, H * .43); g.scale(z, z); g.translate(-(x0 + x1) / 2, -(y0 + y1) / 2); g.lineJoin = 'miter';
      g.lineWidth = 4 / z; for (const i of items) { const [cx, cy] = q([i.x, i.y]); g.save(); g.translate(cx, cy); g.rotate((i.spin ?? i.r) * Math.PI / 2 - turn); g.strokeRect(-i.w / 2, -i.d / 2, i.w, i.d); g.restore(); }
      g.lineWidth = 11 / z; g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.stroke(); g.restore(); }
    let f = H * .105; do { g.font = `${f}px ${SERIF}`; f -= 3; } while (g.measureText(plan?.name || 'Your room').width > W * .84 && f > 30); g.fillText(plan?.name || 'Your room', W / 2, H * .885); });
  const frameHit = new T.Mesh(new T.PlaneGeometry(fw, fh), flat(planTex, { world: 1, lum: .94 })); { const e = new T.Group(); e.position.set(F.x, F.z + .001, -F.y); e.rotation.x = F.lean; frameHit.position.set(0, F.h / 2, .0062); e.add(frameHit); board.add(e); }

  /* ---------- books ---------- */
  const bt = tex('books'), books = [], BD = .2, BT = .0032, y0 = Y(262) + .001, DARK = [0, 1, 0, 1, 0, 1], LW = BD - .012; let bf = null;
  M.BK.forEach(([, , t, h], i) => { const info = data.books[i], name = info.name, g = new T.Group(), mats = [baked(bt, { map2: bt }), baked(bt, { map2: bt })]; g.add(new T.Mesh(geo(core.geo.books[i * 2]), mats[0])); const hinge = new T.Group(), f = new T.Mesh(geo(core.geo.books[i * 2 + 1]), mats[1]); hinge.position.set(t, 0, 0); f.position.set(-t, 0, 0); hinge.add(f); g.add(hinge);
    const ink = DARK[i] ? '#1f3340' : '#fbf4e2', st = card(1024, 128, (c, W, H) => { c.fillStyle = ink; c.textBaseline = 'middle'; c.font = `${H * .7}px ${SERIF}`; c.fillText(name, W * .06, H * .54); });
    const s = new T.Mesh(new T.PlaneGeometry(h * .86, h * .86 / 8), flat(st, { clear: 1, world: 1 })); s.rotation.z = -Math.PI / 2; s.position.set(t / 2, h * .5, .0005); g.add(s);
    const ct = card(600, Math.round(600 * h / BD), (c, W, H) => { c.fillStyle = c.strokeStyle = ink; c.lineWidth = 3; c.strokeRect(46, 46, W - 92, H - 92); c.font = `${name.length > 9 ? 74 : 88}px ${SERIF}`; c.textAlign = 'center'; let y = H * .3; for (const q of name.split(' ')) { c.fillText(q, W / 2, y); y += 96; } });
    const cv = new T.Mesh(new T.PlaneGeometry(BD - .004, h), flat(ct, { clear: 1, side: T.FrontSide })); cv.rotation.y = Math.PI / 2; cv.position.set(.0006, h / 2, -BD / 2 - .002); hinge.add(cv);
    const home = V(M.BX[i][0], y0, -M.BX[i][1]); g.position.copy(home); S.add(g); const hit = new T.Mesh(new T.BoxGeometry(t, h, BD), new T.MeshBasicMaterial({ visible: false })); hit.position.set(t / 2, h / 2, -BD / 2); g.add(hit); hit.userData.go = ['books', i];
    books.push({ g, hinge, mats, t, h, home, hit, cv, leaves: null, name, info, page: 0 }); });
  const leafGeo = new T.PlaneGeometry(1, 1, 36, 1); leafGeo.translate(.5, 0, 0);
  const leafMat = map => new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { map: { value: map }, f: { value: 0 }, w: { value: LW }, h: { value: .3 }, uSh: { value: 0 } }, vertexShader: `uniform float f,w,h;varying vec2 vU;varying float vA;varying float vS;void main(){vU=uv;float s=position.x*w;float c=2.6*sin(3.14159*f)/w;float a0=max(3.14159*f-c*w*.62,0.);float x,y;if(abs(c)<.01){x=s*cos(a0);y=s*sin(a0);}else{x=(sin(a0+c*s)-sin(a0))/c;y=(cos(a0)-cos(a0+c*s))/c;}vA=a0+c*s;vS=position.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(max(y,0.),position.y*h,-x,1.);}`,
    fragmentShader: `uniform sampler2D map;uniform float uSh;varying vec2 vU;varying float vA;varying float vS;void main(){vec3 c=gl_FrontFacing?texture2D(map,vU).rgb:vec3(.965,.95,.915);float n=abs(cos(vA));float l=mix(.72,1.,smoothstep(0.,.9,n));l*=mix(.8,1.,smoothstep(0.,.13,vS));l*=1.-uSh*.28*smoothstep(1.,.2,vS);gl_FragColor=vec4(c*l,1.);}` });
  const pageTex = (b, pg, i) => card(900, Math.round(900 * (b.h - .012) / LW), (g, W, H) => { g.fillStyle = '#fbf8f0'; g.fillRect(0, 0, W, H); g.fillStyle = INK; const m = 104;
    if (pg.cover) { g.font = `92px ${SERIF}`; let y = wrap(g, b.name, m, H * .24, W - 2 * m, 104); g.font = `41px ${SERIF}`; g.fillStyle = SOFT; wrap(g, pg.cover, m, y + 22, W - 2 * m, 62); y = H * .56; g.font = `38px ${SERIF}`; b.info.pages.forEach((q, j) => { if (!j) return; g.strokeStyle = '#cfd3d0'; g.lineWidth = 2; g.beginPath(); g.moveTo(m, y - 58); g.lineTo(W - m, y - 58); g.stroke(); g.fillStyle = INK; g.fillText(lines(g, q.t, W - 2 * m - 70, 1)[0], m, y); g.textAlign = 'right'; g.fillStyle = SOFT; g.fillText(String(j), W - m, y); g.textAlign = 'left'; y += 94; }); }
    else { g.font = `${pg.t.length > 30 ? 64 : 74}px ${SERIF}`; let y = wrap(g, pg.t, m, H * .2, W - 2 * m, 84); g.font = `38px ${SERIF}`; g.fillStyle = SOFT; y = wrap(g, pg.a, m, y + 4, W - 2 * m, 54); g.fillStyle = INK; g.font = `43px ${SERIF}`; wrap(g, pg.w, m, y + 58, W - 2 * m, 68); g.fillStyle = SOFT; g.font = `34px ${SERIF}`; g.textAlign = 'center'; g.fillText(String(i), W / 2, H - 150); g.textAlign = 'left'; } });
  const openLeaves = b => { if (b.leaves) return; if (!bf) { bf = load('booksfree'); for (const q of books) for (const m of q.mats) m.uniforms.map2.value = bf; } b.page = 0; b.leaves = b.info.pages.map((p, i) => { const m = leafMat(pageTex(b, p, i)), o = new T.Mesh(leafGeo, m); m.uniforms.h.value = b.h - .012; o.position.set(b.t - BT + .0002 + (b.info.pages.length - i) * .00012, b.h / 2, -.004); b.g.add(o); o.frustumCulled = false; return { o, m, s: new Spring(0, 6.5) }; }); };
  const closeLeaves = b => { for (const l of b.leaves || []) { l.m.uniforms.map.value.gone(); l.m.dispose(); b.g.remove(l.o); } b.leaves = null; b.page = 0; };

  /* ---------- newspaper ---------- */
  const NW = .262, NH = .285, npos = V(X(290), Y(430) + .002, -.165), news = new T.Group(); S.add(news); let links = [], stories = data.news || [];
  const nt = card(1130, 2460, (g, W, H) => { g.fillStyle = '#f6f4ee'; g.fillRect(0, 0, W, H); g.fillStyle = g.strokeStyle = INK; const m = 80; g.textAlign = 'center'; track(g, '-6px'); g.font = `250px ${SERIF}`; g.fillText('News', W / 2, 380); track(g, '0px'); g.lineWidth = 4; g.beginPath(); g.moveTo(m, 440); g.lineTo(W - m, 440); g.moveTo(m, 530); g.lineTo(W - m, 530); g.stroke(); g.font = `36px ${SERIF}`; g.fillText('Homes, storage and furniture', W / 2, 497); g.textAlign = 'left'; links = [];
    const [a, ...rest] = stories; if (a) { let f = 98, l; do { g.font = `${f}px ${SERIF}`; l = lines(g, a.title, W - 2 * m); f -= 6; } while (l.length > 4 && f > 60); if (l.length > 4) l = lines(g, a.title, W - 2 * m, 4); f += 6; let y = 660; for (const q of l) { g.fillText(q, m, y); y += f * 1.12; } g.fillStyle = SOFT; g.font = `40px ${SERIF}`; g.fillText(lines(g, a.by, W - 2 * m, 1)[0], m, y + 2); links.push([540, 1230, a]); }
    let y = 1262; for (const q of rest.slice(0, 3)) { const top = y; g.strokeStyle = '#a9b3b7'; g.lineWidth = 2; g.beginPath(); g.moveTo(m, y); g.lineTo(W - m, y); g.stroke(); g.fillStyle = INK; g.font = `60px ${SERIF}`; y = wrap(g, q.title, m, y + 88, W - 2 * m, 72, 3); g.fillStyle = SOFT; g.font = `36px ${SERIF}`; g.fillText(lines(g, q.by, W - 2 * m, 1)[0], m, y - 6); y += 46; links.push([top, y, q]); } });
  const half = top => { const g = new T.PlaneGeometry(NW, NH, 1, 16), v = g.attributes.uv; for (let i = 0; i < v.count; i++) v.setY(i, (top ? .5 : 0) + v.getY(i) * .5); return g; };
  const nm1 = flat(nt, { k: 1 }), nm2 = flat(nt, { k: 1 }), nTop = new T.Mesh(half(1), nm1), nFold = new T.Group(), nBot = new T.Mesh(half(0), nm2); nTop.position.y = NH / 2; news.add(nTop, nFold); nBot.position.y = -NH / 2; nFold.add(nBot); nTop.userData.go = ['news'];
  for (let i = 1; i < 6; i++) { const q = new T.Mesh(new T.PlaneGeometry(NW - .001 * i, NH - .0012 * i), new T.MeshBasicMaterial({ color: i % 2 ? 0xd3d1c9 : 0xe4e2da })); q.position.set(.0006 * i, NH / 2 - .0002, -.0016 * i - .001); news.add(q); }

  /* ---------- paint fan ---------- */
  const deck = new T.Group(), dpos = V(X(150), Y(560) + .002, -.08), BW = .058, BL = .225; S.add(deck);
  const blades = [0, 1, 2, 3, 4, 5].map((_, i, a) => { const b = { name: i ? '' : 'Decor', c: '#f3f2ec', cover: !i, pop: new Spring(0, 9) };
    b.t = card(256, 1000, (g, W, H) => { g.beginPath(); g.moveTo(34, 0); g.arcTo(W, 0, W, H, 34); g.arcTo(W, H, 0, H, 34); g.arcTo(0, H, 0, 0, 34); g.arcTo(0, 0, W, 0, 34); g.closePath(); g.fillStyle = b.c; g.fill(); g.fillStyle = lum(b.c) > .55 ? INK : '#fbfaf5'; g.save(); g.translate(W / 2, H * .075); g.rotate(Math.PI / 2); g.textBaseline = 'middle'; let z = 104; do { z -= 4; g.font = `${z}px ${SERIF}`; } while (g.measureText(b.name).width > 380 && z > 40); g.fillText(b.name, 0, 4); g.restore(); g.beginPath(); g.arc(W / 2, H - 62, 17, 0, 7); g.fillStyle = 'rgba(20,30,36,.55)'; g.fill(); });
    b.o = new T.Group(); b.m = new T.Mesh(new T.PlaneGeometry(BW, BL), flat(b.t, { clear: 1 })); b.m.position.y = BL / 2 - .014; b.o.position.set(0, .014, -.0018 * i); b.o.add(b.m); b.m.renderOrder = 30 + a.length - i; deck.add(b.o); b.m.userData.go = ['decor']; b.m.userData.blade = i; return b; });
  const setStyles = l => { l.slice(0, 5).forEach((s, i) => { const b = blades[i + 1]; if (b.name === s.name && b.c === s.c) return; b.name = s.name; b.c = s.c; b.t.again(); }); };
  setStyles(data.styles || []);

  /* ---------- camera ---------- */
  const camo = add('cam'), cpos = V(M.CAMP[0], M.CAMP[2], -M.CAMP[1]), cb = new T.Mesh(new T.BoxGeometry(.2, .13, .09), new T.MeshBasicMaterial({ visible: false })); camo.position.copy(cpos); cb.position.y = .06; cb.userData.go = ['scan']; camo.add(cb);
  { const t = card(256, 96, (g, W, H) => { g.fillStyle = '#22272b'; g.textAlign = 'center'; g.textBaseline = 'middle'; track(g, '2px'); g.font = `500 66px ${SANS}`; g.fillText('Scan', W / 2, H / 2 + 4); }), m = new T.Mesh(new T.PlaneGeometry(.044, .0165), flat(t, { clear: 1 })); m.position.set(-.052, .0872, .0262); camo.add(m); }
  const black = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { o: { value: 0 } }, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform float o;void main(){gl_FragColor=vec4(.047,.094,.141,o);}' })); black.renderOrder = 999; black.frustumCulled = false; S.add(black);

  /* ---------- the scanned room ---------- */
  const RG = new T.Group(); S.add(RG); let rm = null; // everything built for the current room
  const planks = tex('planks'), wood = { img: null }; planks.ready.then(() => { wood.img = planks.image; });
  const wallMat = tone => new T.ShaderMaterial({ uniforms: { ...u, tone: { value: tone }, len: { value: 1 } }, vertexShader: `attribute vec2 at;varying vec2 vA;${VS}`.replace('void main(){', 'void main(){vA=at;'), fragmentShader: `uniform float tone,len;varying vec2 vA;varying vec2 vU;varying vec3 vW;varying vec3 vN;${COMMON} void main(){float ao=1.-.1*exp(-max(vA.y,0.)*7.)-.11*exp(-max(vA.x,0.)*6.)-.11*exp(-max(len-vA.x,0.)*6.);gl_FragColor=vec4(finish(painted(vec3(tone*ao),vW)),1.);}` });
  const doorTex = card(256, 560, (g, W, H) => { g.fillStyle = '#eceeed'; g.fillRect(0, 0, W, H); g.fillStyle = '#d3d9da'; g.fillRect(16, 16, W - 32, H - 16); g.fillStyle = '#f3f4f2'; g.fillRect(20, 20, W - 40, H - 20); for (const [y, h] of [[50, 190], [270, 250]]) { g.fillStyle = '#d9dedd'; g.fillRect(48, y, W - 96, h); g.fillStyle = '#eef0ee'; g.fillRect(53, y + 6, W - 104, h - 9); } g.fillStyle = '#b8945a'; g.beginPath(); g.arc(W - 34, 292, 8, 0, 7); g.fill(); });
  const winTex = card(512, 512, (g, W, H) => { g.fillStyle = '#f3f5f4'; g.fillRect(0, 0, W, H); const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, '#dcebf4'); q.addColorStop(1, '#f6fafb'); for (const x of [24, 264]) for (const y of [24, 264]) { g.fillStyle = '#cfd8dc'; g.fillRect(x - 3, y - 3, 230, 230); g.fillStyle = q; g.fillRect(x, y, 224, 224); } });
  const rnd = s => () => { s = s * 16807 % 2147483647; return s / 2147483647; };
  function floorTex(r, ring) {
    const z = Math.min(1536 / Math.max(r.W, r.L), 6), W = Math.max(64, Math.round(r.W * z)), H = Math.max(64, Math.round(r.L * z)), rand = rnd(Math.round(r.W * 31 + r.L) || 7);
    return card(W, H, g => { const im = wood.img;
      if (r.outdoor) { g.fillStyle = r.kind === 'yard' ? '#93a878' : '#c9c8c1'; g.fillRect(0, 0, W, H); if (r.kind === 'yard') { for (let i = 0; i < 2600; i++) { g.fillStyle = rand() > .5 ? '#a3b787' : '#869c6c'; g.fillRect(rand() * W, rand() * H, 2, 5); } } else { const s = 24 * z; for (let y = 0; y < H; y += s) for (let x = 0; x < W; x += s) { const v = 192 + rand() * 18 | 0; g.fillStyle = `rgb(${v + 4},${v + 3},${v - 4})`; g.fillRect(x + 1.5, y + 1.5, s - 3, s - 3); } } }
      else if (im?.width) { const n = 10, big = clamp(Math.max(r.W, r.L) / 330, 1, 2.4), bw = 5.7 * z * big, sw = im.width / n; g.imageSmoothingQuality = 'high'; for (let x = 0; x < W; x += bw) { let y = -rand() * 60 * z; while (y < H) { const h = (48 + rand() * 38) * z * big, i = rand() * n | 0, sh = Math.min(im.height, h / bw * sw), sy = rand() * (im.height - sh); g.drawImage(im, i * sw + 1, sy, sw - 2, sh, x, y, bw + .5, h + .5); g.fillStyle = 'rgba(70,45,25,.34)'; g.fillRect(x, y, Math.max(1, .1 * z), h); g.fillRect(x, y, bw, Math.max(1, .1 * z)); y += h; } } }
      else { g.fillStyle = '#d8bd9d'; g.fillRect(0, 0, W, H); }
      g.lineJoin = 'round'; g.beginPath(); ring.forEach((p, i) => (i ? g.lineTo(p[0] * z, p[1] * z) : g.moveTo(p[0] * z, p[1] * z))); g.closePath(); g.strokeStyle = 'rgba(55,36,22,.045)'; for (const w of [3, 6, 10, 15, 22]) { g.lineWidth = w * 2 * z; g.stroke(); } });
  }
  const trash = o => o.traverse(q => { q.geometry?.dispose(); const m = q.material; if (m && !m.keep) { m.uniforms?.map?.value?.own && m.uniforms.map.value.gone(); m.dispose(); } });
  const keep = m => { m.keep = true; return m; }, white = keep(plain('#f1f3f2')), capM = keep(plain('#f1f4f4', .18)), slabM = keep(plain('#e8ebea')), doorM = keep(flat(doorTex, { world: 1, side: T.FrontSide })), winM = keep(flat(winTex, { world: 1, side: T.FrontSide })), fenceM = keep(plain('#d9c7ab', .1));
  function buildRoom(r) {
    if (rm) { for (const o of rm.parts) { RG.remove(o); trash(o); } }
    const ring = ringOf(r), E = edgesOf(r), O = openingsOf(r, E), site = shelfSite(r), parts = [], sides = []; rm = { r, ring, E, site, parts, sides };
    RG.rotation.y = site.turn; const c = Math.cos(site.turn), s = Math.sin(site.turn), px = site.x * IN, pz = site.y * IN; RG.position.set(-(px * c + pz * s), 0, -(-px * s + pz * c)); RG.updateMatrixWorld(true);
    const put = o => { RG.add(o); parts.push(o); return o; };
    const shape = new T.Shape(ring.map(p => new T.Vector2(p[0] * IN, -p[1] * IN))), fg = new T.ShapeGeometry(shape), uv = fg.attributes.uv, po = fg.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, po.getX(i) / (r.W * IN), 1 + po.getY(i) / (r.L * IN));
    const ft = floorTex(r, ring); ft.own = true; rm.floor = ft; const fl = put(new T.Mesh(fg, flat(ft, { world: 1 }))); fl.rotation.x = -Math.PI / 2;
    const sl = put(new T.Mesh(new T.ExtrudeGeometry(shape, { depth: .08, bevelEnabled: false }), slabM)); sl.rotation.x = -Math.PI / 2; sl.position.y = -.083;
    const EDGE = ['open', 'edge', 'unseen'];
    E.forEach((e, i) => { const L = e.len * IN, here = i === site.edge, g = put(new T.Group()); g.position.set((e.a[0] + e.b[0]) / 2 * IN, 0, (e.a[1] + e.b[1]) / 2 * IN); g.rotation.y = Math.atan2(e.n[0], e.n[1]);
      const cc = Math.cos(g.rotation.y), ss = -Math.sin(g.rotation.y), flip = ((e.b[0] - e.a[0]) * cc + (e.b[1] - e.a[1]) * ss) > 0 ? 1 : -1, at = t => (t * IN - L / 2) * flip; // along the wall, in its own frame
      const sd = Math.abs(e.n[1]) >= Math.abs(e.n[0]) ? (e.n[1] > 0 ? 0 : 2) : e.n[0] > 0 ? 3 : 1, kind = r.outdoor && !here ? (r.edges || []).find(q => q.side === sd)?.kind || 'open' : 'house', Hh = kind === 'house' || !r.outdoor ? WALL_H : EDGE.includes(kind) ? 0 : .95; const n = V(e.n[0], 0, e.n[1]).applyQuaternion(RG.quaternion);
      const info = { g, n, mid: V(0, 0, 0), caps: [], L, Hh }; sides.push(info); if (!Hh) return;
      const m = Hh < 2 ? fenceM : wallMat(n.z > .7 ? 1 : n.x > 0 ? .965 : .92); if (m.uniforms.len) m.uniforms.len.value = L;
      const strip = (x0, x1) => { const w = x1 - x0; if (w < .004) return; const q = new T.PlaneGeometry(w, Hh), a = q.attributes.position, z = new Float32Array(a.count * 2); for (let j = 0; j < a.count; j++) { z[j * 2] = a.getX(j) + (x0 + x1) / 2 + L / 2; z[j * 2 + 1] = a.getY(j) + Hh / 2; } q.setAttribute('at', new T.BufferAttribute(z, 2)); const w_ = new T.Mesh(q, m); w_.position.set((x0 + x1) / 2, Hh / 2, 0); g.add(w_); };
      if (here) { const x = at(site.t); info.x = x; strip(-L / 2, x - .6195); strip(x + .6195, L / 2); } else strip(-L / 2, L / 2);
      const own = O.filter(o => o.edge === i).map(o => ({ ...o, x: at(o.t), w: o.width * IN }));
      if (Hh > 2) { let from = -L / 2; for (const o of [...own.filter(o => o.kind === 'door').sort((a, b) => a.x - b.x), { x: L / 2 + 9, w: 18 }]) { const to = Math.min(L / 2, o.x - o.w / 2); if (to - from > .02) { const b = new T.Mesh(new T.BoxGeometry(to - from, .09, .014), white); b.position.set((from + to) / 2, .045, .008); g.add(b); } from = Math.max(from, o.x + o.w / 2); } }
      for (const o of own) { if (Hh < 2) continue; const q = new T.Mesh(new T.PlaneGeometry(o.w, o.kind === 'door' ? 2.05 : 1.25), o.kind === 'door' ? doorM : winM); q.position.set(o.x, o.kind === 'door' ? 1.025 : 1.55, .016); g.add(q); if (o.kind === 'window') { const b = new T.Mesh(new T.BoxGeometry(o.w + .08, .03, .09), white); b.position.set(o.x, .91, .045); g.add(b); } }
      const T0 = here ? .345 : .12, cap = new T.Mesh(new T.PlaneGeometry(L + (here ? 0 : .24), T0), Hh < 2 ? fenceM : capM); cap.rotation.x = -Math.PI / 2; cap.position.set(0, Hh + .0015, -T0 / 2); g.add(cap); info.caps.push(cap); if (here && L < 1.24) { const c2 = new T.Mesh(new T.PlaneGeometry(1.24, .345), capM); c2.rotation.x = -Math.PI / 2; c2.position.set(info.x, WALL_H + .001, -.1725); g.add(c2); info.caps.push(c2); }
    });
    RG.updateMatrixWorld(true); for (const q of sides) q.g.getWorldPosition(q.mid);
    const W = ring.map(p => V(p[0] * IN, 0, p[1] * IN).applyMatrix4(RG.matrixWorld)), x0 = Math.min(-.62, ...W.map(p => p.x)), x1 = Math.max(.62, ...W.map(p => p.x)), z0 = Math.min(...W.map(p => p.z)), z1 = Math.max(...W.map(p => p.z)); rm.box = { x0, x1, z0, z1 }; rm.pts = []; for (const x of [x0 - .12, x1 + .12]) for (const z of [z0 - .3, z1]) for (const y of [0, z === z1 ? 0 : WALL_H]) rm.pts.push(V(x, y, z));
    rm.inv = RG.matrixWorld.clone().invert(); u.uHit.value.set(0, 1.4, 0);
    // sizes written on the ground beside the room
    const q = Math.round(site.turn / (Math.PI / 2)), square = Math.abs(site.turn - q * Math.PI / 2) < .02, text = (s, x, z, ry) => { const t = card(700, 150, (g, w, h) => { g.fillStyle = '#2f4a57'; g.textAlign = 'center'; g.textBaseline = 'middle'; let f = 96; g.font = `500 ${f}px ${SANS}`; g.fillText(s, w / 2, h / 2); }), size = clamp(Math.max(x1 - x0, z1 - z0) / 3.6, 1, 6); t.own = true; const m = new T.Mesh(new T.PlaneGeometry(size, size * .214), flat(t, { clear: 1 })); m.rotation.set(-Math.PI / 2, 0, ry); m.position.set(x, -.07, z); m.renderOrder = 3; S.add(m); rm.extra.push(m); };
    for (const o of rmExtra) { S.remove(o); trash(o); } rm.extra = rmExtra = []; const gap = clamp(Math.max(x1 - x0, z1 - z0) / 14, .22, 1.4); if (square) { text(feetIn(q % 2 ? r.L : r.W), (x0 + x1) / 2, z1 + gap, 0); text(feetIn(q % 2 ? r.W : r.L), x1 + gap, (z0 + z1) / 2, Math.PI / 2); }
    under.scale.set(x1 - x0 + 2.6, z1 - z0 + 2.8, 1); under.position.set((x0 + x1) / 2 + .1, -.35, (z0 + z1) / 2 + .2);
  }
  let rmExtra = []; const under = new T.Mesh(new T.PlaneGeometry(1, 1), flat(card(256, 256, (g, W) => { const r = g.createRadialGradient(W / 2, W / 2, W * .2, W / 2, W / 2, W * .5); r.addColorStop(0, 'rgba(30,48,60,.28)'); r.addColorStop(1, 'rgba(30,48,60,0)'); g.fillStyle = r; g.fillRect(0, 0, W, W); }), { clear: 1 })); under.rotation.x = -Math.PI / 2; under.renderOrder = -1; S.add(under);

  /* ---------- furniture ---------- */
  const models = new Map(), items = new Map(); let show = 'before';
  const model = n => { if (!models.has(n)) models.set(n, (async () => { const d = await pack(base + n + '.bin'), g = geo(d.geo[0]), pre = PRE[n] || 0; if (pre) g.rotateY(pre); g.computeBoundingBox(); const t = load(n), sh = load(n + '_sh'); await Promise.all([t.ready, sh.ready]); const b = g.boundingBox; return { g, mat: baked(t), sh, pre, w: b.max.x - b.min.x, d: b.max.z - b.min.z, h: b.max.y, cx: (b.max.x + b.min.x) / 2, cz: (b.max.z + b.min.z) / 2 }; })().catch(e => { models.delete(n); throw e; })); return models.get(n); };
  const shadeM = t => new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: t }, o: { value: 1 }, lo: { value: new T.Vector4() } }, vertexShader: VS, fragmentShader: `uniform sampler2D map;uniform float o;uniform vec4 lo;varying vec2 vU;varying vec3 vW;varying vec3 vN;void main(){if(vW.x<lo.x||vW.z<lo.y||vW.x>lo.z||vW.z>lo.w)discard;float a=texture2D(map,vU).a;vec2 q=min(vU,1.-vU);a=clamp((a-.05)/.95,0.,1.)*smoothstep(0.,.12,min(q.x,q.y));gl_FragColor=vec4(.13,.08,.05,a*.62*o);}` });
  let order = 0;
  async function dress(q) { // give a piece its model; until then it is simply not there yet
    const n = q.model; let m; try { m = await model(n); } catch { if (n === 'other') return; q.model = 'other'; return dress(q); } if (!alive || q.model !== n || !items.has(q.id)) return;
    if (q.mesh) { q.g.remove(q.mesh); q.s.remove(q.sm); q.sm.material.dispose(); }
    q.mesh = new T.Mesh(m.g, m.mat); q.base = m; q.g.add(q.mesh); const f = FOOT[n].map(v => (v + 3.8) * .3048); q.sm = new T.Mesh(new T.PlaneGeometry(f[0], f[1]), shadeM(m.sh)); q.sm.rotation.set(-Math.PI / 2, 0, m.pre); q.sm.renderOrder = 2; q.s.add(q.sm); fit(q); stir(1500);
  }
  function fit(q) { const m = q.base, i = q.it; if (!m) return; const sx = i.w * IN / m.w, sz = i.d * IN / m.d, sy = clamp((i.h || 30) / (CATALOG[i.type]?.h || 30), .45, 2); q.mesh.scale.set(sx, q.pile ? Math.min(sx, sz) : sy, sz); q.mesh.position.set(-m.cx * sx, 0, -m.cz * sz); const turned = Math.abs(m.pre) > 1; q.sm.scale.set(turned ? sz : sx, turned ? sx : sz, 1); q.hit.scale.set(i.w * IN, m.h * (q.pile ? 1 : sy), i.d * IN); q.hit.position.y = m.h * sy / 2; }
  function place(id, it, pile) {
    let q = items.get(id); const n = pile ? pile : modelFor(it.type), rot = -(it.spin ?? it.r ?? 0) * Math.PI / 2;
    if (!q) { q = { id, g: new T.Group(), s: new T.Group(), hit: new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ visible: false })), x: new Spring(it.x * IN, 3.1), z: new Spring(it.y * IN, 3.1), r: new Spring(rot, 3.1), on: new Spring(0, 3.4), n: order++, pile }; q.hit.userData.id = id; q.g.add(q.hit); RG.add(q.g, q.s); items.set(id, q); }
    const go = (s, v) => { if (s.held) return; s.to = v; if (still.matches) s.set(v); }; q.it = { ...it }; go(q.x, it.x * IN); go(q.z, it.y * IN); let d = (rot - q.r.to) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; go(q.r, q.r.to + d); go(q.on, 1);
    if (q.model !== n) { q.model = n; dress(q); } else fit(q); return q;
  }
  // r: the saved room. list: the pieces to show now (the room as it is, or a new layout).
  let sig = '';
  function setRoom(r, list, name, which = 'before') {
    const key = JSON.stringify([r.id, r.W, r.L, r.poly, r.cuts, r.doors, r.windows, r.outdoor, r.edges, r.kind === 'yard']), moved = key !== sig; show = which;
    if (moved) { const other = rm && rm.r.id !== r.id; sig = key; buildRoom(r); if (other || !rm) for (const q of [...items.values()]) drop(q); }
    const seen = new Set(); for (const it of list) { seen.add(it.id); place(it.id, it); }
    (r.clutter || []).forEach((c, i) => { const w = c.x1 - c.x0, d = c.y1 - c.y0, id = 'pile' + i, z = clamp(Math.min(w, d) * 1.15, 14, 44); seen.add(id); const q = place(id, { x: (c.x0 + c.x1) / 2, y: (c.y0 + c.y1) / 2, w: clamp(w, z, 60), d: clamp(d, z, 60), h: 30, type: 'other', r: 0, name: c.name }, i % 2 ? 'shirt2' : 'shirt'); q.on.to = which === 'after' ? 0 : 1; });
    for (const q of items.values()) if (!seen.has(q.id)) { q.on.to = 0; if (still.matches) q.on.set(0); q.leaving = true; } else q.leaving = false;
    const next = { ring: rm.ring, items: r.items.map(i => ({ x: i.x, y: i.y, w: i.w, d: i.d, r: i.r, spin: i.spin })), turn: rm.site.turn, name }; if (JSON.stringify(next) !== JSON.stringify(plan)) { plan = next; planTex.again(); }
    fitted = null; stir(1200);
  }
  const drop = q => { items.delete(q.id); RG.remove(q.g, q.s); q.sm?.material.dispose(); };

  /* ---------- where everything is, as a function of progress, so every move can be dragged back and forth ---------- */
  const st = { at: 'home', book: 0 }, p = { room: new Spring(0, 2.7), books: new Spring(0, 3.3), news: new Spring(0, 3.5), decor: new Spring(0, 3.3), scan: new Spring(0, 3.4) }, orbit = { y: new Spring(0, 7), x: new Spring(0, 7) }, tilt = { x: new Spring(0, 4), y: new Spring(0, 4) }, wave = new Spring(99, 1.15);
  let asp = .46, fitted = null; const q1 = new T.Quaternion(), YAW = 16 * D2R, PIT = 46 * D2R, FOV = 36;
  const frame = () => { const key = [asp, orbit.y.x, orbit.x.x].join(); if (fitted?.key === key) return fitted; const b = rm.box, c = V((b.x0 + b.x1) / 2, .55, (b.z0 + b.z1) / 2), y = YAW + orbit.y.x, x = PIT + orbit.x.x, f = V(Math.sin(y) * Math.cos(x), Math.sin(x), Math.cos(y) * Math.cos(x)), rt = V(Math.cos(y), 0, -Math.sin(y)), up = f.clone().cross(rt), tv = Math.tan(FOV / 2 * D2R), th = tv * asp; let d = 2; for (const q of rm.pts) { const e = q.clone().sub(c), z = e.dot(f); d = Math.max(d, Math.abs(e.dot(rt)) / (th * .95) + z, Math.abs(e.dot(up)) / (tv * .66) + z); } return fitted = { key, c, d }; };
  const pose = () => {
    const r = p.room.x, a = ease(clamp(r)), pull = out(clamp(r * 1.15)) * .45 + a * .55, rise = ease(seg(r, .22, 1)), F0 = rm ? frame() : { c: V(0, 1, 0), d: 6 };
    const fov = mix(30, FOV, a), tgt = V(mix(0, F0.c.x, a), mix(1.525, F0.c.y, rise), mix(0, F0.c.z, a)); let hd = 3.826; if (asp > .462) hd *= .462 / asp; hd = Math.max(hd, 2.3); let d = mix(hd, F0.d, pull), yaw = mix(0, YAW, rise) + orbit.y.x * a, pit = mix(0, PIT, rise) + orbit.x.x * a;
    const toward = (sec, x, y, dd) => { const t = ease(clamp(p[sec].x)); tgt.x = mix(tgt.x, x, t); tgt.y = mix(tgt.y, y, t); d = mix(d, dd, t); }; toward('books', 0, 1.62, hd * .86); toward('news', .05, 1.6, hd * .86); toward('decor', -.075, 1.43, hd * .62); toward('scan', X(286), Y(520), hd * .62);
    yaw += tilt.x.x * (1 - a); pit += tilt.y.x * (1 - a); cam.position.set(tgt.x + d * Math.sin(yaw) * Math.cos(pit), tgt.y + d * Math.sin(pit), tgt.z + d * Math.cos(yaw) * Math.cos(pit)); cam.fov = fov; cam.lookAt(tgt); cam.aspect = asp; cam.near = p.scan.x > .05 ? .004 : d > 12 ? .5 : .02; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  };
  const front = (w, f, dy = 0) => { const d = w / f / (2 * Math.tan(cam.fov / 2 * D2R) * asp); return { d, at: V(0, dy, -d).applyMatrix4(cam.matrixWorld) }; };
  const E3 = new T.Euler(), qa = new T.Quaternion(), qb = new T.Quaternion();
  const arrange = () => {
    const room = p.room.x; books.forEach((b, i) => { const t = i === st.book ? p.books.x : 0, a = ease(seg(t, 0, .32)), m = ease(seg(t, .16, .74)), o = ease(seg(t, .5, 1)), g = b.g; g.position.copy(b.home); g.quaternion.identity(); b.mats.forEach(q => { q.uniforms.uMix.value = bf ? seg(t, .1, .5) : 0; }); b.cv.material.uniforms.uFade.value = seg(t, .02, .2); b.hinge.rotation.y = -168 * D2R * o;
      if (t > 0) { const f = front(LW, Math.max(.965, .72 / asp * .46), .004); qb.copy(cam.quaternion).multiply(q1.setFromAxisAngle(V(0, 1, 0), -Math.PI / 2)); const slid = b.home.clone().add(V(0, .012 * a, .23 * a)), end = f.at.clone().sub(V(b.t, b.h / 2, -BD * .5).applyQuaternion(qb)), mid = front(BD, .62).at.clone().sub(V(b.t, b.h / 2, -BD / 2).applyQuaternion(qb)); g.position.lerpVectors(slid, mid.lerp(end, o), m); g.position.y += .03 * Math.sin(Math.PI * m); g.quaternion.slerp(qb, m); }
      else if (b.leaves && st.at !== 'books') closeLeaves(b);
      b.leaves?.forEach((l, j) => { l.m.uniforms.f.value = clamp(l.s.x); l.o.visible = (t > .45 && l.s.x < .999 && j <= b.page + 2) || (l.s.x > 0 && l.s.x < .999); l.m.uniforms.uSh.value = j > 0 ? Math.sin(Math.PI * clamp(b.leaves[j - 1].s.x)) : 0; l.o.position.x = b.t - BT + .0002 + (l.s.x > .002 && l.s.x < .998 ? .002 : 0) + (b.leaves.length - j) * .00012; }); });
    { const t = p.news.x, a = ease(seg(t, 0, .3)), m = ease(seg(t, .12, .72)), o = ease(seg(t, .42, 1)); qa.setFromEuler(E3.set(-.2, 0, 0)); const slid = npos.clone().add(V(0, .02 * a, .24 * a)), up = V(0, 1, 0).applyQuaternion(cam.quaternion), goal = front(NW, .74).at.addScaledVector(up, -NH / 2).lerp(front(NW, Math.min(1.01, .47 / asp)).at, o); news.position.lerpVectors(slid, goal, m); news.quaternion.copy(qa).slerp(cam.quaternion, m); news.rotateZ(.05 * Math.sin(Math.PI * m)); nFold.rotation.x = Math.PI * (1 - o) * .995; nFold.position.z = -.012 * (1 - o); nBot.visible = o > .001; const L = mix(.96, 1, m); nm1.uniforms.uLum.value = nm2.uniforms.uLum.value = L; nm1.uniforms.uK.value = nm2.uniforms.uK.value = 1 - seg(o, .9, 1); }
    { const t = p.decor.x, a = ease(seg(t, 0, .35)), m = ease(seg(t, .1, .8)), o = ease(seg(t, .35, 1)), f = front(BW * 5.9, 1), hgt = 2 * Math.tan(cam.fov / 2 * D2R) * f.d; qa.setFromEuler(E3.set(-.12, 0, 0)); deck.position.lerpVectors(dpos.clone().add(V(0, 0, .12 * a)), V(0, -hgt * .37, -f.d).applyMatrix4(cam.matrixWorld), m); deck.quaternion.copy(qa).slerp(cam.quaternion, m); blades.forEach((b, i) => { b.o.rotation.z = (i - 2.5) * -17.5 * D2R * o; b.m.position.y = BL / 2 - .014 + b.pop.x * .022 * o; b.m.material.uniforms.uLum.value = mix(.97, 1, m); }); }
    { const s = p.scan.x, a = ease(seg(s, 0, .22)), m = ease(seg(s, .08, .46)), g = V(0, 0, mix(-.5, -.092, ease(seg(s, .2, .48)))).applyMatrix4(cam.matrixWorld), off = V(-.004, .05, .067).applyQuaternion(cam.quaternion); camo.position.lerpVectors(cpos.clone().add(V(0, .01 * a, .17 * a)), g.sub(off), m); camo.quaternion.identity().slerp(cam.quaternion, m); black.visible = s > .4; black.material.uniforms.o.value = seg(s, .4, .48); }
    const sink = ease(seg(room, .1, .5)); board.position.y = -1.25 * sink; board.visible = room < .5; RG.visible = under.visible = room > .02; for (const o of rmExtra) { o.visible = room > .5; o.material.uniforms.uFade.value = seg(room, .75, 1) * .85; }
    if (rm) { for (const s of rm.sides) { const face = s.n.x * (cam.position.x - s.mid.x) + s.n.z * (cam.position.z - s.mid.z) > 0; for (const q of s.caps) q.visible = face; }
      const b = rm.box; for (const q of [...items.values()]) { if (q.leaving && q.on.x < .002 && q.on.to === 0) { drop(q); continue; } const g = clamp(q.on.x) * ease(seg(room, .14 + q.n % 12 * .012, .56 + q.n % 12 * .012)), far = Math.min(1, Math.hypot(q.x.x - q.x.to, q.z.x - q.z.to) * 2), lift = q.up ? .06 : Math.sin(Math.PI * Math.min(.5, far)) * .045; q.g.visible = q.s.visible = g > .002; q.g.position.set(q.x.x, .02 + lift, q.z.x); q.g.rotation.y = q.r.x; q.g.scale.setScalar(Math.max(g, .001)); q.s.position.set(q.x.x, .0215, q.z.x); q.s.rotation.y = q.r.x; q.s.scale.setScalar(Math.max(g, .001)); if (q.sm) { q.sm.material.uniforms.o.value = g * (1 - lift * 3); q.sm.material.uniforms.lo.value.set(b.x0, b.z0, b.x1, b.z1); } } }
    u.uDim.value = Math.max(ease(seg(p.books.x, .1, .7)), ease(seg(p.news.x, .1, .7))) * .9; u.uWave.value = wave.x; u.uRoom.value = ease(seg(room, .25, .7)); const B = u.uB.value; S.background.setRGB(mix(B.x, 1, .62), mix(B.y, 1, .62), mix(B.z, 1, .62), T.LinearSRGBColorSpace);
  };
  S.background = new T.Color();

  /* ---------- moving between places ---------- */
  function go(at, i) {
    if (at === 'books') { if (i != null && st.book !== i) { if (p.books.x > .02) return false; st.book = i; } openLeaves(books[st.book]); }
    if (at === 'room' && !rm) return false; st.at = at; for (const q in p) { p[q].to = q === at ? (q === 'scan' ? .5 : 1) : 0; p[q].held = false; if (still.matches) p[q].set(p[q].to); } orbit.y.to = orbit.x.to = 0; tilt.x.to = tilt.y.to = 0; stir(); on.change?.(at); return true;
  }
  function turn(d) { const b = books[st.book]; if (!b.leaves) return; const q = clamp(b.page + d, 0, b.leaves.length - 1); b.page = q; b.leaves.forEach((l, i) => { l.s.held = false; l.s.to = i < q ? 1 : 0; if (still.matches) l.s.set(l.s.to); }); stir(); on.page?.(st.book, q); }
  function paint(c, at) { u.uA.value.copy(u.uB.value); u.uB.value.copy(hex(c)); if (at) { u.uHit.value.copy(at); wave.set(0); wave.to = 14; if (still.matches) wave.set(99); } else { u.uA.value.copy(u.uB.value); wave.set(99); } const i = blades.findIndex(b => !b.cover && b.c === c); blades.forEach((b, j) => { b.pop.to = j === i ? 1 : 0; }); stir(); }

  /* ---------- touch ---------- */
  const ray = new T.Raycaster(), nd = new T.Vector2(), zones = [], ZM = new T.MeshBasicMaterial({ visible: false });
  const zone = (b, to) => { const m = new T.Mesh(new T.PlaneGeometry((b[2] - b[0]) * k, (b[3] - b[1]) * k), ZM); m.position.set(X((b[0] + b[2]) / 2), Y((b[1] + b[3]) / 2), .003); m.userData.go = to; S.add(m); zones.push(m); };
  zone(M.N.news, ['news']); zone(M.N.scan, ['scan']); zone(M.N.decor, ['decor']); zone([200, 585, 390, 844], ['room']); zone([0, 700, 390, 900], ['room']);
  const back = new T.Mesh(new T.PlaneGeometry(1.2, 2.3), ZM); back.position.set(0, 1.6, .01); S.add(back);
  const floorP = new T.Plane(V(0, 1, 0), 0); let g = null, tap = null;
  const cast = (e, l) => { const r = canvas.getBoundingClientRect(); nd.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(nd, cam); return l ? ray.intersectObjects(l, false) : null; };
  const K = () => 844 / canvas.getBoundingClientRect().height, hits = () => [...items.values()].filter(q => q.mesh && !q.leaving && q.on.to).map(q => q.hit);
  const ground = e => { cast(e); const v = V(0, 0, 0); return ray.ray.intersectPlane(floorP, v) ? v.applyMatrix4(rm.inv) : null; };
  const down = e => { if (g || (e.button ?? 0) > 0) return; try { canvas.setPointerCapture(e.pointerId); } catch { /* fine */ } tap = null; g = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, mode: null, vx: 0, vy: 0, o: [orbit.y.x, orbit.x.x] }; stir();
    if (st.at === 'room') { const h = cast(e, hits())[0], q = h && items.get(h.object.userData.id), v = q && ground(e); if (v) { g.it = q; g.p0 = v; g.s = [q.x.x, q.z.x]; } } };
  const move = e => { stir(); if (!g) { if (e.pointerType === 'mouse' && st.at === 'home') { const r = canvas.getBoundingClientRect(); tilt.x.to = ((e.clientX - r.left) / r.width - .5) * .07; tilt.y.to = ((e.clientY - r.top) / r.height - .5) * .035; } return; } if (e.pointerId !== g.id) return;
    const s = K(), dx = (e.clientX - g.x) * s, dy = (e.clientY - g.y) * s, now = performance.now(), dt = Math.max(1, now - (g.lt || now - 16)); g.vx = mix(g.vx, (e.clientX - g.lx) * s / dt, .5); g.vy = mix(g.vy, (e.clientY - g.ly) * s / dt, .5); g.lx = e.clientX; g.ly = e.clientY; g.lt = now;
    if (!g.mode && Math.hypot(dx, dy) > 8) { const hz = Math.abs(dx) > Math.abs(dy); g.mode = st.at === 'room' ? (g.it && !g.it.pile && show === 'before' && on.move ? 'item' : 'orbit') : st.at === 'home' ? (rm ? 'pull' : 'none') : st.at === 'books' && hz ? 'page' : st.at === 'scan' || hz ? 'none' : 'close'; if (g.mode === 'item') { g.it.up = true; g.it.x.held = g.it.z.held = true; on.grab?.(g.it.id); } if (g.mode === 'pull') on.peek?.(); }
    if (g.mode === 'pull') { p.room.held = true; p.room.x = clamp(Math.hypot(dx, dy) / 430); p.room.v = 0; }
    if (g.mode === 'close') { const q = p[st.at]; q.held = true; q.x = clamp(1 - Math.max(0, dy) / 520, .02, 1); q.v = 0; }
    if (g.mode === 'orbit') { orbit.y.set(clamp(g.o[0] - dx * .004, -.8, .5)); orbit.x.set(clamp(g.o[1] + dy * .003, -.45, .7)); }
    if (g.mode === 'item') { const v = ground(e); if (v) { const q = on.move(g.it.id, (g.s[0] + v.x - g.p0.x) / IN, (g.s[1] + v.z - g.p0.z) / IN); if (q) { g.it.x.set(q.x * IN); g.it.z.set(q.y * IN); } } }
    if (g.mode === 'page') { const b = books[st.book]; if (!b.leaves) return; if (dx < 0 && b.page < b.leaves.length - 1) { const l = b.leaves[b.page]; l.s.held = true; l.s.x = clamp(-dx / 330); l.s.v = 0; } else if (dx > 0 && b.page > 0) { const l = b.leaves[b.page - 1]; l.s.held = true; l.s.x = clamp(1 - dx / 330); l.s.v = 0; } } };
  const up = e => { if (!g || e.pointerId !== g.id) return; const s = K(), dx = (e.clientX - g.x) * s, h = g, m = g.mode; g = null; stir();
    if (m === 'pull') { p.room.held = false; if (e.type === 'pointerup' && (p.room.x > .28 || Math.hypot(h.vx, h.vy) > .5)) go('room'); else p.room.to = 0; }
    if (m === 'close') { p[st.at].held = false; if (e.type === 'pointerup' && (p[st.at].x < .74 || h.vy > .55)) go('home'); else p[st.at].to = 1; }
    if (m === 'item') { h.it.up = false; h.it.x.held = h.it.z.held = false; on.moved?.(h.it.id, e.type === 'pointercancel'); }
    if (m === 'page') { books[st.book].leaves?.forEach(l => { l.s.held = false; }); turn(Math.abs(dx) > 90 || Math.abs(h.vx) > .35 ? (dx < 0 ? 1 : -1) : 0); }
    if (!m && e.type === 'pointerup') tap = { it: h.it, x: e.clientX, y: e.clientY }; };
  // Taps act on the click, not on lifting the finger: iPhone only lets the camera and motion sensors start from a click.
  const click = e => { const t = tap; tap = null; if (!t) return; e = { clientX: t.x, clientY: t.y };
    if (st.at === 'home') { const q = cast(e, [...books.map(b => b.hit), nTop, ...blades.map(b => b.m), cb, frameHit, ...zones])[0]; const to = !q ? ['books', 0] : q.object === frameHit ? ['room'] : q.object.userData.go; if (on.tap?.(...to) !== false) go(...to); }
    else if (st.at === 'books') { const b = canvas.getBoundingClientRect(), y = (e.clientY - b.top) / b.height; if (y < .1) go('home'); else turn((e.clientX - b.left) / b.width < .3 ? -1 : 1); }
    else if (st.at === 'news') { const q = cast(e, [nTop, nBot])[0]; if (q) { const y = (1 - q.uv.y) * 2460, l = links.find(l => y >= l[0] && y < l[1]); if (l) on.story?.(l[2]); } }
    else if (st.at === 'decor') { const q = cast(e, blades.map(b => b.m))[0], b = q && blades[q.object.userData.blade]; if (b && !b.cover) { paint(b.c, V(cam.position.x + (q.point.x - cam.position.x) * 2, q.point.y + .25, 0)); on.paint?.(b.name, b.c); } }
    else if (st.at === 'room') { if (t.it) on.item?.(t.it.id, !!t.it.pile); else if (cast(e, [back])[0]) go('home'); } };
  const EV = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up], ['click', click]]; for (const [n, f] of EV) canvas.addEventListener(n, f); canvas.style.touchAction = 'none';
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (alive) on.lost?.(); });

  /* ---------- drawing ---------- */
  let last = 0, raf = 0, W = 0, H = 0; const size = () => { const w = canvas.clientWidth || 390, h = canvas.clientHeight || 844; if (w !== W || h !== H) { W = w; H = h; R.setPixelRatio(clamp(devicePixelRatio || 1, 1.5, 2.5)); R.setSize(w, h, false); asp = w / h; } };
  const springs = () => [...Object.values(p), ...Object.values(orbit), ...Object.values(tilt), wave, ...blades.map(b => b.pop), ...books.flatMap(b => b.leaves?.map(l => l.s) || []), ...[...items.values()].flatMap(q => [q.x, q.z, q.r, q.on])];
  const step = dt => { for (const s of springs()) s.step(dt); }, draw = () => { size(); pose(); arrange(); R.render(S, cam); };
  const tick = t => { raf = requestAnimationFrame(tick); const dt = Math.min(.034, (t - last) / 1000 || .016); last = t; if (!ready) return; if (!g && t > wake && canvas.clientWidth === W && canvas.clientHeight === H && !springs().some(s => s.x !== s.to)) return; step(dt); draw(); };
  const fonts = document.fonts ? Promise.all([`40px ${SERIF}`, `500 40px ${SANS}`].map(f => document.fonts.load(f, 'Books'))).catch(() => {}) : Promise.resolve(); fonts.then(() => { if (alive) for (const t of redraw) t.again(); });
  const api = { go, turn, paint, setRoom, setStyles, state: st, p, setNews: l => { stories = l; nt.again(); }, page: () => [st.book, books[st.book].page],
    // wait for the pictures, then for the furniture in the room (not for ever), and show the first frame
    async start({ from = 'home' } = {}) { await Promise.all([Promise.all(waits), Promise.race([fonts, new Promise(r => setTimeout(r, 2500))])]); if (rm) { rm.floor.again(); } if (from === 'room') await Promise.race([Promise.allSettled([...items.values()].map(q => models.get(q.model))), new Promise(r => setTimeout(r, 6000))]); if (!alive) return; if (from === 'room' && rm && !still.matches) { p.room.set(1); for (const q of items.values()) q.on.set(q.on.to); } if (st.at === 'room') p.room.to = 1; else p.room.to = 0; draw(); await new Promise(r => setTimeout(r, 60)); ready = true; stir(); raf = requestAnimationFrame(tick); },
    dispose() { if (!alive) return; alive = false; ready = false; cancelAnimationFrame(raf); for (const [n, f] of EV) canvas.removeEventListener(n, f); for (const t of [...redraw]) t.gone(); S.traverse(o => { o.geometry?.dispose(); if (o.material) { for (const q of Object.values(o.material.uniforms || {})) q.value?.isTexture && q.value.dispose(); o.material.dispose(); } }); R.dispose(); R.forceContextLoss(); },
    _: { step, draw, items, S, cam, springs, get rm() { return rm; }, stop() { ready = false; cancelAnimationFrame(raf); }, run() { ready = true; raf = requestAnimationFrame(tick); } } };
  return api;
}
