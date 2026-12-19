// Over a thousand kinds of furniture, fixtures and equipment, each with typical US sizes in inches
// (w along the back, d front to back, h height). Every kind belongs to one of the base types in catalog.js,
// which the layout engine knows how to arrange; the kind adds its own size, name and any different needs.
// Families are written as sizes x styles: "Queen" x "platform" x "bed" is a Queen platform bed.
import { more } from './furniture-more.js';
import { bind, ensure } from './variants.js';
const KINDS = {};
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
// sizes: [name, w, d, h, overrides]; styles: names or [name, overrides]
// While the extra families load, ids already defined keep their first meaning (the scanner relies on them).
let keepOld = false;
function fam(base, noun, sizes, styles = [''], o = {}) {
  for (const [sz, w, d, h, so = {}] of sizes) for (const st of styles) {
    const [sn, stO] = Array.isArray(st) ? st : [st, {}], label = cap((noun ? [sz, sn, noun] : [sn, sn && /^[A-Z][a-z]/.test(sz) ? sz.charAt(0).toLowerCase() + sz.slice(1) : sz]).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim());
    const id = base + ':' + slug(label);
    if (keepOld && KINDS[id]) continue;
    KINDS[id] = { label, base, w, d, h, plain: !sn, ...o, ...so, ...stO };
  }
}
const WOOD = ['', 'wood', 'metal', 'glass'], FIN = ['', 'stainless', 'black', 'white', 'panel-ready'], UPH = ['', 'leather', 'velvet', 'linen', 'performance-fabric'];

// Sleeping
fam('bed', 'bed', [['Twin', 39, 75, 24], ['Twin XL', 39, 80, 24], ['Full', 54, 75, 24], ['Queen', 60, 80, 24], ['King', 76, 80, 24], ['California king', 72, 84, 24]],
  ['', ['platform', { h: 14 }], 'panel', ['storage', { store: .3 }], ['canopy', { h: 84 }], ['four-poster', { h: 84 }], 'sleigh', 'upholstered', 'metal', 'wood slat', ['adjustable', { heavy: 4 }], ["captain's", { store: .3, h: 20 }]]);
fam('bed', '', [['Twin over twin bunk bed', 42, 78, 65], ['Twin over full bunk bed', 57, 78, 65], ['Full over full bunk bed', 57, 78, 68], ['Triple bunk bed', 42, 78, 84], ['Twin loft bed', 42, 79, 68], ['Full loft bed', 57, 79, 68], ['Loft bed with desk', 42, 79, 72],
  ['Daybed', 41, 78, 36], ['Daybed with trundle', 41, 78, 36], ['Trundle bed', 41, 78, 20], ['Queen murphy bed', 66, 86, 22], ['Full murphy bed', 60, 82, 22], ['Murphy bed with desk', 66, 86, 22],
  ['Crib', 30, 54, 36, { wall: .6 }], ['Mini crib', 26, 40, 36], ['Convertible crib', 30, 55, 40], ['Bassinet', 20, 36, 34, { wall: 0 }], ['Toddler bed', 30, 56, 20], ['Hospital bed', 36, 84, 26, { wall: .7, front: 36 }],
  ['Full futon bed', 54, 75, 14], ['Queen futon bed', 60, 80, 14], ['Waterbed', 60, 84, 24], ['Floor mattress', 60, 80, 8], ['Folding cot', 30, 75, 18, { wall: .2 }], ['Rollaway bed', 38, 75, 18], ['Kids house bed', 42, 80, 72], ['Car bed', 46, 88, 24], ['Air mattress', 60, 80, 18]], [''], { scan: false });
fam('nightstand', 'nightstand', [['Small', 16, 14, 24], ['', 20, 16, 25], ['Wide', 28, 18, 26]],
  ['', 'open shelf', 'one-drawer', 'two-drawer', 'three-drawer', ['floating', { h: 8 }], 'mirrored', 'rattan', 'pedestal']);
// Storage
fam('dresser', '', [['Narrow dresser', 30, 18, 34], ['Dresser', 54, 19, 34], ['Wide dresser', 64, 19, 34], ['Double dresser', 72, 20, 33], ['Tall chest', 34, 19, 50], ['Lingerie chest', 22, 16, 52], ['Kids dresser', 40, 18, 32], ['Changing table dresser', 48, 20, 36]],
  ['', 'six-drawer', 'modern', 'farmhouse', 'mid-century', 'campaign', 'lacquered', 'rattan']);
