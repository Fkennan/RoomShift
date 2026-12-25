// Picks the single most useful thing to ask the person next. Pure: everything it knows comes in `state`.
// state = { live, heading, sides, wallAz[4], unc: {W, L}, size: {W, L}, open: [{az, widthIn}], taped: {}, asked: [ids], dark, floor }
// Returns { id, kind: 'walk' | 'light' | 'tilt' | 'loop' | 'yesno' | 'tape', text, why, wall, az, axis } or null.
export const TARGET = .005, MOST = 5;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const NAMES = ['the wall you faced first', 'the wall to the right of your first wall', 'the wall behind where you began', 'the wall to the left of your first wall'];
export function where(az, heading) { const r = wrap(az - heading) * 180 / Math.PI; return Math.abs(r) < 45 ? 'in front of you' : Math.abs(r) > 135 ? 'behind you' : r > 0 ? 'on your right' : 'on your left'; }
// How much of each side's doubt is too much, as a share of the room's size across it.
const weak = (s, ext) => s.se / Math.max(.1, ext);
export function next(state) {
  const { live, heading = 0, sides = [], wallAz = [0, Math.PI / 2, Math.PI, -Math.PI / 2], unc, size, open = [], taped = {}, asked = [], dark = 0, floor = 1, ext = [1, 1, 1, 1] } = state;
  const had = id => asked.includes(id), others = asked.filter(id => !id.startsWith('tape')).length, side = k => live ? `the wall ${where(wallAz[k], heading)}` : NAMES[k];
  const done = unc && Math.max(unc.W, unc.L) <= TARGET;
  if (!live && asked.filter(id => id.startsWith('open')).length < 2) for (const o of open) { const id = `open:${o.k}`; if (!had(id)) return { id, kind: 'yesno', wall: o.k, az: o.az, at: o.at, text: `I see a wide opening in ${side(o.k)}. Is the space past it part of this room?`, why: 'If not, the room is closed off straight across the opening.' }; }
  if (done) return null;
  if (dark > .25 && !had('light')) return { id: 'light', kind: 'light', text: 'It is too dark to see well. Turn on a light.', why: 'Dark views cannot be measured.' };
  if (floor < .4 && !had('floor')) return { id: 'floor', kind: 'tilt', text: 'Tilt the phone down so the floor shows.', why: 'The floor is what sizes are measured from.' };
  if (others < MOST - 2) {
    const bad = sides.map(s => ({ s, v: weak(s, ext[s.k]) })).filter(x => !had(`wall:${x.s.k}`) && (x.s.n < (live ? 3 : 10) || x.v > (live ? .08 : .025))).sort((a, b) => b.v - a.v)[0];
    if (bad) { const k = bad.s.k; return { id: `wall:${k}`, kind: 'walk', wall: k, az: wallAz[k], text: bad.s.n < 3 ? `I have not seen ${side(k)} yet. Walk toward it with the floor in view.` : `I can't see where ${side(k)} ends. Walk along it with the floor in view.`, why: 'Too little of where that wall meets the floor has been seen.' }; }
  }
  if (live || !unc) return null;
  // no camera measurement is good to half a percent: ask for a tape, one length first, the shakier one
  const axis = ['W', 'L'].filter(a => !taped[a] && unc[a] > TARGET).sort((a, b) => unc[b] - unc[a] || size[b] - size[a])[0];
  if (axis) {
    const [from, to] = axis === 'W' ? [3, 1] : [2, 0];
    return { id: `tape:${axis}`, kind: 'tape', axis, az: wallAz[axis === 'W' ? 1 : 0], text: `Use a tape measure: how far is it from ${NAMES[from]} to ${NAMES[to]}?`, why: `The camera could be off by about ${Math.max(1, Math.round(unc[axis] * 100))}% here.` };
  }
  return null;
}
// A tape answer far from anything the camera saw is more likely the wrong wall or a typing slip.
export const believable = (inches, estimate) => inches > 24 && inches < 3000 && inches / estimate > .7 && inches / estimate < 1.4;
