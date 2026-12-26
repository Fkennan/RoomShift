// Fingers on the camera picture: dragging a wall, a corner, the ceiling line, a piece, or a piece's edges; tapping names
// and sizes. The drawing itself is marks.js.
import { Lens, paint, hit } from './marks.js';
import { moveEdge, moveCorner, heightOf } from './fix.js';
import { edgesOf } from './ring.js';
import { keepIn, rect } from './engine.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), copy = o => JSON.parse(JSON.stringify(o));
// How a picture fills its frame: as big as possible without cutting off more than a sliver. Returns { x, y, k }.
export const place = (W, H, w, h, most = 1.16) => { const a = Math.min(w / W, h / H), b = Math.max(w / W, h / H), k = Math.min(b, a * most); return { k, x: (w - W * k) / 2, y: (h - H * k) / 2 }; };
export const lensOf = (room, v, box) => { const [zx, zy] = room.zoom || [1, 1], [ox, oy] = room.org || [0, 0]; return new Lens({ ...v, x: v.x * zx + ox, y: v.y * zy + oy, z: v.z * Math.sqrt(zx * zy) }, box); };
// o.get() -> { room, view, box, w, h, pic } or null. o.change(room before) after a finished drag. o.open(what) for a tap on a label.
export function editor(canvas, o) {
  let sel = null, hot = [], d = null, dpr = 1; const stick = o.stick || (() => {});
  const draw = () => {
    const q = o.get(); if (!q) return; dpr = Math.min(2.5, devicePixelRatio || 1); const W = Math.round(q.w * dpr), H = Math.round(q.h * dpr); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const g = canvas.getContext('2d'), L = lensOf(q.room, q.view, q.box); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, q.w, q.h); hot = paint(g, q.room, L, q.w, q.h, sel, { seen: q.seen, top: q.top, bottom: q.bottom, keep: q.keep }).hot;
    if (q.pic) { g.globalCompositeOperation = 'destination-over'; g.drawImage(q.pic, q.box.x, q.box.y, q.view.W * q.box.k, q.view.H * q.box.k); g.globalCompositeOperation = 'source-over'; }
    if (d?.go && d.h.r && q.pic) { // a magnifier, because the finger hides the point
      const [x, y] = d.at || d.h.p, R = 54, cx = clamp(x, R + 6, q.w - R - 6), cy = y - 112 > R ? y - 112 : y + 112, z = 2.2; g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip(); g.translate(cx - x * z, cy - y * z); g.scale(z, z); g.drawImage(q.pic, q.box.x, q.box.y, q.view.W * q.box.k, q.view.H * q.box.k); g.restore(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke(); g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx - 9, cy); g.lineTo(cx + 9, cy); g.moveTo(cx, cy - 9); g.lineTo(cx, cy + 9); g.stroke();
    }
  };
  const at = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const down = e => { if (d) return; const q = o.get(); if (!q || (e.button ?? 0) > 0) return; const [x, y] = at(e), h = hit(hot, x, y); d = { id: e.pointerId, x, y, h, q }; try { canvas.setPointerCapture(e.pointerId); } catch { /* fine */ } if (!q.edit) return;
    if (h) { d.before = copy(q.room); d.L = lensOf(q.room, q.view, q.box); } };
  const start = () => { // what the finger holds on to: a spot on the floor under the thing it touched
    const { L, h, before: r } = d; if (h.kind === 'ceiling') return false; if (h.kind === 'wall' || h.kind === 'length') { const e = edgesOf(r)[h.wall], ray = L.ray(d.x, d.y), den = ray[0] * e.n[0] + ray[1] * e.n[1], t = den ? ((e.a[0] - L.x) * e.n[0] + (e.a[1] - L.y) * e.n[1]) / den : 0, p = t > 0 ? [L.x + ray[0] * t, L.y + ray[1] * t] : [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2]; d.p = L.at(...p, 0); d.e = e; sel = { wall: h.wall }; return !!d.p; }
    if (h.kind === 'corner' || h.kind === 'top') { d.p = h.p; sel = { wall: h.wall }; return true; }
    const it = r.items.find(i => i.id === h.id); if (!it || h.pile !== undefined) return false; sel = { id: it.id }; d.it = it; d.p = h.kind === 'foot' || h.kind === 'lid' ? h.p : L.at(it.x, it.y, 0); return !!d.p; };
  const tall = (sx, sy, X, Y) => { const { L } = d, r = L.ray(sx, sy), m = r[0] * r[0] + r[1] * r[1], t = ((X - L.x) * r[0] + (Y - L.y) * r[1]) / m; return t > 0 ? L.z + r[2] * t : null; };
  const move = e => {
    if (!d || e.pointerId !== d.id || !d.h || !d.before) return; const [x, y] = at(e); if (!d.go) { if (Math.hypot(x - d.x, y - d.y) < 7) return; if (!start()) { d.before = null; return; } d.go = true; }
    const { L, h, q } = d, sx = d.p[0] + x - d.x, sy = d.p[1] + y - d.y, room = q.room; d.at = [sx, sy]; const f = L.level(sx, sy), r = copy(d.before);
    if (h.kind === 'wall' || h.kind === 'length') { if (!f) return; moveEdge(r, h.wall, -((f[0] - d.e.a[0]) * d.e.n[0] + (f[1] - d.e.a[1]) * d.e.n[1])); }
    else if (h.kind === 'corner') { if (!f) return; moveCorner(r, h.v, ...f); }
    else if (h.kind === 'top') { const z = tall(sx, sy, ...h.xy); if (z === null) return; r.H = clamp(Math.round(z), 72, 300); }
    else { const it = r.items.find(i => i.id === h.id), b = rect(d.it);
      if (h.kind === 'lid') { const z = tall(sx, sy, ...h.xy); if (z === null) return; it.h = clamp(Math.round(z), 2, heightOf(r)); }
      else if (!f) return;
      else if (h.kind === 'foot') { const o2 = [[b.x1, b.y1], [b.x0, b.y1], [b.x0, b.y0], [b.x1, b.y0]][h.v], s = [[-1, -1], [1, -1], [1, 1], [-1, 1]][h.v], X = clamp(f[0], 0, r.W), Y = clamp(f[1], 0, r.L), w = Math.max(5, (X - o2[0]) * s[0]), l = Math.max(5, (Y - o2[1]) * s[1]); it.x = o2[0] + s[0] * w / 2; it.y = o2[1] + s[1] * l / 2; [it.w, it.d] = (it.r % 2 ? [l, w] : [w, l]).map(v => Math.round(v * 2) / 2); keepIn(r, it); }
      else { it.x = f[0]; it.y = f[1]; keepIn(r, it); stick(r, it); } }
    for (const k of Object.keys(room)) delete room[k]; Object.assign(room, r); draw();
  };
  const up = e => {
    if (!d || e.pointerId !== d.id) return; const { h, go, before, q, x, y } = d; d = null;
    if (go) { if (e.type === 'pointercancel') { for (const k of Object.keys(q.room)) delete q.room[k]; Object.assign(q.room, before); } else o.change?.(before, sel); draw(); return; }
    if (e.type === 'pointercancel') return; if (!q.edit) { sel = !h ? null : h.id !== undefined ? { id: h.id } : h.wall !== undefined ? { wall: h.wall } : null; o.wake?.(h, x, y); return; }
    if (!h) sel = null; else if (h.kind === 'ceiling') o.open?.({ wall: h.wall, key: 'h' }); else if (h.pile !== undefined) o.open?.({ pile: h.pile, key: h.key }); else if (h.kind === 'size') o.open?.({ id: h.id, key: h.key }); else if (h.kind === 'length') { sel = { wall: h.wall }; o.open?.({ wall: h.wall }); } else if (h.id !== undefined) { sel = { id: h.id }; if (h.kind === 'name') o.open?.({ id: h.id, key: h.key || 'name' }); } else sel = sel?.wall === h.wall && h.kind === 'wall' ? null : { wall: h.wall }; o.pick?.(sel); draw();
  };
  const EV = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up]]; for (const [n, f] of EV) canvas.addEventListener(n, f); canvas.style.touchAction = 'none';
  return { draw, get sel() { return sel; }, set sel(v) { sel = v; }, get busy() { return !!d?.go; }, get hot() { return hot; }, end() { for (const [n, f] of EV) canvas.removeEventListener(n, f); } };
}
