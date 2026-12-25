// Decor: styles with their colors and materials, and advice sized to the scanned room (rugs, curtains, art,
// lighting, paint, plants). Sizes follow common designer rules of thumb; all numbers are in inches unless named.
import { ROOM } from './rooms.js';
const S = (name, fits, colors, materials, pieces, tip) => ({ name, fits: fits.split(' '), colors: colors.split(' '), materials, pieces, tip });
export const STYLES = [
  S('Scandinavian', 'sleep living dining work kids kitchen', '#f4f1ec #d9d4cc #a8b5a2 #c9a27e #3b3b3b', 'light oak, wool, linen, white walls', 'a pale wood bench, a sheepskin throw, one sculptural pendant', 'Keep surfaces clear: one object per shelf foot.'),
  S('Japandi', 'sleep living dining work fitness', '#ece6dc #c8bba7 #7d7464 #3f4a3c #1f1f1d', 'ash, rattan, paper, stone', 'a low platform bed, a paper lantern, a wabi-sabi ceramic', 'Choose low furniture and leave the walls mostly bare.'),
  S('Mid-century modern', 'living dining work sleep', '#efe7d6 #d38b3c #2f6c6a #7a4b2a #232323', 'walnut, teak, brass, molded plastic', 'tapered-leg sideboard, a globe pendant, an atomic clock', 'Mix one saturated accent with warm wood.'),
  S('Modern farmhouse', 'kitchen dining living entry sleep', '#f7f5f0 #d6cfc4 #8b8378 #556b5d #2b2b2b', 'reclaimed wood, black iron, shiplap', 'a trestle table, black metal pendants, a woven basket wall', 'Repeat black metal three times across the room.'),
  S('Industrial', 'living work kitchen hobby industrial', '#e5e2dd #9a9a96 #6b4f3a #2f2f2f #b5651d', 'raw steel, concrete, leather, brick', 'a metal-frame shelf, Edison bulbs, a leather chair', 'Warm it up with one big rug and plenty of plants.'),
  S('Bohemian', 'living sleep hobby outdoor', '#f2e6d8 #d98b5f #b5523b #5b7f5f #e0b43c', 'rattan, macrame, kilim, terracotta', 'a layered rug, a hanging chair, a wall of plants', 'Layer patterns in one color family.'),
  S('Coastal', 'living sleep bath outdoor dining', '#fbfaf7 #dfe9ec #9cc3cf #3d6e8a #d8c4a5', 'whitewashed wood, jute, linen, glass', 'a jute rug, a slipcovered sofa, driftwood mirror', 'Keep window treatments sheer to let light in.'),
  S('Traditional', 'living dining sleep work worship', '#f3ece1 #c9b28f #7b2d26 #2c3e50 #b8860b', 'cherry, mahogany, damask, brass', 'a rolled-arm sofa, table lamps in pairs, framed art', 'Use symmetry: pairs of lamps, chairs and art.'),
  S('Transitional', 'living dining sleep work hospitality', '#f5f3ef #d1ccc4 #9a958d #5d6d7e #2e2e2e', 'oak, linen, polished nickel', 'a clean-lined sofa, a round mirror, a neutral rug', 'Stick to two finishes for all metal.'),
  S('Minimalist', 'sleep living work fitness', '#ffffff #f0f0f0 #bdbdbd #757575 #212121', 'matte lacquer, concrete, plain cotton', 'hidden storage, a single statement light', 'Everything has a closed home; nothing lives on the floor.'),
  S('Maximalist', 'living dining play hospitality', '#2d1e2f #c33c54 #f4b942 #2a7f62 #f1e3d3', 'velvet, lacquer, patterned paper', 'a gallery wall, a jewel-toned sofa, bold wallpaper', 'Pick one color to repeat in every pattern.'),
  S('Art deco', 'dining living hospitality bath', '#1b1b2f #c9a227 #f5f0e1 #2e5e4e #8a1c35', 'brass, velvet, marble, mirror', 'a fluted cabinet, a scalloped chair, geometric tile', 'Gold accents work best in threes.'),
  S('Hollywood regency', 'sleep living hospitality', '#fdf6f0 #e8b4bc #1d1d1d #c5a253 #3f6e8c', 'lacquer, gold leaf, mirror, silk', 'a tufted headboard, mirrored nightstands', 'Use one high-gloss piece as the star.'),
  S('Rustic', 'living sleep outdoor dining', '#efe6da #b08d57 #6f4e37 #4b5d3a #2b2016', 'pine, stone, wrought iron, wool', 'a log side table, a stone hearth, a plaid throw', 'Balance heavy wood with light walls.'),
  S('Cottagecore', 'sleep kitchen dining kids', '#fbf5ea #e9c8c1 #a7bfa0 #d9b26f #6b5a4e', 'painted wood, floral cotton, wicker', 'a floral armchair, open shelves with crockery', 'Florals on textiles, plain walls.'),
  S('French country', 'kitchen dining sleep', '#f6f1e7 #d8c3a5 #8aa0b8 #b85c38 #3c3c3c', 'distressed wood, toile, terracotta', 'a carved bench, linen curtains, copper pots', 'Soft blues with warm wood.'),
  S('Mediterranean', 'living dining outdoor bath', '#faf3e3 #e2b07a #c2552d #2e6f95 #3e3a2f', 'terracotta, plaster, wrought iron, tile', 'arched mirror, patterned tile, olive tree', 'Lime-wash or plaster walls give the texture.'),
  S('Southwestern', 'living sleep outdoor', '#f3e2c7 #d27d46 #a63d2f #3f7a78 #4a3728', 'adobe, leather, woven wool', 'a Navajo-style rug, a leather sling chair', 'Earth tones with one turquoise accent.'),
  S('Contemporary', 'living work sleep hospitality retail', '#f7f7f5 #cfcfcb #8c8c88 #1e1e1e #d4af37', 'glass, chrome, lacquer, wool', 'a low sectional, an oversized abstract', 'Large scale art, few accessories.'),
  S('Modern organic', 'living sleep dining bath', '#f2eee8 #d8cbb8 #a89276 #6e7b5c #2f2a24', 'oak, travertine, boucle, clay', 'a curved sofa, a travertine side table, ceramic lamps', 'Favor curves and natural edges.'),
  S('Wabi-sabi', 'sleep living fitness', '#ede7de #c7b8a3 #8c7b67 #5a5045 #2b2722', 'limewash, raw clay, linen, aged wood', 'hand-thrown pottery, a weathered stool', 'Imperfect, handmade, and few.'),
  S('Eclectic', 'living play hobby', '#f1ebe3 #2b4c7e #e07a5f #81b29a #f2cc8f', 'mixed woods, vintage finds', 'one antique, one modern classic, one handmade piece', 'Tie mixed pieces together with a shared color.'),
  S('Shabby chic', 'sleep bath kids', '#fbf7f2 #efd9d6 #d4c5b0 #a7b6a8 #8c7a6b', 'chalk paint, lace, distressed white wood', 'a painted dresser, a ruffled duvet', 'Keep the palette soft and pale.'),
  S('Grandmillennial', 'dining sleep living', '#f8f2e8 #2f5d50 #c86b5a #e6c07b #3a3f58', 'chintz, needlepoint, rattan, brass', 'a skirted table, blue-and-white ceramics', 'Pattern on pattern, kept in one palette.'),
  S('Tropical', 'outdoor living bath hospitality', '#f6f3e9 #4f7942 #e7b75f #1f5f5b #c0582f', 'bamboo, rattan, palm prints', 'a rattan chair, a big palm, banana-leaf print', 'Big leafy plants are the decor.'),
  S('Nautical', 'kids bath outdoor', '#ffffff #1d3557 #e63946 #a8dadc #f1faee', 'rope, brass, painted wood', 'striped textiles, a ship-lamp', 'Navy and white with one red accent.'),
  S('Gothic', 'sleep living hobby', '#1c1c1c #4b2e39 #6b6b6b #8b0000 #c0a060', 'dark wood, velvet, black iron', 'a velvet chair, candelabras, dark walls', 'Dark walls make small rooms feel deeper, not smaller.'),
  S('Retro 70s', 'living play hobby', '#f3e1c3 #d98c3c #a24c2a #6b8e23 #4a3b2a', 'shag, smoked glass, chrome, cord', 'a low lounge chair, a smoked-glass table', 'Rounded shapes and warm oranges.'),
  S('Kids playful', 'kids play education', '#fffaf0 #ffd166 #ef476f #06d6a0 #118ab2', 'washable paint, felt, birch ply', 'low open shelves, a reading tent, a chalk wall', 'Everything a child uses at their own height.'),
  S('Spa', 'bath fitness health', '#f7f7f4 #dcd7cd #a9b7a8 #6e8b87 #3d3d3d', 'teak, river stone, waffle cotton, matte ceramic', 'a teak stool, rolled towels, a eucalyptus bundle', 'Hide every bottle you can.'),
  S('Professional', 'work education health retail public industrial', '#f6f6f4 #d4d7db #5e7287 #2b3a4a #c7a64a', 'laminate, steel, acoustic felt, glass', 'acoustic panels, task lights, a plant per desk cluster', 'Light at 4000K and panels on hard walls cut glare and echo.'),
  S('Warm hospitality', 'hospitality dining worship public', '#f4ede3 #c49a6c #7f4f24 #3e5641 #1f1f1f', 'walnut, leather, brass, wool', 'warm wall sconces, upholstered banquettes', 'Light low and warm: 2700K, many small sources.'),
];
const ft = n => { n = Math.round(n); const f = Math.floor(n / 12), i = n % 12; return f ? (i ? `${f} ft ${i} in` : `${f} ft`) : `${i} in`; };
const RUGS = [[24, 36], [36, 60], [48, 72], [60, 96], [72, 108], [96, 120], [108, 144], [120, 168]];
const rugFor = (w, d, maxW, maxD) => RUGS.find(([a, b]) => b >= Math.max(w, d) && a >= Math.min(w, d) && Math.max(a, b) <= Math.max(maxW, maxD) && Math.min(a, b) <= Math.min(maxW, maxD)) || RUGS.filter(([a, b]) => Math.max(a, b) <= Math.max(maxW, maxD) && Math.min(a, b) <= Math.min(maxW, maxD)).pop();
const rugName = r => r ? `${Math.round(r[0] / 12)} x ${Math.round(r[1] / 12)} ft` : null;
// Wall length around the room (outline if it has one).
export function perimeter(room) { if (room.poly) { let p = 0; for (let i = 0; i < room.poly.length; i++) { const a = room.poly[i], b = room.poly[(i + 1) % room.poly.length]; p += Math.hypot(b[0] - a[0], b[1] - a[1]); } return p; } return 2 * (room.W + room.L); }
export function floorArea(room) { let a = room.W * room.L; for (const c of room.cuts || []) a -= (c.x1 - c.x0) * (c.y1 - c.y0); return Math.max(0, a); }
// Advice for this room: each card has a title, the numbers, and the why.
export function advice(room) {
  const type = ROOM[room.kind] || null, group = type?.group || 'living', its = room.items, find = (...t) => its.filter(i => t.includes(i.type)), sq = floorArea(room) / 144, H = room.ceiling || 96, out = [];
  const maxW = room.W - 24, maxD = room.L - 24;
  if (room.outdoor) { // no curtains or paint: shade, light, something underfoot and plants
    const solid = (room.edges || []).filter(e => ['house', 'fence', 'railing', 'hedge'].includes(e.kind)).reduce((n, e) => n + (e.side % 2 ? room.L : room.W), 0) || Math.max(room.W, room.L);
    const rug = rugFor(Math.min(maxW, maxD) * .6, Math.max(maxW, maxD) * .6, maxW, maxD);
    if (rug) out.push({ t: 'Outdoor rug', n: rugName(rug), why: 'A rug made for outdoors marks out the sitting spot. Leave bare paving around it so water drains.' });
    out.push({ t: 'String lights', n: `About ${Math.ceil(solid / 12 * 1.1)} ft`, why: 'Run them along the sides that have a wall, fence or rail. Use lights and plugs rated for outdoors.' });
    out.push({ t: 'Shade', n: sq > 80 ? 'A 7 to 9 ft umbrella or a shade sail' : 'A small clamp-on or half umbrella', why: 'Shade over the seats makes the space usable at midday. Weigh the base down against wind.' });
    out.push({ t: 'Planters', n: `${Math.max(2, Math.min(8, Math.round(sq / 30)))} pots in two or three heights`, why: 'Group them in corners so the middle stays open. Check the weight limit on a balcony or deck.' });
    if ((room.clutter || []).length) out.push({ t: 'Things on the ground', n: `${room.clutter.length} spot${room.clutter.length > 1 ? 's' : ''}`, why: 'A lidded deck box or a bench with storage keeps toys and cushions dry and off the floor.' });
    return out;
  }
  // rugs
  const sofa = find('couch')[0], bed = find('bed')[0], table = find('dining')[0];
  if (sofa) { const r = rugFor(sofa.w + 12, sofa.d + 40, maxW, maxD); if (r) out.push({ t: 'Rug for the seating', n: rugName(r), why: `At least ${ft(sofa.w + 12)} wide, so the front legs of the ${sofa.name.toLowerCase()} and every chair sit on it. Leave 12 to 18 in of bare floor at the walls.` }); }
  if (bed) { const r = rugFor(bed.w + 36, bed.d * .67 + 18, maxW, maxD); if (r) out.push({ t: 'Rug under the bed', n: rugName(r), why: `It should show 18 to 24 in on each side of the bed (${ft(bed.w)} wide) and start a little in front of the nightstands.` }); }
  if (table) { const r = rugFor(table.w + 48, table.d + 48, maxW, maxD); if (r) out.push({ t: 'Rug under the table', n: rugName(r), why: `24 in past every edge (${ft(table.w + 48)} x ${ft(table.d + 48)}), so chairs stay on it when pulled out.` }); }
  if (!sofa && !bed && !table && sq > 30) { const r = rugFor(Math.min(maxW, maxD) * .6, Math.max(maxW, maxD) * .6, maxW, maxD); if (r) out.push({ t: 'Area rug', n: rugName(r), why: 'Leave 12 to 18 in of floor showing around it so the room still reads as one space.' }); }
  // curtains
  for (const [i, w] of (room.windows || []).entries()) {
    const rod = w.width + 20, panels = Math.max(2, Math.ceil(rod * 2 / 50)), len = [84, 95, 96, 108, 120].find(l => l >= H - 6) || 120;
    out.push({ t: room.windows.length > 1 ? `Curtains, window ${i + 1}` : 'Curtains', n: `${ft(rod)} rod, ${panels} panels 50 in wide, ${len} in long`, why: `Rod 8 to 12 in past each side of the ${ft(w.width)} window and 4 to 6 in below the ceiling makes the window look bigger. Panels together should be about twice the rod.` });
  }
  // art
  const anchor = sofa || bed || find('dresser', 'side', 'bench').find(i => i.w >= 24); // nothing narrow, and never over a TV
  if (anchor) { const a = Math.round(anchor.w * .66), lo = Math.round(anchor.w * .57), hi = Math.round(anchor.w * .75); out.push({ t: `Art over the ${anchor.name.toLowerCase()}`, n: `${ft(lo)} to ${ft(hi)} wide, about ${ft(a)}`, why: `Two thirds of the piece below it. Hang the bottom edge 8 to 10 in above it (${ft(anchor.h + 9)} from the floor).` }); }
  else out.push({ t: 'Art on an open wall', n: 'Center at 57 in from the floor', why: 'Gallery height: the middle of the art, or of a group of frames, at eye level.' });
  // lighting
  const lm = type?.lm || 15, total = Math.round(sq * lm / 50) * 50, bulbs = Math.max(1, Math.round(total / 800)), K = ['kitchen', 'bath', 'work', 'education', 'health', 'retail', 'industrial', 'utility', 'hobby'].includes(group) ? (group === 'industrial' || group === 'utility' ? '4000 to 5000K' : '3500 to 4000K') : group === 'dining' ? '2700 to 3000K' : '2700K';
  out.push({ t: 'Lighting', n: `About ${total.toLocaleString()} lumens: ${bulbs} bulb${bulbs > 1 ? 's' : ''} of 800 lm, ${K}`, why: `${type?.name || 'This room'} wants about ${lm} lumens per sq ft over ${Math.round(sq)} sq ft. Split it across three layers: overhead, a lamp where you read or work, and one accent light.` });
  // paint
  const wall = perimeter(room) * H / 144 - (room.doors || []).length * 21 - (room.windows || []).reduce((n, w) => n + w.width * 48 / 144, 0), gal = Math.ceil(wall * 2 / 350 * 4) / 4, ceil = Math.ceil(sq * 2 / 350 * 4) / 4;
  out.push({ t: 'Paint', n: `${gal} gal for the walls, ${ceil} gal for the ceiling`, why: `${Math.round(wall)} sq ft of wall at ${ft(H)} high, two coats at about 350 sq ft a gallon. A sample patch of 2 x 2 ft, seen morning and evening, is worth the quart.` });
  // plants and mirrors
  const win = (room.windows || []).length, n = Math.max(1, Math.min(6, Math.round(sq / 50)));
  if (!['bath', 'utility', 'industrial', 'storage'].includes(group) || win) out.push({ t: 'Plants', n: `${n} plant${n > 1 ? 's' : ''}`, why: win ? `${win} window${win > 1 ? 's' : ''}: near the glass, fiddle-leaf fig, bird of paradise or olive tree; further in, rubber plant or monstera.` : 'No window found: snake plant, ZZ plant and pothos cope with low light.' });
  if (sq < 110 || ['entry', 'bath'].includes(group)) out.push({ t: 'Mirror', n: win ? 'Across from or beside the window' : 'On the longest wall', why: 'It bounces light back into the room and makes a small room read larger.' });
  if ((room.clutter || []).length) { const cl = room.clutter, ftq = cl.reduce((n, c) => n + (c.x1 - c.x0) * (c.y1 - c.y0), 0) / 144, what = [...new Set(cl.map(c => c.name || 'things'))].slice(0, 3); out.push({ t: 'Things on the floor', n: `${cl.length} pile${cl.length > 1 ? 's' : ''}, about ${ftq < 10 ? ftq.toFixed(1) : Math.round(ftq)} sq ft`, why: `${what.join(', ')} on the floor are not furniture, so the layouts leave them out. Ideas on the Room screen shows where each kind could live in this room.` }); }
  return out;
}
// Styles that suit the room, shuffled with a seed so "Shuffle" brings a new set.
export function stylesFor(room, seed = 0) {
  const g = ROOM[room.kind]?.group || 'living', fit = STYLES.filter(s => s.fits.includes(g)), pool = fit.length >= 3 ? fit : STYLES; let x = seed * 9301 + 49297;
  return [...pool].sort(() => ((x = (x * 9301 + 49297) % 233280) / 233280) - .5).slice(0, 3);
}
export { ft as feetInches };
