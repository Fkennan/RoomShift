// Headlines from public RSS feeds. rss2json.com turns RSS into something a web page can read (free, no account).
// To change sources, edit FEEDS. "only" keeps a trade feed on topic.
export const FEEDS = [
  { name: 'Apartment Therapy', url: 'https://www.apartmenttherapy.com/organizing.rss' },
  { name: 'Woodworking Network', url: 'https://www.woodworkingnetwork.com/rss.xml', only: /cabinet|closet|storage|furniture|shel(f|v)|drawer|kitchen|hardware|organi[sz]|wardrobe|pantry/i },
  { name: 'Kitchen & Bath Design News', url: 'https://www.kitchenbathdesign.com/feed/', only: /cabinet|closet|storage|kitchen|counter|island|pantry|drawer|shel(f|v)|organi[sz]|hardware|bath/i },
  { name: 'Homes & Gardens', url: 'https://www.homesandgardens.com/feeds/tag/organizing' },
  { name: 'Yanko Design', url: 'https://www.yankodesign.com/tag/storage/feed/' },
];
// Shown until the first live load works. Collected 6 December 2026.
export const STARTER = [
  ['Knoll adds a five-piece storage line by architect Sam Chermayeff', 'https://www.finallyoffline.com/article/knoll-chermayeff-storage-collection-morlseca', 'Finally Offline', '2026-10-09'],
  ['IKEA’s KOMPISHÄNG furniture is made to be carried from home to home', 'https://www.domino.com/style-shopping/ikea-kompishang-moving-furniture-collection-2026/', 'Domino', '2026-08-03'],
  ['Richelieu shows a flexible closet system and a pull-down closet rod', 'https://www.woodworkingnetwork.com/closets/richelieu-brings-innovation-and-design-versatility-2026-closets-conference-expo', 'Woodworking Network', '2026-07-23'],
  ['IKEA PS 2026 arrives with 44 small-space pieces', 'https://www.archiproducts.com/en/news/the-new-ikea-ps-2026-furniture-collection_110370', 'Archiproducts', '2026-05-14'],
  ['Kitchen cabinet makers are moving into closets', 'https://www.woodworkingnetwork.com/closets/whos-claiming-closet', 'Woodworking Network', '2026-03-23'],
  ['Hardware Resources launches NorthPoint modular closet cabinets', 'https://www.woodworkingnetwork.com/news/woodworking-industry-news/new-closet-line-offers-quick-entry-fast-growing-closet-market', 'Woodworking Network', '2026-03-06'],
].map(([title, link, source, date]) => ({ title, link, source, date: +new Date(date + 'T12:00'), kind: kind(title) }));
export function kind(t) {
  if (/cabinet|closet|kitchen|pantry|drawer|counter|island|wardrobe|hardware/i.test(t)) return 'cabinets';
  if (/furniture|sofa|couch|chair|table|desk|bed\b|bookcase|shel(f|v)|ikea|nightstand|stool|bench/i.test(t)) return 'furniture';
  return 'organizing';
}
const KEY = 'roomshift.news', plain = s => new DOMParser().parseFromString(String(s), 'text/html').body.textContent.trim();
export function cached() { try { const c = JSON.parse(localStorage.getItem(KEY)); return c?.items?.length ? c : null; } catch { return null; } }
export async function refresh(onPart = () => {}) {
  const old = cached()?.items || [], got = []; let ok = 0;
  for (const f of FEEDS) {
    try {
      const r = await fetch('https://api.rss2json.com/v1/api.json?rss_url=' + encodeURIComponent(f.url)), j = await r.json();
      if (j.status !== 'ok') throw 0; ok++;
      for (const i of j.items) {
        const title = plain(i.title), link = String(i.link || ''), date = +new Date(String(i.pubDate).replace(' ', 'T') + 'Z');
        if (!title || !/^https?:\/\//.test(link) || (f.only && !f.only.test(title))) continue;
        got.push({ title, link, source: f.name, date: date || 0, kind: kind(title) });
      }
      onPart(merge(got, old));
    } catch { /* one source being down should not hide the others */ }
    await new Promise(r => setTimeout(r, 900)); // the free service limits quick bursts
  }
  if (!ok) throw new Error('offline');
  const c = { at: Date.now(), items: merge(got, old) };
  try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* private mode */ }
  return c;
}
function merge(a, b) { const s = new Set(); return [...a, ...b].filter(i => !s.has(i.link) && s.add(i.link)).sort((x, y) => y.date - x.date).slice(0, 60); }
