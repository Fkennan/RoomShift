// What each of the segmentation model's 150 ADE20K labels means for measuring a room.
// code: 1 wall, 2 floor, 3 ceiling, 4 window, 5 door, 6 ignore (people), 0 unknown thing.
// Objects: [catalog type, group, usual height in inches, solid]. solid: stands on the floor all the way round, so
// the line where it meets the floor is its front. Not solid (tables, chairs): floor shows underneath, so its top is used.
export const C = { other: 0, wall: 1, floor: 2, ceiling: 3, window: 4, door: 5, skip: 6 };
const O = (type, group, h, solid = true) => ({ type, group, h, solid });
// Outdoor things (trees, sky, buildings) can only be seen through a window or a glass door.
const WALL = [0, 22, 27, 42, 43, 100, 134, 144, 148], FLOOR = [3, 28], WINDOW = [8, 18, 63, 1, 2, 4, 6, 9, 11, 13, 16, 20, 21, 25, 26, 29, 32, 34, 46, 48, 51, 52, 54, 60, 61, 68, 72, 76, 80, 83, 84, 86, 87, 90, 91, 94, 102, 103, 104, 109, 113, 114, 128, 136, 140],
  DOOR = [14, 58], SKIP = [12, 74, 82, 85, 124, 130, 133, 137, 141, 142, 143, 147];
export const OBJ = {
  7: O('bed', 'bed', 24), 10: O('dresser', 'storage', 34), 44: O('dresser', 'storage', 36), 35: O('wardrobe', 'storage', 78), 24: O('shelf', 'storage', 60), 62: O('shelf', 'storage', 72), 55: O('dresser', 'storage', 34),
  15: O('dining', 'table', 30, false), 33: O('desk', 'table', 30, false), 64: O('coffee', 'table', 17, false), 77: O('counter', 'counter', 42), 45: O('counter', 'counter', 36), 70: O('counter', 'counter', 36), 73: O('counter', 'counter', 36), 99: O('dresser', 'storage', 34),
  19: O('chair', 'seat', 34, false), 31: O('chair', 'seat', 34, false), 75: O('chair', 'seat', 40, false), 110: O('stool', 'seat', 26, false), 69: O('bench', 'seat', 18, false), 30: O('armchair', 'sofa', 34), 23: O('couch', 'sofa', 32), 97: O('stool', 'seat', 17),
  50: O('fridge', 'appliance', 69), 71: O('stove', 'appliance', 36), 118: O('stove', 'appliance', 36), 129: O('dishwasher', 'appliance', 34), 107: O('washer', 'appliance', 38), 47: O('sink', 'counter', 36), 65: O('toilet', 'bath', 30), 37: O('tub', 'bath', 20), 145: O('tub', 'bath', 20),
  89: O('tv', 'tv', 44), 146: O('radiator', 'fixed', 24), 49: O('other', 'fixed', 42), 17: O('plant', 'plant', 40), 66: O('plant', 'plant', 30), 125: O('plant', 'plant', 20), 135: O('plant', 'plant', 20), 36: O('lamp', 'lamp', 60, false), 139: O('other', 'other', 40, false),
  138: O('bin', 'small', 24), 132: O('other', 'other', 36), 40: O('other', 'other', 30), 53: O('other', 'fixed', 40), 117: O('other', 'other', 36), 119: O('toys', 'clutter', 8), 135: O('plant', 'plant', 14), 31: O('chair', 'seat', 34, false), 111: O('bin', 'small', 30), 56: O('dining', 'table', 32, false), 117: O('other', 'other', 30), 127: O('bike', 'other', 40, false), 41: O('box', 'clutter', 14),
  // things that end up on floors: clothes, bags, toys, blankets, towels, books, bottles, cushions, baskets
  92: O('clothes', 'clutter', 6), 115: O('bag', 'clutter', 14), 108: O('toys', 'clutter', 8), 131: O('blanket', 'clutter', 6), 81: O('towel', 'clutter', 4), 67: O('books', 'clutter', 6), 98: O('bottle', 'clutter', 10),
  39: O('cushion', 'clutter', 8), 57: O('cushion', 'clutter', 8), 112: O('basket', 'clutter', 14), 120: O('food', 'clutter', 4), 126: O('pet', 'skip', 12),
};
export const CODE = new Uint8Array(150);
for (const i of WALL) CODE[i] = C.wall; for (const i of FLOOR) CODE[i] = C.floor; for (const i of WINDOW) CODE[i] = C.window; for (const i of DOOR) CODE[i] = C.door; for (const i of SKIP) CODE[i] = C.skip; CODE[5] = C.ceiling;
for (const k in OBJ) if (OBJ[k].group === 'skip') CODE[k] = C.skip;
// Pieces the model easily mixes up share a group; within a group the measured size settles the type.
export const GROUPS = ['bed', 'storage', 'table', 'counter', 'seat', 'sofa', 'appliance', 'bath', 'tv', 'fixed', 'plant', 'lamp', 'small', 'other', 'clutter'];
export const UNKNOWN = O('other', 'other', 30);
export const CLUTTER_NAME = { clothes: 'clothes', bag: 'bags', toys: 'toys', blanket: 'bedding', towel: 'towels', books: 'books', bottle: 'bottles', cushion: 'cushions', basket: 'baskets', food: 'dishes and food', box: 'boxes', other: 'loose things' };
// Is this piece clutter lying on the floor, or furniture? A score: above 0 means clutter.
// Evidence beyond the label, because the model calls piles of stuff "box", "bag", "blanket" or nothing at all:
// clutter is low (mostly under 14 in), small, irregular, and out in the room; furniture is tall, big, square and against a wall.
export function clutterScore({ group, frac, h, big, sm, fill, gap, k0 }) {
  let s = group === 'clutter' ? 2 : group === 'other' ? 0 : group === 'small' ? -3.2 : -2.5;
  if (group !== 'clutter') s += 2 * frac;
  if (h != null) s += h <= 6 ? 1.5 : h <= 10 ? 1.2 : h <= 14 ? .8 : h <= 18 ? .1 : h <= 24 ? -.9 : h <= 32 ? -2 : -3.2;
  s += big <= 24 ? 1 : big <= 40 ? .5 : big <= 54 ? -.2 : big <= 70 ? -1.2 : -2.6; if (sm >= 34) s -= 1;
  s += fill < .6 ? .8 : fill < .8 ? .3 : fill > .92 && big > 30 ? -.5 : 0;
  if (gap < 3 && big > 36) s -= .8;
  if (k0 === 41 && big >= 28 && (h == null || h >= 14)) s -= 1.5;
  return s;
}