fam('wardrobe', '', [['Single wardrobe', 24, 22, 72], ['Double wardrobe', 42, 24, 78], ['Triple wardrobe', 60, 24, 78], ['Corner wardrobe', 36, 36, 78], ['Armoire', 40, 22, 74], ['Closet system tower', 48, 14, 84], ['Kids wardrobe', 32, 20, 60]],
  ['', 'sliding-door', 'mirrored', 'hinged-door', 'open']);
fam('shelf', '', [['Narrow bookcase', 24, 12, 72], ['Bookcase', 32, 12, 66], ['Wide bookcase', 48, 12, 72], ['Low bookcase', 36, 12, 30], ['2x2 cube shelf', 30, 15, 30], ['3x3 cube shelf', 44, 15, 44], ['4x4 cube shelf', 58, 15, 58],
  ['Ladder shelf', 24, 16, 72], ['Corner bookcase', 24, 24, 66], ['Wall-to-wall bookcase', 96, 12, 84], ['Etagere', 30, 16, 72], ['Room divider shelf', 48, 15, 60, { wall: .2 }]], ['', 'open-back', 'glass-door', 'metal', 'barrister']);
fam('shelf', '', [['Display cabinet', 36, 16, 72], ['China cabinet', 48, 18, 78], ['Curio cabinet', 24, 14, 70], ['Bar cabinet', 36, 18, 40], ['Pantry cabinet', 30, 18, 72], ['Linen cabinet', 24, 15, 66], ['Media cabinet', 36, 18, 50], ['Hutch', 48, 18, 80], ['Buffet', 60, 18, 34, { surf: .8 }], ['Sideboard', 66, 18, 32, { surf: .8 }], ['Credenza', 66, 20, 30, { surf: .8 }], ['Accent cabinet', 32, 16, 34]],
  ['', 'wood', 'white', 'glass-door'], { scan: false });
fam('box', '', [['Storage tote', 20, 15, 13], ['Large tote', 30, 18, 15], ['Storage cube', 13, 13, 13], ['Toy chest', 36, 18, 20], ['Blanket chest', 40, 18, 20], ['Trunk', 36, 20, 20], ['Under-bed storage box', 40, 18, 6], ['Plastic drawer tower', 15, 18, 40],
  ['Wine rack', 24, 12, 36], ['Shoe rack', 30, 12, 20], ['Shoe cabinet', 32, 12, 40], ['Filing box', 15, 12, 11], ['Rolling storage cart', 15, 18, 32], ['Laundry sorter', 30, 16, 32], ['Storage basket', 16, 12, 12]], ['', 'plastic', 'woven', 'wood']);
fam('other', '', [['Coat rack', 18, 18, 70], ['Hall tree', 36, 16, 72], ['Clothes rack', 48, 20, 60], ['Double garment rack', 48, 20, 66], ['Valet stand', 20, 14, 44], ['Umbrella stand', 10, 10, 20], ['Full-length mirror', 24, 12, 65], ['Floor mirror', 32, 14, 70], ['Room divider screen', 64, 12, 70, { wall: .1 }],
  ['Ironing board', 54, 15, 36], ['Drying rack', 30, 22, 42], ['Pet bed', 30, 24, 8, { wall: .5 }], ['Dog crate', 36, 24, 26], ['Cat tree', 24, 24, 60], ['Aquarium stand', 48, 18, 60], ['Bird cage', 24, 24, 60], ['Litter box', 20, 16, 15], ['Safe', 18, 18, 24], ['Vacuum dock', 14, 12, 10]], ['', 'wood', 'metal']);
// Seating
fam('chair', 'chair', [['Dining side', 18, 20, 34], ['Dining arm', 24, 22, 34], ['Kitchen', 18, 20, 34], ['Windsor', 20, 20, 38], ['Ladder-back', 19, 20, 40], ['Cross-back', 19, 20, 34], ['Parsons', 19, 24, 38]],
  ['', 'upholstered', 'wood', 'metal', 'plastic']);
