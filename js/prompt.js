// Turns a plain sentence into goals and rules the layout engine understands. Runs on the phone.
import { CATALOG } from './catalog.js';
import { GOALS } from './engine.js';
const WORDS = {
  open: /\b(open (floor|space|area|up|feel)|more open|opened up|more (floor|room|space)\b(?! (for|to) (store|guests|work))|floor space|spacious|roomier|bigger|larger|less (crowded|cramped|cluttered)|crowded|cramped|empty space|free up|play (area|space)|yoga|work ?out|exercise|dance)/,
  counter: /\b(counter|counters|countertops?|counter ?tops?|prep (space|area)|work surface|surface (space|area)|cook|cooking|baking|bake)\b/,
  storage: /\b(storage|store|storing|stash|put away|organi[sz]e|declutter|clutter|closet space|shelf space|places? for (my )?(stuff|things|clothes))\b/,
  flow: /\b(walk|walking|walkway|pathway|path|flow|get around|move around|bump|trip over|squeeze past)\b/,
  work: /\b(work(space| space|station)?(?! ?out)|working from home|study|studying|homework|office|focus|productiv\w+)\b/,
  light: /\b(light|lighter|brighter|bright|daylight|sunlight|sunny|natural light)\b/,
  social: /\b(guests?|friends|hang ?out|social|entertain\w*|party|hosting|host|seating|gather\w*)\b/,
  sleep: /\b(sleep|sleeping|restful|calm|calmer|relax\w*|cozy|cosy|feng shui)\b/,
  tv: /\b(tv|television|movies?|gaming|watch)\b/,
  conv: /\b(conversations?|conversational|chat|chatting|talk|talking|face each other|facing each other|sitting area|seating area|lounge area|cozy corner|reading nook)\b/,
  zones: /\b(zones?|zoning|separate (the )?(work|sleep|play)\w*|divide (up )?the room|different areas|areas? for|big room|large room|open[- ]plan|studio apartment|studio flat|bedsit)\b/,
  sym: /\b(symmetr\w+|balanced|balance|formal|mirror(ed)? (layout|image)|matching sides)\b/,
  hug: /\b(against the walls?|along the walls?|wall[- ]hugging|hug the walls?|push(ed)? (everything |it all |it )?(to|against) the walls?|center clear|centre clear|clear (the )?(middle|center|centre)|perimeter)\b/,
  float: /\b(float\w*|away from the walls?|off the walls?|pull(ed)? (it |them )?(out|away)|in the middle of the room|center of the room|centre of the room|furniture islands?|island layout)\b/,
  traffic: /\b(traffic|flow first|main path|clear paths?|straight path|straight line|direct path)\b/,
  wheel: /\b(wheelchairs?|walkers?|mobility|accessib\w+|ada|rollator|scooter|disabled|disabilit\w+|handicap\w*|aging in place|elderly|seniors?|grandparents?)\b/,
  kids: /\b(kids?|child|children|childproof|toddlers?|babies|baby|baby-?proof|crawl\w*|nursery|kid-?safe|safe for (the )?(kids|children|baby))\b/,
  pets: /\b(pets?|dogs?|cats?|puppy|puppies|kitten|kittens)\b/,
  multi: /\b(multi-?function\w*|multi-?purpose|dual[- ]purpose|tiny|small space|small apartment|dorm|space[- ]saving|compact|studio apartment|do (it )?all)\b/,
};
const items = Object.entries(CATALOG).flatMap(([t, c]) => c.words.map(w => [w, t])).sort((a, b) => b[0].length - a[0].length);
const IT = '(' + items.map(i => i[0].replace(/ /g, '\\s+')).join('|') + ')s?';
const type = w => items.find(i => i[0] === w.replace(/\s+/g, ' ') || i[0] + 's' === w)?.[1];
const ART = '(?:the |my |our |that |this |a |an |another |one more |extra |second )?(?:\\w+ )??', ART2 = '(?:the |my |our |a |an )?';
export function parse(text) {
  let s = ' ' + text.toLowerCase().replace(/[’‘]/g, "'").replace(/[^\w\s'.,-]/g, ' ').replace(/\s+/g, ' ') + ' ';
  const p = { goals: {}, lock: [], remove: [], add: [], near: [], unlock: [] };
  const take = (re, fn) => { s = s.replace(new RegExp(re, 'g'), (...m) => fn(...m) === false ? m[0] : ' ; '); };
  const more = (first, key) => { // "keep the bed and desk where they are"
    const t = type(first); if (t && !p[key].includes(t)) p[key].push(t);
  };
  const LIST = `${IT}(?:(?:,| and|, and| or) ${ART2}${IT})?(?:(?:,| and|, and| or) ${ART2}${IT})?`;
  const lists = (verbs, key) => take(`\\b(?:${verbs}) ${ART}${LIST}\\b( space| area| room| top)?`, (m, a, b, c, tail) => { if (tail) return false; [a, b, c].forEach(x => x && more(x, key)); });
  take(`${ART}${IT} (?:has to|have to|needs to|should|must|to|goes|go|be)?\\s*(?:go|be|sit|stay|moved)?\\s*(near|by|next to|beside|under|close to|facing|away from|far from) ${ART}(window|door|${IT})s?\\b`, (m, a, rel, b) => {
    const A = type(a), B = b === 'window' || b === 'door' ? b : type(b); if (!A || !B || A === B) return false;
    p.near.push({ item: A, to: B, away: /away|far/.test(rel) });
  });
  lists("don't move|do not move|dont move|can't move|cannot move|cant move|without moving|keep|leave|not moving", 'lock');
  take(`${ART}${IT} (?:stays|can't move|cannot move|has to stay|must stay|needs to stay)`, (m, a) => { more(a, 'lock'); });
  lists('get rid of|getting rid of|remove|take out|ditch|toss|lose|throw out|sell|without', 'remove');
  lists('add|adding|fit in|fit|squeeze in|make room for|room for|space for|need|want|put in', 'add');
  lists('can move|okay to move|ok to move|move', 'unlock');
  p.add = p.add.filter(t => !p.remove.includes(t) && t !== 'counter');
  if (/\b(don't|do not|dont|without) (move|moving) (anything|any furniture|furniture)\b/.test(s)) p.lockAll = true;
  let found = [];
  for (const [k, re] of Object.entries(WORDS)) {
    const m = re.exec(s); if (!m) continue;
    const pre = s.slice(Math.max(0, m.index - 24), m.index);
    if (/(don't care about|do not care about|don't need|not worried about|no need for)( more| extra)? ?$/.test(pre)) continue;
    found.push({ k, at: m.index, boost: /(mostly|mainly|most important|especially|priority|a lot more|much more|way more) ?(is |more )?$/.test(pre) });
  }
  // "open space for yoga" and "space to work" style overlaps
  if (found.some(f => f.k === 'counter' || f.k === 'storage') && !/\b(open|floor|crowded|cramped|spacious)\b/.test(s)) found = found.filter(f => f.k !== 'open');
  found.sort((a, b) => b.boost - a.boost || a.at - b.at).forEach((f, i) => p.goals[f.k] = i ? .6 : 1);
  if (p.goals.work && !p.near.length && /\b(near|by|next to|facing) (the |a )?window/.test(s)) p.near.push({ item: 'desk', to: 'window', away: false });
  p.ok = !!(Object.keys(p.goals).length || p.remove.length || p.add.length || p.near.length);
  return p;
}
const nm = t => CATALOG[t]?.label.toLowerCase() || t;
export function chips(p) {
  return [
    ...Object.entries(p.goals).sort((a, b) => b[1] - a[1]).map(([k]) => ({ key: 'goals', val: k, text: GOALS[k] })),
    ...p.near.map(n => ({ key: 'near', val: n, text: `${CATALOG[n.item].label} ${n.away ? 'away from' : 'near'} the ${nm(n.to)}` })),
    ...p.lock.map(t => ({ key: 'lock', val: t, text: `Keep the ${nm(t)} where it is` })),
    ...p.remove.map(t => ({ key: 'remove', val: t, text: `Take out the ${nm(t)}` })),
    ...p.add.map(t => ({ key: 'add', val: t, text: `Fit in: ${nm(t)}` })),
    ...(p.lockAll ? [{ key: 'lockAll', val: true, text: 'Nothing moves' }] : []),
  ];
}
// Ideas that need no furniture moving, based on the goal and the small things seen in the scan.
export function tips(room, plan) {
  const g = Object.keys(plan.goals), s = room.small || {}, out = [], sum = grp => Object.values(s).filter(v => v.group === grp), count = a => a.reduce((n, v) => n + v.n, 0), has = t => room.items.some(i => i.type === t);
  const list = a => a.slice(0, 3).map(v => v.n > 1 ? `${v.n} ${v.label}s` : v.label).join(', ');
  const ctr = sum('counter').sort((a, b) => b.area * b.n - a.area * a.n), dk = sum('desk'), free = a => a.reduce((n, v) => n + v.area * v.n, 0);
  if (g.includes('counter')) {
    if (free(ctr) >= .5) out.push(`The scan saw ${list(ctr)} out on surfaces. Moving them to a shelf or cabinet frees roughly ${free(ctr).toFixed(1)} sq ft.`);
    if (has('sink')) out.push('An over-the-sink cutting board adds about 2 sq ft of prep space with no floor used.');
    if (has('stove')) out.push('A stovetop cover turns the stove into counter when every burner is off and cool.');
    out.push('A wall-mounted drop-leaf shelf folds flat when you are done with it.');
  }
  const floor = room.clutter || [], ft = Math.round(floor.reduce((n, c) => n + (c.x1 - c.x0) * (c.y1 - c.y0), 0) / 144), what = [...new Set(floor.map(c => c.name || 'things'))];
  if (ft >= 2 && (g.includes('open') || g.includes('flow') || g.includes('storage'))) out.push(`Picking up the ${what.slice(0, 2).join(' and ')} on the floor frees about ${ft} sq ft${what.includes('clothes') ? '. A hamper and a few wall hooks give clothes a place to land' : ''}.`);
  if (g.includes('storage') || g.includes('open')) {
    if (count(sum('shoes')) > 2) out.push(`${count(sum('shoes'))} shoes were out on the floor. A tilt-out shoe cabinet is only about 7 in deep.`);
    if (count(sum('books')) > 5) out.push('Loose books fit on a single picture ledge or a shelf mounted above the door.');
    if (count(sum('bags')) > 1) out.push(`Bags and coats (${list(sum('bags'))}) can go on hooks behind the door.`);
    if (has('bed')) out.push('Under-bed drawers hold about as much as a small dresser. Bed risers add 3 to 8 in if it sits too low.');
  }
  if (g.includes('open')) out.push('Mounting the TV, lamps or nightstands on the wall clears floor without losing their use.');
  if (g.includes('storage')) out.push('Go up before you go out: anchor tall shelves to the wall studs, and keep heavy things on the bottom.');
  if (g.includes('work')) { if (free(dk) > 2) out.push('A monitor arm or riser frees the desk space under the screen.'); out.push('Put the desk side-on to the window to cut screen glare.'); }
  if (g.includes('flow')) out.push('Aim for 36 in on main paths and at least 24 in beside the bed.');
  if (g.includes('light')) out.push('A mirror across from the window bounces daylight deeper into the room.');
  if (g.includes('sleep')) out.push('Keep chargers and screens out of arm’s reach of the bed.');
  if (g.includes('social')) out.push('Seats work best 4 to 8 ft apart, with a surface within reach of each one.');
  if (g.includes('tv')) out.push('Sit about 1.5 times the screen’s diagonal away: around 7 ft for a 55 in TV.');
  if (room.outdoor) { // indoor advice makes no sense out here
    const hot = room.items.some(i => i.outdoor === 'grill' || i.outdoor === 'firepit');
    return [hot && 'Keep the grill or fire pit well clear of walls, railings and anything overhead. Check your building’s or town’s rule; many ask for 10 ft.', floor.length && 'Toys and loose things fit in a lidded deck box.', g.includes('open') && 'Folding or stacking chairs free the floor when nobody is using them.', 'Leave about 3 ft to walk from the door to the seats.'].filter(Boolean).slice(0, 4);
  }
  return out.slice(0, 4);
}
