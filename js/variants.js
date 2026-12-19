// The variant layer. Nothing here is stored: a variant is a kind plus four small choices (width step, material,
// style or grade, configuration), written into its id as "kindId~s.m.y.c" (one base-36 digit each, 0 = the plain kind).
// Names, sizes and counts are worked out when asked. Every list is chosen for the kind of thing it applies to, and
// widths are clamped to sizes that exist in shops (no 90-inch nightstands).
let K = {}, IDS = null, grow = null;
// furniture.js hands over its kinds and a function that adds the rest of the families the first time they are needed.
export const bind = (k, g) => { K = k; grow = g; IDS = null; TOTAL = 0; INFO.clear(); POST = null; };
export const ensure = () => { if (grow) { const g = grow; grow = null; g(); IDS = null; TOTAL = 0; POST = null; } };
const ids = () => (ensure(), IDS ||= Object.keys(K));

const ERA = ['mid-century', 'Scandinavian', 'industrial', 'farmhouse', 'Japandi', 'traditional', 'modern', 'rustic', 'art deco', 'coastal', 'bohemian', 'minimalist', 'transitional', 'craftsman', 'French country', 'Danish modern', 'Victorian', 'Hollywood regency'];
const OAK = { oak: 1, walnut: 1, maple: 1, cherry: 1, ash: 1, birch: 1, pine: 1, mahogany: 1, bamboo: 1 };
// Styles that clash with a material do not combine: no velvet industrial, no brass farmhouse.
const BAN = {
  industrial: /velvet|rattan|bamboo|boucle|chenille|linen|cherry|mahogany|wicker|seagrass/, farmhouse: /velvet|chrome|brass|acrylic|glass-top|marble|boucle/, Japandi: /chrome|brass|velvet|leather|faux|acrylic|mahogany|chenille/,
  Scandinavian: /mahogany|chrome|brass|velvet|faux|cherry|chenille/, 'mid-century': /chrome|boucle|acrylic|wicker|seagrass|reclaimed|galvanized/, traditional: /acrylic|bamboo|boucle|rattan|galvanized|concrete|seagrass/, rustic: /chrome|acrylic|velvet|boucle|brass|glass-top|marble|powder/,
  'art deco': /rattan|bamboo|reclaimed|galvanized|wicker|corduroy|seagrass|pine|concrete/, coastal: /velvet|mahogany|chrome|brass|leather|faux|galvanized/, bohemian: /chrome|acrylic|galvanized|concrete|stainless/, minimalist: /mahogany|cherry|velvet|chenille|rattan|wicker|reclaimed|brass/,
  transitional: /rattan|reclaimed|galvanized|wicker|seagrass/, craftsman: /velvet|chrome|acrylic|boucle|rattan|glass-top|wicker|bamboo/, 'French country': /chrome|acrylic|galvanized|concrete|stainless|bamboo|boucle/, 'Danish modern': /chrome|acrylic|velvet|mahogany|wicker|galvanized|concrete/,
  Victorian: /acrylic|bamboo|boucle|rattan|galvanized|concrete|chrome|stainless|seagrass|corduroy/, 'Hollywood regency': /rustic|reclaimed|bamboo|rattan|galvanized|pine|concrete|wicker|corduroy|seagrass|stainless/,
};
const L = s => s.split(',').map(x => x.trim());
const GRADE = L('light-duty, standard, heavy-duty, commercial-grade, compact, extra-wide, portable, wall-mounted');
const MAT = {
  case: L('oak, walnut, painted white, black-stained, reclaimed wood, metal-frame'),
  seat: L('leather, velvet, linen, boucle, performance fabric'),
  bed: L('oak, walnut, pine, black metal, white metal, linen-upholstered, velvet-upholstered, rattan'),
  appl: L('stainless steel, black stainless, white, slate, panel-ready'),
  cab: L('white, gray, navy, sage green, natural oak, walnut, black'),
  plant: L('ceramic pot, terracotta pot, concrete pot, wicker basket, metal planter'),
  lamp: L('brass, black, white, wood, linen shade'),
  music: L('polished ebony, satin ebony, walnut, mahogany, white'),
  gear: L('black, gray, white, red, powder-coated steel'),
  metal: L('stainless steel, galvanized, black plastic, white plastic, wicker'),
  heavy: L('gray, black, white, stainless steel, safety yellow'),
  misc: L('natural wood, white, black, gray, stainless steel'),
};
const CFG = {
  case: [['', {}], ['with casters', { h: 3, heavy: .6 }]],
  seat: [['', {}], ['with ottoman', { d: 14 }, 'armchair chair'], ['with storage', { store: .3 }], ['with headrest', { h: 6 }, 'couch armchair chair']],
  bed: [['', {}], ['with headboard', { h: 18 }], ['with storage drawers', { store: .3, h: 6 }], ['with footboard', { d: 4, h: 6 }], ['with trundle', { d: 4 }]],
  appl: [['', {}], ['left-hand door', {}], ['right-hand door', {}], ['ADA height', { h: -4 }]],
  cab: [['', {}], ['left-hand', {}], ['right-hand', {}], ['with pull-out shelves', { store: .8 }]],
  plant: [['', {}], ['with saucer', { h: 1 }], ['on casters', { h: 3 }], ['on plant stand', { h: 14, w: 2, d: 2 }], ['with grow light', { h: 16 }]],
  lamp: [['', {}], ['dimmable', {}], ['with USB port', {}], ['with shelf', { w: 4 }]],
  music: [['', {}], ['with bench', { d: 14 }], ['with cover', {}], ['with humidity control', {}], ['with silent system', {}]],
  gear: [['', {}], ['folding', { d: -10 }], ['with console', { h: 6 }], ['commercial frame', { heavy: 1.5 }], ['with wheels', {}]],
  metal: [['', {}], ['with lid', { h: 1 }], ['on casters', { h: 3 }], ['pull-out', {}]],
  heavy: [['', {}], ['left-hand', {}], ['right-hand', {}], ['on casters', { h: 3 }], ['with cover', { h: 2 }]],
  misc: [['', {}], ['on locking casters', { h: 3 }]],
};
const STY = {
  case: ERA.slice(0, 4), seat: ERA.slice(0, 5), bed: ERA.slice(0, 5), appl: L('modern, professional, retro'), cab: L('shaker, flat-panel, raised-panel, slab, beadboard'),
  plant: ERA.slice(0, 4), lamp: ERA.slice(0, 4), music: L('studio, console, concert, vintage'), gear: GRADE.slice(0, 4), metal: GRADE.slice(0, 4), heavy: GRADE.slice(1, 5), misc: GRADE.slice(0, 3),
};
// Width steps as shares of the kind's width; index 0 is always the plain kind. Absolute limits per base type keep sizes real.
const STEP = { case: [1, .85, 1.15], seat: [1, .9, 1.12], bed: [1], appl: [1], cab: [1], plant: [1, .85, 1.2], lamp: [1, .85, 1.2], music: [1], gear: [1], metal: [1, .85, 1.2], heavy: [1], misc: [1, .88, 1.12] };
const LIM = {
  nightstand: [14, 30], side: [12, 30], coffee: [24, 60], dresser: [26, 72], wardrobe: [18, 72], shelf: [12, 96], desk: [30, 84], chair: [14, 32], armchair: [24, 46], couch: [48, 120], dining: [24, 120],
  stool: [11, 22], bench: [24, 72], tv: [30, 84], lamp: [8, 24], plant: [8, 48], box: [8, 48], bin: [8, 30], cart: [14, 48], bike: [30, 80], treadmill: [16, 84],
};
const HEAVY = new Set(['fridge', 'stove', 'dishwasher', 'washer', 'toilet', 'tub', 'radiator']);
const CASE = new Set(['nightstand', 'dresser', 'wardrobe', 'shelf', 'tv', 'desk', 'dining', 'coffee', 'side', 'box', 'cart']);
function clsOf(k) {
  const b = k.base;
  if (b === 'bed') return 'bed';
  if (b === 'couch' || b === 'armchair' || b === 'chair') return 'seat';
  if (b === 'bench' || b === 'stool') return /cushion|pouf|ottoman|upholster|padded|pew|banquette|bolster|bean/i.test(k.label) ? 'seat' : 'case';
  if (CASE.has(b)) return 'case';
  if (HEAVY.has(b)) return 'appl';
  if (b === 'counter' || b === 'sink') return /cabinet|base|counter|island|vanity|peninsula|bar|kitchen|cart|unit|peninsula/i.test(k.label) ? 'cab' : 'appl';
  if (b === 'plant') return 'plant';
  if (b === 'lamp') return 'lamp';
  if (b === 'piano') return /piano|organ|harpsichord|keyboard|harp/i.test(k.label) ? 'music' : 'misc';
  if (b === 'treadmill' || b === 'bike') return 'gear';
  if (b === 'bin') return 'metal';
  return k.fixed || k.heavy >= 4 ? 'heavy' : 'misc';
}
// Valid [style, material] index pairs per class, both counted from 0 = unspecified.
const CTX = {};
const ERAS = new Set(['case', 'seat', 'bed', 'plant', 'lamp']);
// Per class and base type: the style list (era styles start at a different place for each base type, so all of them are used), the pairs that make sense, the configurations.
function ctx(c, b) {
  const key = c + ':' + b; if (CTX[key]) return CTX[key];
  let sy = STY[c]; if (ERAS.has(c)) { let h = 7; for (const ch of b) h = (h * 31 + ch.charCodeAt(0)) % 997; sy = Array.from({ length: sy.length }, (_, j) => ERA[(h + j * 5) % ERA.length]); }
  const mt = MAT[c], out = [];
  for (let y = 0; y <= sy.length; y++) for (let m = 0; m <= mt.length; m++) if (!y || !m || !(BAN[sy[y - 1]] && BAN[sy[y - 1]].test(mt[m - 1]))) out.push([y, m]);
  const sw = new Set([...sy, ...mt].flatMap(x => x.toLowerCase().split(/[^a-z0-9]+/)).filter(w => w.length > 2 && !GENERIC.has(w)));
  return CTX[key] = { sw, re: new RegExp('\\b(?:' + [...sw].join('|') + ')\\b', 'g'), pc: {}, sy, mt, cf: CFG[c].filter(x => !x[2] || x[2].split(' ').includes(b)), P: out };
}
const GENERIC = new Set(['top', 'pot', 'the', 'and']);
const hasNum = k => /\d/.test(k.label);
// Distinct widths of a kind: [w, d] steps, plain first. Kinds that already say a size in their name stay at that size.
function sizes(k, c) {
  const st = hasNum(k) ? [1] : STEP[c], lim = LIM[k.base], out = [[k.w, k.d]], seen = new Set([k.w]);
  for (const f of st.slice(1)) {
    let w = Math.round(k.w * f); if (lim) w = Math.round(Math.min(Math.max(lim[1], k.w), Math.max(Math.min(lim[0], k.w), w))); if (seen.has(w) || Math.abs(w - k.w) < 2) continue; seen.add(w);
    out.push([w, Math.max(4, Math.round(k.d * (1 + (w / k.w - 1) * .35)))]);
  }
  return out;
}
// a style or material the name already says is not offered again
const said = (x, lw) => x && words(x).some(w => w.length > 2 && !GENERIC.has(w) && lw.includes(w));
function pairsFor(x, k) { const h = k.label.toLowerCase().match(x.re); if (!h) return x.P; const key = h.join(), lw = h; return (x.pc[key] ||= x.P.filter(([y, m]) => !said(x.sy[y - 1], lw) && !said(x.mt[m - 1], lw))); }
const INFO = new Map();
function info(id) {
  let i = INFO.get(id); if (i) return i; if (!K[id]) ensure(); const k = K[id]; if (!k) return null; const c = clsOf(k);
  INFO.set(id, i = { k, c, ...ctx(c, k.base), sz: sizes(k, c), n: 0 });
  i.P = pairsFor(i, k); i.n = i.sz.length * i.P.length * i.cf.length; return i;
}
let TOTAL = 0;
const countOf = id => { const k = K[id], c = clsOf(k), x = ctx(c, k.base); return (hasNum(k) ? 1 : sizes(k, c).length) * pairsFor(x, k).length * x.cf.length; };
export const kindCount = () => TOTAL ||= ids().reduce((s, id) => s + countOf(id), 0);
export const variantCount = id => info(id)?.n || 0;
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const enc = n => n.toString(36), dec = ch => parseInt(ch, 36);
export function axesOf(id) {
  const i = info(id); if (!i) return null;
  return { sizes: i.sz.map(([w, d]) => ({ w, d })), styles: ['', ...i.sy], materials: ['', ...i.mt], configs: i.cf.map(x => x[0]), ok: (y, m) => !y || !m || !(BAN[i.sy[y - 1]] && BAN[i.sy[y - 1]].test(i.mt[m - 1])) };
}
export const buildId = (kindId, s = 0, m = 0, y = 0, c = 0) => (s | m | y | c) ? `${kindId}~${enc(s)}.${enc(m)}.${enc(y)}.${enc(c)}` : kindId;
// One variant by its id, or the plain kind for an id with no "~".
export function variant(vid) {
  const at = vid.lastIndexOf('~'), id = at < 0 ? vid : vid.slice(0, at), i = info(id); if (!i) return null;
  if (at < 0) return { id: vid, kind: id, ...i.k };
  const p = vid.slice(at + 1).split('.'), s = dec(p[0]), m = dec(p[1]), y = dec(p[2]), c = dec(p[3]), sz = i.sz[s], sy = i.sy[y - 1] || '', mt = i.mt[m - 1] || '', cf = i.cf[c];
  if (!sz || !cf || (m && m > i.mt.length) || (y && y > i.sy.length) || (y && m && BAN[sy] && BAN[sy].test(mt))) return null;
  const mods = cf[1], k = i.k, lim = LIM[k.base], num = (a, b) => Math.max(4, Math.round(a + (b || 0))), cw = w => lim ? Math.min(w, Math.max(lim[1], k.w)) : w;
  const name = cap([sy, mt, /^[A-Z][a-z]/.test(k.label) && (sy || mt) ? k.label.charAt(0).toLowerCase() + k.label.slice(1) : k.label].filter(Boolean).join(' ')) + (s ? `, ${sz[0]} in wide` : '') + (cf[0] ? `, ${cf[0]}` : '');
  const o = { id: vid, kind: id, ...k, label: name, plain: false, variantOf: id, w: cw(num(sz[0], mods.w)), d: num(sz[1], mods.d), h: num(k.h, mods.h), style: sy, material: mt, config: cf[0] };
  if (mods.store != null) o.store = Math.max(k.store || 0, mods.store);
  if (mods.wall != null) o.wall = mods.wall;
  if (mods.heavy) o.heavy = (k.heavy || 1) * mods.heavy;
  return o;
}
// The kind, or any variant of one, by id.
export const kindOf = id => K[id] || (id && id.includes(':') ? (ensure(), K[id] || (id.includes('~') ? variant(id) : null)) : null);
// Variants of a kind in a sensible order (sizes, then styles, then materials, then configurations). Pages with from/limit.
export function variantsOf(id, from = 0, limit = 60) {
  const i = info(id); if (!i) return []; const P = i.P, nc = i.cf.length, out = [], per = P.length * nc;
  for (let n = from; n < Math.min(i.n, from + limit); n++) {
    const s = Math.floor(n / per), r = n % per, [y, m] = P[Math.floor(r / nc)], c = r % nc, v = variant(buildId(id, s, m, y, c)); if (v) out.push(v);
  }
  return out;
}
// Search without building anything: a word index of the kinds, and for the rest of the words, the choices each kind offers.
let POST = null;
const words = s => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
function post() {
  if (POST) return POST; POST = new Map(); const a = ids();
  for (let n = 0; n < a.length; n++) for (const w of new Set(words(K[a[n]].label))) { let l = POST.get(w); if (!l) POST.set(w, l = []); l.push(n); }
  return POST;
}
const SKIP = new Set(['in', 'inch', 'inches', 'wide', 'a', 'the', 'with', 'for', 'and', 'of']);
const starts = (text, t) => words(text).some(w => w.startsWith(t));
// Finds the axis choice of a kind that satisfies a word, as [axis, index], or null.
function axisFor(i, t) {
  if (/^\d+$/.test(t)) { const n = i.sz.findIndex(([w]) => w === +t); return n >= 0 ? ['s', n] : null; }
  let m = ['', ...i.mt].findIndex((x, n) => n && starts(x, t)); if (m > 0) return ['m', m];
  let y = ['', ...i.sy].findIndex((x, n) => n && starts(x, t)); if (y > 0) return ['y', y];
  const g = i.cf.findIndex((x, n) => n && starts(x[0], t)); if (g > 0) return ['c', g];
  return null;
}
// Results are plain kinds or the variant that matches the extra words; each is {id, label, base, w, d, h, ...}.
export function searchKinds(query, limit = 40, base) {
  const toks = words(query).filter(t => !SKIP.has(t)), a = ids();
  if (!toks.length) return a.filter(id => (!base || K[id].base === base) && K[id].plain && K[id].scan !== false).slice(0, limit).map(id => variant(id));
  const P = post(), hit = [];
  // the rarest word that names a kind picks the candidates; every other word must be in the name or be a choice the kind offers
  let pool = null;
  for (const t of toks) {
    // plain numbers (widths) never pick the pool: "48" would only find kinds with 48 in the name
    if (/^\d+$/.test(t)) continue;
    const set = new Set(); for (const [w, l] of P) if (w.startsWith(t)) for (const n of l) set.add(n);
    if (set.size && (!pool || set.size < pool.size)) pool = set;
  }
  const cand = pool ? [...pool] : a.map((_, n) => n);
  for (const n of cand) {
    const id = a[n], k = K[id]; if (base && k.base !== base) continue; const lab = words(k.label); let inLabel = 0, ax = null;
    for (const t of toks) {
      if (lab.some(w => w.startsWith(t))) { inLabel++; continue; }
      const i = ax ? ax.i : info(id), f = axisFor(i, t); if (!f) { inLabel = -1; break; }
      (ax ||= { i, s: 0, m: 0, y: 0, c: 0 })[f[0]] = f[1];
    }
    if (inLabel < 0) continue;
    let vid = ax ? buildId(id, ax.s, ax.m, ax.y, ax.c) : id;
    if (ax && !variant(vid)) { ax.m = 0; vid = buildId(id, ax.s, ax.m, ax.y, ax.c); }
    hit.push([(inLabel / toks.length) * 10 + (k.plain ? 2 : 0) + (k.scan !== false ? 1 : 0) - lab.length * .1 - (ax ? .5 : 0), vid]);
  }
  hit.sort((x, y) => y[0] - x[0]);
  return hit.slice(0, limit).map(h => variant(h[1])).filter(Boolean);
}
// Browsing: every kind belongs to one group, worked out from its name (first match wins), else from its base type.
const GROUPS = [
  ['accessibility', 'Accessibility', /wheelchair|walker|rollator|shower chair|transfer bench|lift chair|power scooter|\bada\b|accessible|roll-in|commode|bariatric|grab bar/i],
  ['medical', 'Medical and lab', /hospital|exam|dental|patient|surgical|operating|\bmri\b|\bct scan|x-ray|\blab\b|fume hood|autoclave|pharmacy|infusion|dialysis|phlebotomy|treatment|therapy|stretcher|gurney|care home|ultrasound|incubator|biosafety|specimen|audiolog|hearing booth|centrifuge|sharps|oxygen|crash cart|medication|nurses|iv pole|massage|chiropractic|acupuncture|waxing|facial bed|lash bed|spa treatment/i],
  ['worship', 'Worship and civic', /altar|pulpit|\bpew|baptis|choir|confession|mimbar|bimah|shrine|prayer|torah|tabernacle|menorah|votive|judge|witness|jury|council|voting|ballot|sacristy|credence|hymnal|kneeler|church|casket|memorial|butsudan/i],
  ['pets', 'Pets and animals', /\bdog\b|\bcat\b|\bpet\b|aquarium|\bbird|rabbit|reptile|litter|chicken|horse|hamster|guinea|terrarium|vivarium|turtle|snake|saddle|tack|kennel|hay feeder/i],
  ['kids', 'Kids and nursery', /kids|toddler|nursery|baby|crib|bassinet|stroller|diaper|montessori|changing table|toy|playpen|playard|play |sandbox|pikler|high chair|booster|car seat|kindergarten/i],
  ['school', 'School and library', /student|classroom|teacher|school|lecture|cubby|library|chalkboard|bleacher|lab station|auditorium|science cart|chromebook|locker/i],
  ['studio', 'Music, art and craft studio', /piano|organ|harp|drum|studio|recording|mixing|vocal|isolation booth|podcast|amp stack|\bdj\b|easel|kiln|pottery|sewing|loom|darkroom|photo|screen printing|letterpress|bookbinding|quilting|spinning|weaving|knitting|marimba|xylophone|timpani|cello|bass trap|acoustic|karaoke|jukebox|pinball|arcade|claw machine|laser cutter|cnc|3d printer|jewel|mosaic|candle-making|glass studio|sculpting|fabric|thread|dress form/i],
  ['gym', 'Gym and wellness', /gym|squat|power rack|dumbbell|kettlebell|weight|pilates|yoga|boxing|punching|heavy bag|climbing|sauna|plunge|hot tub|swim spa|elliptical|rowing|spin bike|assault bike|stair|smith machine|cable|lat pull|leg press|plyo|pull-up|inversion|barre|trampoline mini|golf simulator|batting|hangboard|campus board|crash mat|treadmill|exercise|stepper/i],
  ['garage', 'Garage and workshop', /garage|workbench|workshop|\bsaw\b|lathe|compressor|sedan|\bsuv\b|pickup|minivan|motorcycle|scooter|moped|\batv\b|\butv\b|snowmobile|jet ski|boat|canoe|paddleboard|trailer|mower|snowblower|tractor|tiller|wheelbarrow|dumpster|\bev charger|car lift|tire|water heater|furnace|boiler|air handler|heat pump|sump|well tank|softener|generator|wood stove|pellet stove|chimney|masonry|fireplace|welding|jointer|planer|milling|drill press|grinder|sander|dust collector|shop |creeper|jack|hoist|pallet|tool|cabinet.*flammable|paint locker|bench vise|engine/i],
  ['outdoor', 'Outdoor and garden', /patio|garden|outdoor|gazebo|pergola|cabana|canopy|\bpool\b|swing|picnic|umbrella|fire pit|fire table|chiminea|grill|smoker|hammock|shed|bocce|horseshoe|cornhole|adirondack|raised bed|cold frame|greenhouse|potting|grow tent|planter|trellis|fountain|bird bath|statue|mailbox|clothesline|rain barrel|compost|porch|deck box|bistro|trellis|sun shade|pizza oven|kiddie|playhouse outdoor|obelisk|arbor/i],
  ['hospitality', 'Hotel, restaurant and events', /hotel|banquet|booth|host stand|hostess|restaurant|buffet|minibar|luggage|room service|housekeeping|concierge|bell desk|tiki|kegerator|tap tower|\bstage\b|dance floor|coat check|valet|cafeteria|dessert cart|wine cart|pub table|\bbar \d|bar rail|back bar|keg|waiter|server station|lobby|stanchion|barricade|ticket booth|photo booth|diner|banquette|truss|podium|lectern|cocktail table/i],
  ['retail', 'Shops and displays', /gondola|display|showcase|checkout|cash wrap|mannequin|fitting room|clothing rack|clothes rack|kiosk|shopping|merchandiser|slatwall|gridwall|spinner|produce|bakery case|deli case|candy|greeting card|brochure|trade show|sandwich board|menu board|pop-?up|point-of-sale|self-checkout|beer cooler/i],
  ['office', 'Office and commercial', /office|conference|cubicle|reception|server rack|network|filing|file cabinet|whiteboard|copy|printer|plotter|shredder|meeting|phone booth|workstation|huddle|credenza|mail|break room|vending|\batm\b|vault|safe|supply cabinet|flipchart|telepresence|digital signage|lateral file|vertical file|plan chest|map cabinet|trading desk|dispatch|control room|security desk|nurses station/i],
  ['kitchen', 'Kitchen and appliances', /cabinet|island|peninsula|range|cooktop|oven|fridge|freezer|dishwasher|\bsink\b|kitchen|pantry|stove|griddle|fryer|salamander|steam table|pizza deck|proofing|bakery rack|ice machine|trash compactor|beverage center|wine cooler|wine cabinet|walk-in cooler|microwave|hood|coffee bar|breakfast bar|wet bar|mini bar|home bar|bar cabinet|sink base/i],
];
const BASEGROUP = { bed: ['bedroom', 'Bedroom'], nightstand: ['bedroom', 'Bedroom'], dresser: ['bedroom', 'Bedroom'], wardrobe: ['storage', 'Closets and storage'], shelf: ['storage', 'Closets and storage'], box: ['storage', 'Closets and storage'], couch: ['living', 'Living room and seating'], armchair: ['living', 'Living room and seating'], chair: ['living', 'Living room and seating'], coffee: ['living', 'Living room and seating'], side: ['living', 'Living room and seating'], tv: ['living', 'Living room and seating'], bench: ['living', 'Living room and seating'], stool: ['living', 'Living room and seating'], dining: ['dining', 'Dining and tables'], desk: ['office', 'Office and commercial'], counter: ['kitchen', 'Kitchen and appliances'], fridge: ['kitchen', 'Kitchen and appliances'], stove: ['kitchen', 'Kitchen and appliances'], dishwasher: ['kitchen', 'Kitchen and appliances'], cart: ['kitchen', 'Kitchen and appliances'], sink: ['bath', 'Bath and laundry'], washer: ['bath', 'Bath and laundry'], toilet: ['bath', 'Bath and laundry'], tub: ['bath', 'Bath and laundry'], radiator: ['garage', 'Garage and workshop'], plant: ['decor', 'Plants and lamps'], lamp: ['decor', 'Plants and lamps'], piano: ['studio', 'Music, art and craft studio'], treadmill: ['gym', 'Gym and wellness'], bike: ['gym', 'Gym and wellness'], bin: ['storage', 'Closets and storage'] };
let BYG = null;
function byGroup() {
  if (BYG) return BYG; BYG = new Map(); const a = ids();
  for (let n = 0; n < a.length; n++) { const k = K[a[n]]; let g = null; for (const r of GROUPS) if (r[2].test(k.label)) { g = r; break; } g = g || BASEGROUP[k.base] || ['misc', 'Other']; let e = BYG.get(g[0]); if (!e) BYG.set(g[0], e = { id: g[0], label: g[1], list: [] }); e.list.push(a[n]); }
  return BYG;
}
export const groups = () => [...byGroup().values()].map(g => ({ id: g.id, label: g.label, n: g.list.length })).sort((a, b) => b.n - a.n);
// A page of kinds from one group, everyday kinds first.
export function browse(group, from = 0, limit = 40) {
  const g = byGroup().get(group); if (!g) return [];
  if (!g.sorted) g.sorted = g.list.slice().sort((a, b) => (K[b].scan !== false) - (K[a].scan !== false) || (K[b].plain === true) - (K[a].plain === true) || K[a].label.length - K[b].label.length);
  return g.sorted.slice(from, from + limit).map(id => variant(id));
}
export const namedCount = () => ids().length;