fam('chair', '', [['Office chair', 26, 26, 40], ['Executive chair', 28, 28, 46], ['Gaming chair', 28, 28, 52], ['Drafting chair', 24, 24, 46], ['Kneeling chair', 20, 28, 24], ['Ball chair', 26, 26, 26], ['Folding chair', 18, 20, 32], ['Stacking chair', 20, 21, 32], ['Conference chair', 24, 25, 38], ['Guest chair', 23, 24, 34],
  ['Kids chair', 13, 13, 22], ['High chair', 24, 30, 40], ['Ghost chair', 21, 21, 36], ['Wishbone chair', 22, 20, 30], ['Bentwood chair', 17, 20, 34], ['Student chair', 18, 20, 31], ['Salon chair', 26, 30, 40, { heavy: 3 }], ['Wheelchair', 26, 42, 36], ['Lab chair', 20, 20, 40], ['Desk chair', 22, 22, 36]],
  ['', 'mesh', 'leather']);
fam('armchair', '', [['Accent chair', 30, 32, 32], ['Club chair', 34, 36, 32], ['Wingback chair', 32, 34, 42], ['Recliner', 36, 38, 40, { front: 24 }], ['Rocking chair', 28, 34, 40, { front: 18 }], ['Glider', 28, 32, 40], ['Papasan chair', 44, 44, 34], ['Swivel chair', 32, 32, 32], ['Barrel chair', 30, 30, 30], ['Lounge chair', 30, 34, 32],
  ['Slipper chair', 26, 30, 32], ['Bergere chair', 28, 30, 36], ['Egg chair', 34, 30, 40], ['Bean bag', 36, 36, 30], ['Chaise lounge', 28, 64, 32], ['Massage chair', 32, 60, 44, { heavy: 4 }], ['Theater seat', 36, 38, 40, { heavy: 3 }], ['Lift chair', 34, 38, 42]],
  ['', 'leather', 'velvet', 'linen', 'boucle']);
fam('couch', '', [['Loveseat', 60, 36, 34], ['Apartment sofa', 72, 35, 33], ['Sofa', 84, 37, 34], ['Large sofa', 96, 38, 34], ['Sleeper sofa', 80, 38, 36], ['Futon', 78, 34, 32], ['Settee', 56, 30, 34], ['Chesterfield sofa', 88, 38, 30], ['Camelback sofa', 82, 36, 36], ['Tuxedo sofa', 84, 36, 30],
  ['Chaise sofa', 90, 62, 34], ['L-shaped sectional', 112, 84, 34], ['U-shaped sectional', 130, 95, 34], ['Modular 2-seat sofa', 70, 38, 30], ['Modular 3-seat sofa', 105, 38, 30], ['Modular 4-seat sofa', 140, 38, 30], ['Reclining sofa', 88, 40, 40], ['Reclining sectional', 120, 90, 40], ['Daybed sofa', 80, 32, 30], ['Banquette', 60, 24, 36, { wall: 1 }]],
  UPH);
// Tables
fam('coffee', 'coffee table', [['Rectangular', 44, 22, 17], ['Square', 36, 36, 17], ['Round', 36, 36, 17], ['Oval', 48, 24, 17], ['Nesting', 30, 20, 18], ['Lift-top', 44, 22, 19], ['Storage', 44, 22, 18, { store: .4 }], ['Ottoman', 40, 30, 17], ['Trunk', 36, 20, 18], ['Waterfall', 44, 22, 16]],
  ['', 'wood', 'glass', 'marble', 'metal', 'rattan']);
fam('side', '', [['Square side table', 18, 18, 24], ['Round side table', 18, 18, 24], ['C-shaped side table', 20, 12, 25], ['Nesting side tables', 20, 16, 24], ['Drink table', 12, 12, 22], ['Pedestal side table', 16, 16, 24], ['Plant stand', 12, 12, 30], ['Telephone table', 18, 14, 28],
  ['Console table', 48, 14, 30, { wall: 1 }], ['Sofa table', 54, 14, 30, { wall: .6 }], ['Entry table', 42, 14, 32, { wall: 1 }], ['Bar table', 24, 24, 42]], ['', 'wood', 'metal', 'marble', 'glass']);
