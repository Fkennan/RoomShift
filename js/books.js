// Organizing and home-layout books. Add a line to add a book.
export const BOOKS = [
  ['The Life-Changing Magic of Tidying Up', 'Marie Kondo', 'Sort by category instead of by room, and keep only what you want to keep. The best start if you own too much.', 'declutter'],
  ['Spark Joy', 'Marie Kondo', 'The illustrated follow-up, with drawings for folding and for arranging drawers.', 'declutter'],
  ['The Home Edit', 'Clea Shearer & Joanna Teplin', 'Clear bins, labels and color order, shown room by room with photos you can copy.', 'systems'],
  ['Decluttering at the Speed of Life', 'Dana K. White', 'A method that never makes a bigger mess halfway through. Good for short bursts.', 'declutter'],
  ['How to Manage Your Home Without Losing Your Mind', 'Dana K. White', 'Honest daily habits for people who do not find housekeeping natural.', 'habits'],
  ['Organizing from the Inside Out', 'Julie Morgenstern', 'Work out why a space fails before buying containers for it. A longtime classic.', 'systems'],
  ['It’s All Too Much', 'Peter Walsh', 'Starts from the life you want in a room, then decides what belongs there.', 'declutter'],
  ['The Gentle Art of Swedish Death Cleaning', 'Margareta Magnusson', 'Short, funny and kind. Clearing out so that nobody else has to.', 'declutter'],
  ['Goodbye, Things', 'Fumio Sasaki', 'One man’s move to extreme minimalism in a small Tokyo apartment.', 'declutter'],
  ['How to Keep House While Drowning', 'KC Davis', 'Small, forgiving routines for low-energy stretches. Very quick to read.', 'habits'],
  ['Making Space, Clutter Free', 'Tracy McCubbin', 'Names the common reasons people hold on to things, and how to get past each one.', 'declutter'],
  ['Cozy Minimalist Home', 'Myquillyn Smith', 'The order in which to arrange a room: furniture first, decor last.', 'layout'],
  ['The Interior Design Handbook', 'Frida Ramstedt', 'Rules of thumb for spacing, proportion and light, with diagrams. Pairs well with this app.', 'layout'],
  ['A Pattern Language', 'Christopher Alexander and others', 'Over 250 patterns for why some rooms feel good. Huge, and best read by dipping in.', 'layout'],
  ['Remodelista: The Organized Home', 'Julie Carlson & Margot Guralnick', 'Simple storage ideas that look good left out in the open.', 'systems'],
  ['Styled', 'Emily Henderson', 'How to arrange shelves and surfaces so that they look finished instead of cluttered.', 'layout'],
  ['Outer Order, Inner Calm', 'Gretchen Rubin', 'Tiny, quick ideas. Read a page, then clear a shelf.', 'habits'],
  ['The Minimalist Home', 'Joshua Becker', 'A room-by-room plan for owning less, from the easiest room to the hardest.', 'declutter'],
  ['The Organized Mind', 'Daniel J. Levitin', 'The brain science behind why giving everything a place works.', 'habits'],
  ['Organizing Solutions for People with ADHD', 'Susan C. Pinsky', 'Fewer steps and open storage. Useful for anyone who never puts lids back on.', 'systems'],
  ['Real Life Organizing', 'Cassandra Aarssen', 'Low-cost systems for busy homes, many built from things you already have.', 'systems'],
  ['Organized Enough', 'Amanda Sullivan', 'Aims for a house that works, not a perfect one.', 'habits'],
].map(([title, author, why, topic], id) => ({ id, title, author, why, topic }));
export const TOPIC = { declutter: 'Clearing out', systems: 'Storage systems', habits: 'Daily habits', layout: 'Room layout' };
// Deal from a shuffled deck so nothing repeats until every book has come up.
let deck = [];
export function deal(n) {
  const hand = [];
  while (hand.length < n) {
    if (!deck.length) { deck = BOOKS.filter(b => !hand.includes(b)); for (let i = deck.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [deck[i], deck[j]] = [deck[j], deck[i]]; } }
    hand.push(deck.pop());
  }
  return hand;
}
