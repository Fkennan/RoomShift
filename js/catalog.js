// Furniture catalog. Sizes are typical US sizes in inches: w = along the back, d = front to back, h = height.
// wall: how much it wants its back on a wall (0-1). front: clear space it needs in front to be usable.
// fixed: plumbed, wired or very heavy, so locked by default. surf: share of the top that is usable work surface.
// store: share of the volume that is storage. heavy: effort to move (1 = easy).
import { KINDS, kindOf } from './furniture.js';
const T = (label, w, d, h, o = {}) => ({ label, w, d, h, wall: 0, front: 0, heavy: 1, surf: 0, store: 0, ...o });
export const CATALOG = {
  bed:        T('Bed', 54, 75, 24, { wall: 1, heavy: 3, words: ['bed', 'mattress'] }),
  nightstand: T('Nightstand', 20, 16, 25, { wall: .8, store: .6, surf: .6, words: ['nightstand', 'night stand', 'bedside table'] }),
  dresser:    T('Dresser', 54, 19, 34, { wall: 1, front: 30, heavy: 2.5, store: .7, surf: .7, words: ['dresser', 'chest of drawers', 'drawers'] }),
  wardrobe:   T('Wardrobe', 42, 24, 78, { wall: 1, front: 30, heavy: 3, store: .8, words: ['wardrobe', 'armoire'] }),
  shelf:      T('Bookcase', 32, 12, 66, { wall: 1, front: 18, heavy: 2, store: .8, words: ['bookcase', 'bookshelf', 'shelves', 'shelf', 'shelving', 'cabinet'] }),
  desk:       T('Desk', 48, 24, 30, { wall: .7, front: 30, heavy: 2, surf: 1, store: .1, words: ['desk', 'workstation', 'workspace table'] }),
  chair:      T('Chair', 20, 20, 34, { seat: 1, words: ['chair', 'desk chair', 'office chair', 'chairs'] }),
  armchair:   T('Armchair', 32, 32, 34, { wall: .2, front: 14, heavy: 1.5, seat: 1, words: ['armchair', 'arm chair', 'recliner', 'lounge chair'] }),
  couch:      T('Couch', 80, 36, 34, { wall: .5, front: 16, heavy: 3, seat: 3, words: ['couch', 'sofa', 'loveseat', 'futon', 'sectional'] }),
  coffee:     T('Coffee table', 44, 22, 17, { surf: .6, words: ['coffee table'] }),
  side:       T('Side table', 18, 18, 24, { surf: .5, words: ['side table', 'end table'] }),
  dining:     T('Table', 48, 32, 30, { heavy: 2, surf: 1, words: ['dining table', 'kitchen table', 'table'] }),
  stool:      T('Stool', 16, 16, 26, { seat: 1, words: ['stool', 'ottoman', 'stools'] }),
  bench:      T('Bench', 44, 16, 18, { wall: .4, seat: 2, words: ['bench'] }),
  tv:         T('TV stand', 54, 16, 44, { wall: 1, heavy: 2, store: .4, words: ['tv stand', 'tv', 'television', 'media console'] }),
  fridge:     T('Fridge', 33, 31, 69, { wall: 1, front: 36, heavy: 4, fixed: true, words: ['fridge', 'refrigerator'] }),
  stove:      T('Stove', 30, 26, 36, { wall: 1, front: 36, heavy: 4, fixed: true, words: ['stove', 'oven', 'range'] }),
  sink:       T('Sink cabinet', 36, 25, 36, { wall: 1, front: 30, heavy: 4, fixed: true, surf: .35, store: .4, words: ['sink'] }),
  dishwasher: T('Dishwasher', 24, 25, 36, { wall: 1, front: 30, heavy: 4, fixed: true, surf: 1, words: ['dishwasher'] }),
  counter:    T('Counter', 48, 25, 36, { wall: 1, front: 36, heavy: 4, fixed: true, surf: 1, store: .7, words: ['counter', 'countertop', 'counter top', 'base cabinet'] }),
  cart:       T('Island cart', 36, 18, 36, { front: 24, surf: 1, store: .5, words: ['island', 'kitchen cart', 'cart', 'trolley'] }),
  washer:     T('Washer or dryer', 27, 30, 39, { wall: 1, front: 36, heavy: 4, fixed: true, words: ['washer', 'dryer', 'washing machine'] }),
  toilet:     T('Toilet', 20, 28, 30, { wall: 1, front: 21, heavy: 4, fixed: true, words: ['toilet'] }),
  tub:        T('Bathtub', 60, 30, 18, { wall: 1, heavy: 4, fixed: true, words: ['bathtub', 'tub', 'shower'] }),
  radiator:   T('Radiator', 36, 8, 24, { wall: 1, front: 6, heavy: 4, fixed: true, words: ['radiator', 'heater'] }),
  piano:      T('Piano', 58, 24, 48, { wall: 1, front: 30, heavy: 4, words: ['piano', 'keyboard stand'] }),
  treadmill:  T('Treadmill', 34, 70, 55, { heavy: 3, words: ['treadmill', 'exercise machine'] }),
  bike:       T('Bicycle', 66, 22, 42, { wall: .8, words: ['bicycle', 'bike'] }),
  bin:        T('Trash bin', 14, 12, 24, { wall: .7, words: ['trash', 'bin', 'garbage can', 'trash can'] }),
  box:        T('Storage box', 20, 15, 13, { wall: .6, store: 1, words: ['storage box', 'boxes', 'box', 'tote'] }),
  plant:      T('Floor plant', 16, 16, 48, { wall: .3, words: ['plant', 'potted plant'] }),
  lamp:       T('Floor lamp', 12, 12, 60, { wall: .5, words: ['lamp', 'floor lamp'] }),
  other:      T('Other piece', 24, 18, 30, { wall: .5, words: [] }),
};