fam('dining', '', [['2-seat round table', 30, 30, 30], ['4-seat round table', 42, 42, 30], ['4-seat square table', 36, 36, 30], ['4-seat table', 48, 30, 30], ['6-seat table', 72, 36, 30], ['8-seat table', 96, 40, 30], ['10-seat table', 120, 42, 30], ['6-seat round table', 54, 54, 30], ['6-seat oval table', 72, 42, 30],
  ['Extendable table', 60, 36, 30], ['Drop-leaf table', 40, 30, 30], ['Gateleg table', 36, 30, 30], ['Pedestal table', 48, 48, 30], ['Counter-height table', 60, 36, 36], ['Pub table', 30, 30, 42], ['Trestle table', 84, 38, 30], ['Farmhouse table', 84, 40, 30], ['Conference table', 96, 42, 30], ['Kids table', 36, 24, 20], ['Folding table', 72, 30, 29]],
  ['', 'wood', 'glass', 'marble', 'metal']);
fam('desk', 'desk', [['Compact', 36, 20, 30], ['', 48, 24, 30], ['Large', 60, 30, 30], ['Executive', 72, 36, 30], ['L-shaped', 60, 60, 30], ['Corner', 48, 48, 30], ['Writing', 42, 20, 30], ['Standing', 48, 30, 42], ['Wall-mounted', 36, 18, 30], ['Gaming', 60, 28, 30]],
  ['', 'wood', 'glass', 'metal', 'with hutch', 'height-adjustable']);
fam('desk', '', [['Secretary desk', 36, 20, 42], ['Drafting table', 42, 30, 36], ['Workbench', 60, 24, 36, { heavy: 3 }], ['Sewing table', 40, 20, 30], ['Craft table', 60, 30, 30], ['Vanity table', 40, 18, 30], ['Makeup vanity with mirror', 40, 18, 56], ['Reception desk', 72, 30, 42, { heavy: 3 }], ['Teacher desk', 60, 30, 30], ['School desk', 24, 18, 30], ['Study carrel', 36, 24, 48], ['Lab bench', 72, 30, 36, { heavy: 4, fixed: true }], ['Potting bench', 48, 22, 36], ['Cubicle', 60, 60, 54, { heavy: 4 }]],
  ['', 'wood', 'metal'], { scan: false });
// Stools and benches
fam('stool', '', [['Bar stool', 16, 16, 30], ['Counter stool', 16, 16, 24], ['Backless stool', 14, 14, 18], ['Swivel bar stool', 18, 18, 30], ['Adjustable stool', 16, 16, 26], ['Step stool', 16, 12, 18], ['Vanity stool', 18, 14, 18], ['Footstool', 16, 12, 14], ['Ottoman', 24, 24, 17], ['Pouf', 20, 20, 16], ['Storage ottoman', 30, 18, 17, { store: .5 }], ['Cocktail ottoman', 36, 36, 17], ['Drum stool', 14, 14, 20], ['Saddle stool', 16, 14, 24]],
  ['', 'wood', 'metal', 'upholstered']);
fam('bench', 'bench', [['Entry', 44, 16, 18], ['Storage', 40, 18, 19, { store: .5 }], ['Shoe', 36, 14, 18], ['End-of-bed', 52, 18, 18], ['Dining', 60, 15, 18], ['Window seat', 48, 20, 18, { wall: 1 }], ['Garden', 50, 24, 32], ['Piano', 30, 14, 19], ['Locker room', 72, 12, 17], ['Church pew', 120, 24, 36, { heavy: 4, fixed: true }], ['Waiting room', 72, 24, 32], ['Picnic', 72, 12, 17]],
  ['', 'wood', 'upholstered', 'metal']);
// Media
fam('tv', '', [['TV stand', 54, 16, 24], ['Wide media console', 72, 18, 24], ['Corner TV stand', 42, 30, 24], ['Low credenza', 60, 18, 24], ['Entertainment center', 72, 20, 72], ['TV wall unit', 96, 16, 84], ['Floating media console', 60, 14, 12], ['Wall-mounted TV', 56, 4, 33], ['TV on a cart', 40, 24, 60], ['Projector screen', 100, 6, 70]],
  ['', 'wood', 'white', 'black', 'oak']);
