// Over 200 kinds of rooms. Each line: name | group | furniture that gives it away | what layouts aim for | light (lumens per sq ft).
// The group decides decor advice; the furniture lets a scan guess the room; the aims are the default for "Find better layouts".
const RAW = `
Bedroom|sleep|bed|sleep storage flow|15
Primary bedroom|sleep|bed|sleep storage flow|15
Master suite|sleep|bed couch|sleep storage social|15
Guest bedroom|sleep|bed|sleep flow|15
Kids bedroom|kids|bed toys|open storage flow|20
Teen bedroom|sleep|bed desk|work sleep storage|20
Nursery|kids|crib|flow storage|15
Shared kids room|kids|bed|storage open flow|20
Studio apartment|living|bed couch stove|open storage flow|20
Dorm room|sleep|bed desk|storage work flow|25
Shared dorm room|sleep|bed desk|storage work flow|25
Sleeping loft|sleep|bed|sleep open|12
Bunk room|kids|bed|storage open|20
Boarding school room|sleep|bed desk|work storage|25
Hostel room|sleep|bed|storage flow|20
Hotel room|hospitality|bed tv|sleep flow|20
Hotel suite|hospitality|bed couch tv|social sleep flow|20
Living room|living|couch tv|social tv flow|15
Family room|living|couch tv|tv social open|15
Great room|living|couch dining|social flow open|15
Den|living|couch tv|tv social|15
Lounge|living|couch armchair|social open|15
Sitting room|living|armchair couch|social light|15
Parlor|living|armchair piano|social|15
Sunroom|living|armchair plant|light social|12
Conservatory|living|plant|light open|12
Media room|living|couch tv|tv social|8
Home theater|living|couch tv|tv|5
Game room|play|other|open social|25
Rec room|play|couch other|open social|25
Basement living area|living|couch tv|social open|20
Bonus room|living|couch|open storage|20
Loft living area|living|couch|open social|15
Man cave|living|couch tv|tv social|15
She shed|hobby|armchair desk|work light|25
Library|living|shelf armchair|storage light|30
Reading nook|living|armchair shelf|light|30
Music room|hobby|piano|open|25
Kitchen|kitchen|stove fridge sink|counter flow storage|35
Galley kitchen|kitchen|stove fridge|counter flow|35
Eat-in kitchen|kitchen|stove dining|counter social flow|35
Kitchenette|kitchen|fridge sink|counter storage|35
Open-plan kitchen|kitchen|stove couch|counter social flow|35
Butler's pantry|kitchen|counter|storage counter|35
Pantry|storage|shelf|storage|20
Scullery|kitchen|sink|counter|40
Dining room|dining|dining|social flow|30
Breakfast nook|dining|dining|social light|30
Formal dining room|dining|dining|social|30
Dining area|dining|dining|social flow|30
Bathroom|bath|toilet|flow storage|70
Primary bathroom|bath|toilet tub|flow storage|70
Half bath|bath|toilet|flow|60
Powder room|bath|toilet|flow|60
Guest bathroom|bath|toilet|flow storage|70
Kids bathroom|bath|toilet tub|storage flow|70
Jack-and-jill bathroom|bath|toilet|flow storage|70
Wet room|bath|toilet tub|flow|70
Shower room|bath|toilet tub|flow|70
Ensuite|bath|toilet|flow storage|70
Laundry room|utility|washer|counter storage|70
Mudroom|utility|bench|storage flow|30
Utility room|utility|washer|storage|50
Boot room|utility|bench|storage flow|30
Entryway|entry|bench side|flow storage|15
Foyer|entry|side|flow|15
Hallway|entry||flow|8
Landing|entry||flow|8
Vestibule|entry||flow|10
Stair hall|entry||flow|8
Closet|storage|shelf|storage|20
Walk-in closet|storage|wardrobe dresser|storage flow|30
Dressing room|storage|wardrobe dresser|storage light|40
Linen closet|storage|shelf|storage|20
Storage room|storage|shelf box|storage|20
Attic room|storage|box|storage open|20
Basement storage|storage|shelf box|storage|20
Garage|utility|bike|storage open|50
Workshop|hobby|desk|work storage|75
Home office|work|desk|work light storage|40
Study|work|desk shelf|work light|40
Home studio|hobby|desk|work light open|50
Art studio|hobby|desk|light open work|60
Craft room|hobby|desk|work storage|60
Sewing room|hobby|desk|work light|70
Recording studio|hobby|desk piano|work|30
Podcast room|work|desk|work|30
Photo studio|hobby|lamp|open|60
Gaming room|play|desk couch|tv work|20
Home gym|fitness|treadmill|open|50
Yoga room|fitness||open light|20
Meditation room|fitness||open|10
Sauna room|fitness|tub|flow|10
Spa room|fitness|tub|flow|20
Playroom|kids|toys|open storage|30
Homework room|kids|desk|work light|40
Toy room|kids|box|open storage|30
Nanny room|sleep|bed|sleep storage|15
In-law suite|living|bed couch|social sleep flow|15
Accessory dwelling unit|living|bed couch stove|open storage flow|20
Tiny house|living|bed stove|open storage flow|20
Cabin room|living|couch|social|15
Bedsit|living|bed stove|open storage|20
Granny flat|living|bed couch|open flow|20
Pool house|living|couch|social open|20
Guest house|living|bed couch|social sleep|15
Wine cellar|storage|shelf|storage|10
Root cellar|storage|shelf|storage|10
Panic room|storage||storage|20
Server closet|utility|other|flow|30
Boiler room|utility|radiator|flow|30
Mechanical room|utility|radiator|flow|30
Porch|outdoor|armchair|social open|10
Screened porch|outdoor|armchair couch|social open|10
Patio|outdoor|other|social open|5
Deck|outdoor|other|social open|5
Balcony|outdoor|armchair plant|light open|5
Rooftop terrace|outdoor|other|social open|5
Yard|outdoor|other|social open|5
Three-season room|outdoor|armchair|light social|12
Greenhouse|outdoor|plant|light|40
Pet room|utility|other|open|20
Dog room|utility|other|open|20
Private office|work|desk|work storage|50
Open-plan office|work|desk|work flow|50
Cubicle office|work|desk|work|50
Executive office|work|desk couch|work social|40
Shared office|work|desk|work flow|50
Coworking space|work|desk dining|work social flow|50
Meeting room|work|dining|social flow|40
Conference room|work|dining|social flow|40
Boardroom|work|dining|social|40
Huddle room|work|dining|social|40
Phone booth|work|desk|work|40
Reception area|work|desk couch|flow social|30
Waiting room|work|bench armchair|flow social|30
Break room|work|dining fridge|social flow|35
Office kitchen|kitchen|fridge sink|counter social|40
Copy room|work|other|flow storage|50
Mail room|work|shelf|storage flow|50
File room|storage|other|storage|50
Server room|utility|other|flow|50
Training room|education|dining|social work|50
Classroom|education|desk|work flow|50
Lecture hall|education|desk|work flow|50
Science lab|education|desk|work flow|75
Computer lab|education|desk|work flow|50
Art classroom|education|desk|work light|60
Music classroom|education|piano|open|50
Preschool classroom|education|desk toys|open flow storage|50
Daycare room|education|toys|open flow|50
Tutoring room|education|desk|work|50
School library|education|shelf desk|storage work light|50
Study hall|education|desk|work|50
Teachers lounge|education|couch dining|social|35
Gymnasium|fitness||open|50
Locker room|fitness|bench|flow storage|40
Cafeteria|dining|dining|social flow|40
Auditorium|public|bench|flow|30
Doctor's exam room|health|other|flow|80
Dental operatory|health|other|flow|100
Therapy office|health|armchair couch|social|30
Physical therapy room|health|bed|open flow|60
Patient room|health|bed|flow|40
Hospital ward|health|bed|flow|40
Nurses station|health|desk|work flow|60
Pharmacy|health|shelf|storage flow|70
Veterinary exam room|health|other|flow|80
Massage room|health|bed|flow|10
Salon|retail|chair sink|flow|60
Barbershop|retail|chair|flow|60
Nail salon|retail|desk chair|flow work|70
Tattoo studio|retail|chair|work light|70
Spa treatment room|health|bed|flow|15
Retail store|retail|shelf|flow open|60
Boutique|retail|shelf|flow light|60
Showroom|retail|couch|flow open|60
Bookstore|retail|shelf|storage flow|50
Grocery aisle|retail|shelf|flow|70
Stockroom|storage|shelf box|storage|40
Pop-up shop|retail|shelf|flow open|60
Gallery|retail||open flow|50
Restaurant dining room|hospitality|dining|social flow|20
Cafe|hospitality|dining counter|social flow|30
Coffee shop|hospitality|dining counter|social flow|30
Bar|hospitality|counter stool|social flow|10
Pub|hospitality|counter dining|social|15
Commercial kitchen|kitchen|stove counter|counter flow|70
Food truck|kitchen|stove counter|counter flow|60
Bakery|kitchen|counter|counter flow|60
Hotel lobby|hospitality|couch armchair|flow social|20
Banquet hall|hospitality|dining|social flow|30
Event space|public|dining|open flow|30
Wedding venue|public|dining|social open|20
Ballroom|public||open social|20
Church sanctuary|worship|bench|flow|20
Chapel|worship|bench|flow|20
Prayer room|worship||open|20
Fellowship hall|worship|dining|social open|30
Sunday school room|worship|desk|work social|50
Community center room|public|dining|open social|40
Senior center room|public|dining armchair|social flow|40
Library reading room|public|desk shelf|work light|50
Museum room|public||flow open|30
Fitness studio|fitness||open|50
Weight room|fitness|treadmill|open flow|50
Dance studio|fitness||open|50
Martial arts dojo|fitness||open|50
Climbing gym room|fitness||open|50
Spin studio|fitness|treadmill|open flow|40
Pool deck|fitness|other|open|30
Theater stage|arts|other|open|50
Dressing room backstage|arts|desk|work light|60
Rehearsal room|arts|piano|open|40
Pottery studio|arts|desk|work open|60
Woodshop|industrial|desk|work flow|75
Maker space|industrial|desk|work flow|70
Warehouse|industrial|shelf|storage flow|30
Loading dock|industrial||flow|30
Factory floor|industrial|desk|flow work|50
Laboratory|industrial|desk|work flow|75
Clean room|industrial|desk|flow|80
Garden shed|outdoor|shelf|storage|20
Boathouse|outdoor|bike|storage|20
Barn|outdoor||storage open|20
Stable|outdoor||flow|20
RV interior|living|bed couch stove|storage open|25
Camper van|living|bed|storage open|25
Boat cabin|living|bed|storage|20
Office lobby|work|couch|flow|30
Security office|work|desk|work|50
Control room|work|desk|work|30
Newsroom|work|desk|work flow|50
Call center|work|desk|work flow|50
Studio apartment kitchen|kitchen|stove fridge|counter storage|35
Basement bedroom|sleep|bed|sleep storage|15
Attic bedroom|sleep|bed|sleep storage|15
Kids playroom and guest room|kids|couch toys|open sleep|25
Office and guest room|work|desk couch|work sleep|40
Gym and office|fitness|desk treadmill|work open|50
Living and dining room|living|couch dining|social flow|20
Kitchen and dining room|kitchen|stove dining|counter social flow|35
`;
export const ROOM_TYPES = RAW.trim().split('\n').map(l => { const [name, group, has, aims, lm] = l.split('|'); return { id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, group, has: has ? has.split(' ') : [], aims: aims.split(' '), lm: +lm }; });
export const ROOM = Object.fromEntries(ROOM_TYPES.map(r => [r.id, r]));
const COMMON = new Set(['Bedroom', 'Living room', 'Kitchen', 'Bathroom', 'Home office', 'Dining room', 'Laundry room', 'Entryway', 'Garage', 'Nursery', 'Kids bedroom', 'Home gym', 'Walk-in closet', 'Studio apartment', 'Family room', 'Playroom']);
// The most likely room for the furniture found (base types), from the rooms that list it.
export function guessRoom(types) {
  const have = new Set(types); if (!have.size) return null; let best = null, bv = 0;
  for (const r of ROOM_TYPES) { if (!r.has.length) continue; const hit = r.has.filter(t => have.has(t)).length; const v = hit / r.has.length + hit * .25 + (COMMON.has(r.name) ? .3 : 0) - (r.group === 'hospitality' || r.group === 'health' || r.group === 'retail' || r.group === 'industrial' ? .5 : 0); if (hit && v > bv) { bv = v; best = r; } }
  return best;
}
export function findRooms(q) { const w = q.toLowerCase().split(/\s+/).filter(Boolean); return ROOM_TYPES.filter(r => w.every(x => r.name.toLowerCase().includes(x) || r.group.includes(x))); }