// What the detector calls things -> catalog type.
export const DETECT = {
  'Bed': 'bed', 'Nightstand': 'nightstand', 'Cabinet/shelf': 'shelf', 'Desk': 'desk', 'Chair': 'chair', 'Couch': 'couch',
  'Coffee Table': 'coffee', 'Side Table': 'side', 'Dinning Table': 'dining', 'Stool': 'stool', 'Bench': 'bench',
  'Monitor/TV': 'tv', 'Refrigerator': 'fridge', 'Oven': 'stove', 'Gas stove': 'stove', 'Sink': 'sink', 'Dishwasher': 'dishwasher',
  'Trolley': 'cart', 'Washing Machine/Drying Machine': 'washer', 'Toilet': 'toilet', 'Bathtub': 'tub', 'Radiator': 'radiator',
  'Piano': 'piano', 'Treadmill': 'treadmill', 'Bicycle': 'bike', 'Trash bin Can': 'bin', 'Storage box': 'box', 'Potted Plant': 'plant', 'Lamp': 'lamp',
};

// Small things. group drives the tips; area = typical counter space in square feet that the item takes up.
const S = (label, group, area = 0) => ({ label, group, area });
export const SMALL = {
  'Microwave': S('microwave', 'counter', 2.3), 'Toaster': S('toaster', 'counter', .8), 'Coffee Machine': S('coffee machine', 'counter', .9),
  'Blender': S('blender', 'counter', .4), 'Rice Cooker': S('rice cooker', 'counter', .8), 'Kettle': S('kettle', 'counter', .5),
  'Induction Cooker': S('cooktop', 'counter', 1.2), 'Knife': S('knife', 'counter', .1), 'Cutting/chopping Board': S('cutting board', 'counter', 1),
  'Pot': S('pot', 'counter', .7), 'Bowl/Basin': S('bowl', 'counter', .4), 'Plate': S('plate', 'counter', .4), 'Cup': S('cup', 'counter', .1), 'Bottle': S('bottle', 'counter', .1),
  'Monitor/TV': S('screen', 'desk', 1.2), 'Laptop': S('laptop', 'desk', .9), 'Printer': S('printer', 'desk', 1.8), 'Keyboard': S('keyboard', 'desk', .6), 'Computer Box': S('computer tower', 'desk', 1), 'Speaker': S('speaker', 'desk', .4),
  'Book': S('book', 'books'), 'Sneakers': S('shoe', 'shoes'), 'Other Shoes': S('shoe', 'shoes'), 'Leather Shoes': S('shoe', 'shoes'), 'Boots': S('boot', 'shoes'), 'Slippers': S('slipper', 'shoes'), 'High Heels': S('shoe', 'shoes'), 'Sandals': S('sandal', 'shoes'),
  'Backpack': S('backpack', 'bags'), 'Handbag/Satchel': S('bag', 'bags'), 'Luggage': S('suitcase', 'bags'), 'Hat': S('hat', 'bags'), 'Umbrella': S('umbrella', 'bags'), 'Hanger': S('hanger', 'bags'),
  'Basket': S('basket', 'loose'), 'Stuffed Toy': S('stuffed toy', 'loose'), 'Toiletry': S('toiletry', 'loose'), 'Cleaning Products': S('cleaning product', 'loose'), 'Towel': S('towel', 'loose'),
  'Guitar': S('guitar', 'loose'), 'Fan': S('fan', 'loose'), 'Dumbbell': S('dumbbell', 'loose'),
};
let n = 0;
export const uid = () => 'i' + Date.now().toString(36) + (n++).toString(36);
// type: one of the base types above, or a kind from furniture.js ('bed:queen-platform-bed'), which keeps its
// base type in .type (what layouts reason about) and its exact kind in .kind (its name, size and needs).
export function make(type, o = {}) {
  const k = kindOf(type), base = k ? k.base : type, c = { ...CATALOG[base], ...(k || {}) };
  return { id: uid(), type: base, ...(k ? { kind: type } : {}), name: c.label, w: c.w, d: c.d, h: c.h, x: 0, y: 0, r: 0, locked: !!c.fixed, ...o };
}
const merged = new Map();
export const cat = it => { const b = CATALOG[it.type] || CATALOG.other, k = it.kind && kindOf(it.kind); if (!k) return b; let m = merged.get(it.kind); if (!m) merged.set(it.kind, m = { ...b, ...k, words: b.words }); return m; };
export { KINDS, kindOf };