// Kitchen
fam('fridge', '', [['Apartment fridge', 24, 29, 66], ['Top-freezer fridge', 30, 31, 66], ['French-door fridge', 36, 34, 70], ['Side-by-side fridge', 36, 34, 70], ['Counter-depth fridge', 36, 28, 70], ['Column fridge', 30, 25, 84], ['Mini fridge', 20, 20, 33], ['Wine cooler', 24, 24, 34], ['Beverage center', 24, 24, 34], ['Chest freezer', 40, 24, 34], ['Upright freezer', 30, 30, 66], ['Commercial reach-in fridge', 28, 32, 80]], FIN);
fam('stove', '', [['30-inch range', 30, 26, 36], ['36-inch range', 36, 27, 36], ['48-inch range', 48, 28, 36], ['Slide-in range', 30, 26, 36], ['Dual-fuel range', 30, 27, 36], ['Wall oven', 30, 25, 52], ['Double wall oven', 30, 25, 52], ['Cooktop on cabinet', 30, 24, 36], ['Commercial range', 60, 32, 36], ['Pizza oven', 40, 36, 48]],
  ['', 'gas', 'electric', 'induction']);
fam('dishwasher', '', [['Dishwasher', 24, 25, 34], ['Compact dishwasher', 18, 25, 34], ['Drawer dishwasher', 24, 24, 34], ['Countertop dishwasher', 22, 20, 17]], FIN);
fam('sink', '', [['Single-bowl sink cabinet', 30, 25, 36], ['Sink cabinet', 36, 25, 36], ['Double-bowl sink cabinet', 48, 25, 36], ['Farmhouse sink cabinet', 36, 25, 36], ['Corner sink cabinet', 42, 42, 36], ['Bar sink', 18, 22, 36], ['Utility sink', 24, 22, 34],
  ['24-inch vanity', 24, 21, 34], ['30-inch vanity', 30, 21, 34], ['36-inch vanity', 36, 21, 34], ['48-inch vanity', 48, 21, 34], ['60-inch double vanity', 60, 22, 34], ['72-inch double vanity', 72, 22, 34], ['Pedestal sink', 22, 18, 34], ['Wall-hung sink', 20, 16, 34], ['Console sink', 30, 20, 34], ['Shampoo station', 30, 48, 40]],
  ['', 'white', 'wood', 'gray']);
fam('counter', '', [['12-inch base cabinet', 12, 24, 36], ['15-inch base cabinet', 15, 24, 36], ['18-inch base cabinet', 18, 24, 36], ['24-inch base cabinet', 24, 24, 36], ['30-inch base cabinet', 30, 24, 36], ['36-inch base cabinet', 36, 24, 36], ['Counter', 48, 25, 36], ['Drawer base cabinet', 18, 24, 36], ['Corner base cabinet', 36, 36, 36],
  ['Kitchen island', 48, 24, 36, { wall: 0, fixed: false }], ['Large kitchen island', 72, 36, 36, { wall: 0 }], ['Extra-large island', 96, 42, 36, { wall: 0 }], ['Peninsula', 72, 30, 36], ['Butcher-block island', 48, 30, 36, { wall: 0, fixed: false }], ['Bar counter', 72, 24, 42], ['Tall pantry cabinet', 24, 24, 84], ['Tall utility cabinet', 30, 24, 84],
  ['Checkout counter', 60, 30, 38], ['Display case', 48, 20, 38], ['Prep table', 60, 30, 36, { fixed: false }]],
  ['', 'shaker', 'flat-panel', 'white', 'wood']);
