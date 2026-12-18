// Draws the floor plan as SVG. One unit is one inch.
import { cat } from './catalog.js';
import { rect, tucked } from './engine.js';
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const M = 16;
function body(it) {
  const { w, d, type } = it, x = -w / 2, y = -d / 2, R = (a, b, c, e, r = 1.5, k = 'ln') => `<rect class="${k}" x="${a}" y="${b}" width="${Math.max(0, c)}" height="${Math.max(0, e)}" rx="${r}"/>`;
  const base = ['plant', 'lamp', 'stool', 'bin'].includes(type) ? `<ellipse class="bd" rx="${w / 2}" ry="${d / 2}"/>` : R(x, y, w, d, ['couch', 'armchair', 'chair'].includes(type) ? 4 : 1.5, 'bd');
  const more = {
    bed: () => (w > 44 ? R(x + 4, y + 4, w / 2 - 6, 14, 3) + R(2, y + 4, w / 2 - 6, 14, 3) : R(x + 5, y + 4, w - 10, 14, 3)) + `<path class="ln" d="M${x} ${y + 25}H${-x}"/>`,
    couch: () => R(x + 7, y + 9, w - 14, d - 10, 2) + `<path class="ln" d="M0 ${y + 9}V${-y - 1}"/>`, armchair: () => R(x + 5, y + 8, w - 10, d - 9, 2), chair: () => `<path class="ln" d="M${x + 2} ${y + 4.5}H${-x - 2}"/>`,
    dresser: () => `<path class="ln" d="M${x} ${-y - 4}H${-x}"/>`, wardrobe: () => `<path class="ln" d="M${x} ${-y - 4}H${-x}M0 ${-y - 4}V${-y}"/>`, shelf: () => `<path class="ln" d="M${x} ${-y - 2.5}H${-x}"/>`,
    stove: () => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(p => `<circle class="ln" cx="${p[0] * w / 4}" cy="${p[1] * d / 4}" r="4"/>`).join(''), sink: () => R(x + 5, y + 6, w - 10, d - 11, 3),
    fridge: () => `<path class="ln" d="M${x} ${-y - 4}H${-x}"/>`, tub: () => R(x + 4, y + 4, w - 8, d - 8, 9), toilet: () => `<ellipse class="ln" cy="5" rx="${w / 3}" ry="${d / 3.2}"/>`, tv: () => `<path class="ln" style="stroke-width:2.5" d="M${x + 5} ${y + 4}H${-x - 5}"/>`,
    desk: () => `<path class="ln" d="M${x + 14} ${y + 5}h${Math.max(4, w - 28)}"/>`,
  }[type]; return base + (more ? more() : '');
}
const pos = it => `transform:translate(${it.x}px,${it.y}px)`;
function label(it, fs) {
  const r = rect(it), W = r.x1 - r.x0, H = r.y1 - r.y0, words = it.name.split(' '), long = it.name.length * fs * .56;
  const turn = long > W && H > W, across = turn ? H : W, up = turn ? W : H; let lines = [it.name];
  if (long > across && words.length > 1) { const m = Math.ceil(words.length / 2); lines = [words.slice(0, m).join(' '), words.slice(m).join(' ')]; }
  const need = Math.max(...lines.map(l => l.length)) * fs * .56; let s = fs;
  if (need > across) s = fs * across / need; if (s * 1.15 * lines.length > up) s = up / (1.15 * lines.length);
  if (s < fs * .72) return '';
  return `<text style="font-size:${s}px" ${turn ? 'transform="rotate(-90)"' : ''}>${lines.map((l, i) => `<tspan x="0" y="${(i - (lines.length - 1) / 2) * s * 1.08 + s * .34}">${esc(l)}</tspan>`).join('')}</text>`;
}
const turnOf = it => `transform:rotate(${(it.spin ?? it.r) * 90}deg)`;
function opening(room, o, kind, i, edit) {
  if (o.at) { // on a wall of a room of any shape: drawn where it is, along that wall
    const w = o.width, s = -w / 2, { x, y, a } = o.at, flip = o.at.ox * Math.cos((a + 90) * Math.PI / 180) + o.at.oy * Math.sin((a + 90) * Math.PI / 180) > 0;
    return `<g class="op ${kind}" data-op="${kind}:${i}" transform="translate(${x} ${y}) rotate(${a})${flip ? ' scale(1 -1)' : ''}" ${edit ? `tabindex="0" role="button" aria-label="${kind === 'door' ? 'Door' : 'Window'}"` : ''}>` +
      `<rect class="hit" x="${s}" y="-14" width="${w}" height="20"/><rect class="gap" x="${s}" y="-5" width="${w}" height="5.6"/>` +
      (kind === 'door' ? `<path class="sw" d="M${s} 0V${w}A${w} ${w} 0 0 0 ${s + w} 0"/>` : `<path class="gl" d="M${s} -3.7H${s + w}M${s} -1H${s + w}"/>`) + '</g>';
  }
  const a = o.pos - o.width / 2, w = o.width, t = ['translate(0 0)', `translate(${room.W} 0) rotate(90)`, `translate(${room.W} ${room.L}) rotate(180)`, `translate(0 ${room.L}) rotate(270)`][o.wall];
  const s = o.wall > 1 ? (o.wall === 2 ? room.W : room.L) - a - w : a;
  return `<g class="op ${kind}" data-op="${kind}:${i}" transform="${t}" ${edit ? `tabindex="0" role="button" aria-label="${kind === 'door' ? 'Door' : 'Window'} on wall ${o.wall + 1}"` : ''}>` +
    `<rect class="hit" x="${s}" y="-14" width="${w}" height="20"/><rect class="gap" x="${s}" y="-5" width="${w}" height="5.6"/>` +
    (kind === 'door' ? `<path class="sw" d="M${s} 0V${w}A${w} ${w} 0 0 0 ${s + w} 0"/>` : `<path class="gl" d="M${s} -3.7H${s + w}M${s} -1H${s + w}"/>`) + '</g>';
}
export const feet = v => { v = Math.round(v); return `${Math.floor(v / 12)}′${v % 12 ? ' ' + v % 12 + '″' : ''}`; };
// Blue painter's tape around the biggest clear area, the way you would mark it out on a real floor.
function tape(c, fs) {
  if (!c || c.sqft < 6) return ''; const w = c.x1 - c.x0, h = c.y1 - c.y0, k = 3, s = (x, y, a, b, r) => `<rect x="${x}" y="${y}" width="${a}" height="${b}" transform="rotate(${r} ${x + a / 2} ${y + b / 2})"/>`;
  const a = feet(w) + ' × ' + feet(h), tall = w < a.length * fs * .75;
  return `<g class="tape"><rect class="wash" x="${c.x0}" y="${c.y0}" width="${w}" height="${h}"/>${s(c.x0 - 2, c.y0 + 1, w + 5, k, .4)}${s(c.x0 - 4, c.y1 - k - 1, w + 6, k, -.3)}${s(c.x0 + 1, c.y0 - 3, k, h + 5, .3)}${s(c.x1 - k - 1, c.y0 - 1, k, h + 5, -.4)}` +
    `<text style="font-size:${fs * 1.3}px" transform="translate(${c.x0 + w / 2} ${c.y0 + h / 2})${tall ? ' rotate(-90)' : ''}"><tspan x="0" y="0">${a}</tspan><tspan x="0" y="${fs * 1.35}" class="sub" style="font-size:${fs}px">${Math.round(c.sqft)} sq ft clear</tspan></text></g>`;
}
// Corners cut out of the room: drawn as solid wall around blank space, so the floor shows its true shape.
function cutouts(room, edit) {
  return (room.cuts || []).map((c, i) => { if (c.auto) return '';
    const e = 5, on = [c.x0 <= 1, c.y0 <= 1, c.x1 >= room.W - 1, c.y1 >= room.L - 1], o = (b, v) => b ? v : 0;
    const wall = { x: c.x0 - o(on[0], e), y: c.y0 - o(on[1], e), X: c.x1 + o(on[2], e), Y: c.y1 + o(on[3], e) }, hole = { x: c.x0 + (on[0] ? -e - 1 : e), y: c.y0 + (on[1] ? -e - 1 : e), X: c.x1 + (on[2] ? e + 1 : -e), Y: c.y1 + (on[3] ? e + 1 : -e) };
    const R = (r, k) => `<rect class="${k}" x="${r.x}" y="${r.y}" width="${Math.max(0, r.X - r.x)}" height="${Math.max(0, r.Y - r.y)}"/>`;
    return `<g class="cut" data-cut="${i}" ${edit ? `tabindex="0" role="button" aria-label="Cut-out corner ${i + 1}"` : ''}>${R(wall, 'wall')}${R(hole, 'gap')}</g>`;
  }).join('');
}
// Clothes, bags and other things lying on the floor: hatched amber patches with a dashed edge, under the furniture.
// Tap one (when editing) to change it back to furniture if the scan got it wrong.
function clutter(room, fs, edit) {
  const c = room.clutter || []; if (!c.length) return '';
  return `<defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#f6e3c0"/><path d="M0 0V6" stroke="#d9a650" stroke-width="2.2"/></pattern></defs><g class="clut" aria-label="Clutter on the floor">` +
    c.map((q, i) => `<g class="cl" data-cl="${i}" ${edit ? `tabindex="0" role="button" aria-label="Clutter: ${esc(q.name || 'things')}. Tap to change."` : ''}><rect x="${q.x0}" y="${q.y0}" width="${q.x1 - q.x0}" height="${q.y1 - q.y0}" rx="3"/>${q.x1 - q.x0 > fs * 4.5 && q.y1 - q.y0 > fs * 1.6 ? `<text style="font-size:${fs * .8}px" x="${(q.x0 + q.x1) / 2}" y="${(q.y0 + q.y1) / 2}">${esc(q.name || 'things')}</text>` : ''}</g>`).join('') + '</g>';
}
export function draw(room, items, { px = 350, clear, edit = false, sel, marks } = {}) {
  const vw = room.W + M * 2, vh = room.L + M * 2, maxH = px * 1.22, scale = Math.min(px / vw, maxH / vh), fs = 11 / scale;
  const num = [[room.W / 2, -8], [room.W + 9, room.L / 2], [room.W / 2, room.L + 13], [-9, room.L / 2]];
  const cls = it => `it${it.id === sel ? ' sel' : ''}${it.locked ? ' lk' : ''}${marks?.has(it.id) ? ' mv' : ''}`;
  let grid = ''; for (let x = 12; x < room.W; x += 12) grid += `M${x} 0V${room.L}`; for (let y = 12; y < room.L; y += 12) grid += `M0 ${y}H${room.W}`;
  return `<svg class="plan${edit ? ' edit' : ''}" viewBox="${-M} ${-M} ${vw} ${vh}" style="height:${Math.round(vh * scale)}px" role="group" aria-label="Floor plan, ${feet(room.W)} by ${feet(room.L)}">` +
    (room.poly ? (() => { const d = 'M' + room.poly.map(p => p.join(' ')).join('L') + 'Z', id = 'rp' + Math.round(room.W * 7 + room.L); // a room of any shape: its outline is the wall
      return `<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs><path class="wall outline" d="${d}"/><path class="floor" d="${d}"/><path class="grid" d="${grid}" clip-path="url(#${id})"/>`; })()
      : `<rect class="wall" x="-5" y="-5" width="${room.W + 10}" height="${room.L + 10}"/><rect class="floor" width="${room.W}" height="${room.L}"/><path class="grid" d="${grid}"/>`) +
    room.doors.map((o, i) => opening(room, o, 'door', i, edit)).join('') + room.windows.map((o, i) => opening(room, o, 'window', i, edit)).join('') +
    (room.poly ? [] : num).map((p, i) => `<text class="wn" style="font-size:${fs * .95}px" x="${p[0]}" y="${p[1] + (i % 2 ? fs * .33 : 0)}">${i + 1}</text>`).join('') +
    cutouts(room, edit) + clutter(room, fs, edit) +
    `<g class="tapes">${tape(clear, fs)}</g>` +
    [...items].sort((a, b) => tucked(b, items) - tucked(a, items)).map(it => `<g class="${cls(it)}" data-id="${it.id}" style="${pos(it)}" ${edit ? `tabindex="0" role="button" aria-label="${esc(it.name)}"` : ''}><g class="sh" style="${turnOf(it)}">${body(it)}</g><g class="lb">${tucked(it, items) ? '' : label(it, fs)}</g></g>`).join('') + '</svg>';
}
// Slide the pieces already on screen to a new arrangement.
export function slide(svg, room, items, opts) {
  const tmp = document.createElement('div'); tmp.innerHTML = draw(room, items, opts);
  const seen = new Set();
  for (const g of tmp.querySelectorAll('.it')) {
    const id = g.dataset.id, o = svg.querySelector(`.it[data-id="${id}"]`); seen.add(id);
    if (!o) { g.classList.add('new'); svg.append(g); continue; }
    o.setAttribute('class', g.getAttribute('class')); o.style.transform = g.style.transform; o.querySelector('.lb').innerHTML = g.querySelector('.lb').innerHTML;
    const a = parseFloat(o.querySelector('.sh').style.transform.slice(7)) || 0, b = parseFloat(g.querySelector('.sh').style.transform.slice(7)) || 0;
    o.querySelector('.sh').style.transform = `rotate(${a + ((b - a) % 360 + 540) % 360 - 180}deg)`;
  }
  for (const o of svg.querySelectorAll('.it')) if (!seen.has(o.dataset.id)) o.remove();
  svg.querySelector('.tapes').innerHTML = tmp.querySelector('.tapes').innerHTML;
}