fam('cart', '', [['Kitchen cart', 36, 18, 36], ['Rolling cart', 18, 14, 32], ['Bar cart', 30, 16, 33], ['Microwave cart', 24, 18, 36], ['Utility cart', 30, 16, 33], ['Serving trolley', 32, 18, 32], ['Tea cart', 28, 16, 30], ['Medical cart', 24, 20, 40], ['Housekeeping cart', 48, 20, 40]], ['', 'wood', 'metal']);
// Laundry and bath
fam('washer', '', [['Front-load washer', 27, 30, 39], ['Top-load washer', 27, 28, 42], ['Dryer', 27, 30, 39], ['Stacked washer and dryer', 27, 31, 78], ['Compact washer', 24, 24, 34], ['Washer-dryer combo', 24, 25, 34], ['Laundry pedestal', 27, 30, 15], ['Commercial washer', 30, 34, 44]], ['', 'white', 'graphite']);
fam('toilet', 'toilet', [['', 20, 28, 30], ['Elongated', 20, 30, 30], ['Compact', 18, 26, 29], ['Wall-hung', 15, 21, 15], ['Comfort-height', 20, 30, 32], ['Smart', 20, 30, 22]], ['', 'one-piece', 'two-piece']);
fam('toilet', '', [['Bidet', 15, 22, 15], ['Urinal', 14, 14, 24]], ['']);
fam('tub', '', [['Alcove tub', 60, 30, 18], ['Freestanding tub', 66, 32, 22], ['Clawfoot tub', 66, 30, 24], ['Corner tub', 60, 60, 20], ['Soaking tub', 60, 32, 22], ['Walk-in tub', 52, 30, 38], ['Shower stall', 36, 36, 80], ['Walk-in shower', 60, 36, 80], ['Shower and tub', 60, 30, 80], ['Steam shower', 48, 36, 84], ['Neo-angle shower', 38, 38, 80], ['Hot tub', 84, 84, 36, { wall: .2 }], ['Sauna', 72, 60, 80], ['Cold plunge', 60, 30, 30]],
  ['', 'acrylic', 'cast-iron', 'tile']);
// Heating, cooling and air
fam('radiator', '', [['Radiator', 36, 8, 24], ['Baseboard heater', 48, 4, 8], ['Fireplace', 48, 16, 42], ['Electric fireplace', 50, 12, 40], ['Wood stove', 26, 24, 32], ['Pellet stove', 24, 26, 34], ['Water heater', 22, 22, 60], ['Tankless water heater', 14, 10, 28], ['Furnace', 22, 28, 48], ['Heat pump air handler', 24, 22, 50]], ['', 'steel', 'cast-iron']);
fam('other', '', [['Space heater', 12, 8, 24], ['Portable air conditioner', 18, 14, 30], ['Dehumidifier', 14, 10, 20], ['Air purifier', 12, 12, 24], ['Floor fan', 18, 18, 40], ['Tower fan', 12, 12, 42], ['Humidifier', 12, 10, 14]], ['', 'white', 'black']);
// Music
fam('piano', '', [['Upright piano', 58, 24, 48], ['Spinet piano', 56, 22, 38], ['Baby grand piano', 58, 60, 40, { wall: .2 }], ['Grand piano', 60, 74, 40, { wall: .1 }], ['Digital piano', 54, 16, 31], ['Organ', 50, 26, 46], ['Drum kit', 60, 60, 48, { wall: .5 }], ['Electronic drum kit', 48, 48, 48], ['Harp', 36, 24, 72], ['Keyboard stand', 40, 16, 30],
  ['Music stand', 20, 20, 50, { wall: 0 }], ['Guitar stand', 18, 18, 30], ['Amplifier', 24, 12, 20], ['DJ booth', 72, 30, 42], ['Recording desk', 72, 30, 32], ['Marimba', 84, 36, 34]], ['', 'black', 'wood']);
// Exercise
fam('treadmill', '', [['Treadmill', 34, 70, 55], ['Folding treadmill', 32, 66, 52], ['Under-desk treadmill', 24, 56, 8], ['Exercise bike', 22, 48, 48], ['Spin bike', 22, 48, 46], ['Recumbent bike', 26, 60, 48], ['Rowing machine', 22, 96, 20], ['Elliptical', 28, 72, 66], ['Stair climber', 32, 48, 66], ['Weight rack', 48, 48, 84],
  ['Squat rack', 48, 48, 84], ['Power cage', 50, 50, 84], ['Home gym', 60, 80, 80], ['Weight bench', 24, 48, 18], ['Dumbbell rack', 48, 18, 30], ['Cable machine', 60, 40, 84], ['Yoga mat', 24, 72, 1, { wall: 0 }], ['Punching bag', 16, 16, 48], ['Pilates reformer', 26, 96, 16], ['Ski machine', 24, 48, 84], ['Vibration plate', 24, 30, 48]], ['', 'black', 'gray']);
fam('bike', '', [['Road bike', 66, 22, 42], ['Mountain bike', 68, 26, 44], ['Kids bike', 50, 18, 30], ['E-bike', 70, 24, 44], ['Wall bike rack', 24, 12, 40], ['Scooter', 40, 16, 40], ['Stroller', 32, 22, 40], ['Motorcycle', 84, 32, 45, { heavy: 4 }], ['Kayak on a rack', 120, 24, 30], ['Sedan', 190, 72, 57, { heavy: 4 }], ['SUV', 196, 78, 70, { heavy: 4 }], ['Pickup truck', 230, 80, 75, { heavy: 4 }], ['Golf cart', 92, 48, 70, { heavy: 4 }], ['Riding mower', 66, 42, 42], ['Lawn mower', 22, 50, 40], ['Snow blower', 26, 50, 42]], ['']);
fam('bin', '', [['Kitchen trash can', 14, 12, 24], ['Recycling bin', 14, 12, 24], ['Step trash can', 14, 12, 26], ['Pull-out double bin', 15, 22, 20], ['Outdoor trash can', 24, 24, 40], ['Laundry hamper', 18, 14, 24], ['Double hamper', 26, 14, 24], ['Diaper pail', 10, 10, 26], ['Paper shredder', 16, 12, 24], ['Wastebasket', 10, 10, 12], ['Compost bin', 24, 24, 36]], ['', 'stainless', 'plastic']);
// Plants and lamps
fam('plant', '', [['Small floor plant', 12, 12, 24], ['Floor plant', 16, 16, 48], ['Large floor plant', 24, 24, 72], ['Fiddle-leaf fig', 20, 20, 72], ['Monstera', 30, 30, 48], ['Snake plant', 14, 14, 36], ['Olive tree', 22, 22, 72], ['Palm', 30, 30, 72], ['Rubber plant', 20, 20, 60], ['Bird of paradise', 28, 28, 66], ['ZZ plant', 16, 16, 30], ['Pothos on a stand', 14, 14, 40], ['Cactus', 12, 12, 36], ['Bonsai on a stand', 16, 16, 36], ['Tiered plant stand', 24, 12, 36], ['Planter box', 36, 12, 24], ['Herb garden', 24, 12, 30], ['Indoor tree', 30, 30, 84]], ['', 'in ceramic pot', 'in basket']);
fam('lamp', '', [['Floor lamp', 12, 12, 60], ['Arc lamp', 40, 14, 80], ['Torchiere lamp', 12, 12, 70], ['Tripod lamp', 24, 24, 60], ['Tree lamp', 16, 16, 66], ['Reading lamp', 12, 12, 52], ['Floor lantern', 12, 12, 24], ['Uplight', 10, 10, 20], ['Ring light', 20, 20, 60], ['Studio light', 30, 30, 72], ['Paper floor lamp', 18, 18, 52]], ['', 'brass', 'black', 'wood']);
// Outdoor
fam('other', '', [['Patio dining table', 60, 38, 29], ['Patio chair', 24, 26, 34], ['Chaise lounger', 28, 78, 12], ['Adirondack chair', 30, 34, 36], ['Outdoor sofa', 80, 32, 30], ['Fire pit', 36, 36, 18, { wall: 0 }], ['Grill', 50, 24, 45], ['Smoker', 40, 24, 48], ['Patio umbrella', 24, 24, 96, { wall: 0 }], ['Hammock', 120, 48, 40, { wall: 0 }],
  ['Porch swing', 60, 26, 24], ['Outdoor bar', 60, 24, 42], ['Picnic table', 72, 60, 30], ['Deck box', 60, 26, 24], ['Bistro set', 24, 24, 29], ['Outdoor sectional', 110, 80, 30], ['Pizza oven stand', 40, 30, 50], ['Raised garden bed', 96, 48, 18], ['Swing set', 120, 72, 84], ['Trampoline', 144, 144, 36]], ['', 'teak', 'wicker', 'aluminum']);
// Kids and nursery
fam('other', '', [['Changing table', 36, 20, 36], ['Toy storage organizer', 36, 12, 30], ['Play kitchen', 36, 14, 36], ['Dollhouse', 32, 14, 36], ['Play tent', 48, 48, 60, { wall: 0 }], ['Play mat', 48, 48, 1, { wall: 0 }], ['Ball pit', 48, 48, 18], ['Art easel', 24, 24, 48], ['Rocking horse', 30, 12, 24], ['Playpen', 36, 36, 30, { wall: 0 }], ['Baby swing', 30, 30, 36], ['Train table', 48, 32, 16], ['Kids bookshelf', 30, 12, 30], ['Activity table', 30, 30, 20]], ['', 'wood', 'white']);
// Work, school, shops, health, worship, play
fam('other', '', [['Two-drawer file cabinet', 15, 25, 28], ['Four-drawer file cabinet', 15, 25, 52], ['Lateral file cabinet', 36, 20, 28], ['Printer stand', 24, 18, 28], ['Photocopier', 25, 25, 45], ['Whiteboard on wheels', 48, 24, 72], ['Server rack', 24, 40, 78, { heavy: 4 }], ['Podium', 24, 20, 46], ['Mail sorter', 36, 16, 40], ['Locker', 15, 18, 72],
  ['Library shelving', 36, 12, 84], ['Exam table', 28, 72, 32], ['Dental chair', 30, 70, 40, { heavy: 4, fixed: true }], ['Nail station', 40, 20, 30], ['Clothing display rack', 48, 24, 54], ['Store shelving', 48, 24, 54], ['Restaurant booth', 48, 24, 42], ['Altar', 60, 30, 40], ['Stage riser', 96, 48, 16, { wall: .3 }], ['Ping-pong table', 108, 60, 30, { wall: 0 }],
  ['Pool table', 100, 56, 31, { wall: 0 }], ['Air hockey table', 84, 48, 32, { wall: 0 }], ['Foosball table', 56, 30, 36, { wall: 0 }], ['Arcade cabinet', 26, 30, 70], ['Poker table', 84, 42, 30, { wall: 0 }], ['Vending machine', 39, 35, 72, { heavy: 4 }], ['Water cooler', 13, 13, 40], ['Coffee station', 48, 20, 36], ['Kiln', 30, 30, 40], ['Pottery wheel', 24, 30, 24],
  ['Loom', 48, 36, 48], ['Printing press', 48, 30, 48], ['3D printer table', 30, 24, 30], ['Tool chest', 26, 18, 40], ['Tool cabinet', 36, 18, 72], ['Metal shelving unit', 48, 18, 72], ['Pegboard bench', 60, 24, 72], ['Generator', 25, 22, 22], ['Table saw', 40, 30, 34], ['Drill press', 20, 30, 64]], ['', 'gray', 'black']);


// One plain kind for each size of each base type is what the scanner chooses between: style cannot be seen
// reliably, size can.
// For seats the size says little, so only everyday kinds are offered.
const SEATS = new Set(['Dining side chair', 'Dining arm chair', 'Office chair', 'Desk chair', 'Kids chair', 'Accent chair', 'Club chair', 'Recliner', 'Lounge chair', 'Wingback chair']);
export function plainKinds(base) { return Object.entries(KINDS).filter(([, k]) => k.base === base && k.plain && k.scan !== false && k.base !== 'other' && (!['chair', 'armchair'].includes(base) || SEATS.has(k.label))); }
// The kind that best matches a measured piece of this base type.
export function kindFor(base, w, d, h) {
  const a = [Math.max(w, d), Math.min(w, d)]; let best = null, bv = 1e9;
  for (const [id, k] of plainKinds(base)) { const b = [Math.max(k.w, k.d), Math.min(k.w, k.d)], v = Math.abs(Math.log(a[0] / b[0])) + Math.abs(Math.log(a[1] / b[1])) + .5 * Math.abs(Math.log((h || k.h) / k.h)); if (v < bv) { bv = v; best = id; } }
  return bv < 1.2 ? best : null;
}
// Search by words: every word must start a word of the name.
export function findKinds(q, base) {
  ensure();
  const words = q.toLowerCase().split(/\s+/).filter(Boolean), out = [];
  for (const [id, k] of Object.entries(KINDS)) { if (base && k.base !== base) continue; const name = k.label.toLowerCase(); if (words.every(w => name.split(/[\s-]+/).some(x => x.startsWith(w)) || name.includes(w))) out.push([id, k]); }
  return out.sort((a, b) => (b[1].plain - a[1].plain) || a[1].label.length - b[1].label.length);
}
// the commercial, medical, outdoor and other families are added the first time something searches or looks up a kind
bind(KINDS, () => { keepOld = true; try { more(fam); } finally { keepOld = false; } });
export { KINDS };
export { kindOf, kindCount, variantsOf, variantCount, variant, searchKinds, axesOf, buildId, groups, browse, namedCount, ensure } from './variants.js';
