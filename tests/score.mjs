// Matches found furniture/clutter to the true ones by position and counts hits and mix-ups (used by fuzz.mjs and replay.mjs).
// Scoring of found furniture/clutter against the true ones: the found room is mapped back onto the true room
// (one of 8 turns/flips, the one that matches best), then each found thing is matched to the nearest true thing by position.
export const SCORE = { fi: 0, fTP: 0, ft: 0, fCov: 0, ci: 0, cTP: 0, ct: 0, cCov: 0, c2f: 0, f2c: 0, fGhost: 0, cGhost: 0 };
export function score(R, f, k, out, E) {
  const Wf = f.W * k, Lf = f.L * k, TR = [(x, y) => [x, y], (x, y) => [Wf - x, y], (x, y) => [x, Lf - y], (x, y) => [Wf - x, Lf - y], (x, y) => [y, x], (x, y) => [Lf - y, x], (x, y) => [y, Wf - x], (x, y) => [Lf - y, Wf - x]];
  const tf = i => i < 4 ? [Wf, Lf] : [Lf, Wf];
  const T = R.items.map(i => { const r = E.rect(i); return { cat: 'f', x: i.x, y: i.y, b: r, rad: 14 + .4 * Math.max(r.x1 - r.x0, r.y1 - r.y0) }; }).concat(R.clutter.map(c => ({ cat: 'c', x: (c[0] + c[2]) / 2, y: (c[1] + c[3]) / 2, b: { x0: c[0], y0: c[1], x1: c[2], y1: c[3] }, rad: 14 + .4 * Math.max(c[2] - c[0], c[3] - c[1]) })));
  const box = (m, x0, y0, x1, y1) => { const a = m(x0 * k, y0 * k), b = m(x1 * k, y1 * k); return { x0: Math.min(a[0], b[0]), y0: Math.min(a[1], b[1]), x1: Math.max(a[0], b[0]), y1: Math.max(a[1], b[1]) }; };
  const found = m => out.items.map(i => ({ cat: 'f', p: m(i.x * k, i.y * k) })).concat(out.clutter.map(c => ({ cat: 'c', p: m((c.x0 + c.x1) / 2 * k, (c.y0 + c.y1) / 2 * k), b: box(m, c.x0, c.y0, c.x1, c.y1) })));
  const ov = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)), ar = a => (a.x1 - a.x0) * (a.y1 - a.y0);
  // a found item is matched by its centre; a found clutter patch by overlap with the true pile (merged piles still count) or, failing that, by its centre
  const near = (g, pool) => { if (g.cat === 'c') { let b = null, bo = 0; for (const t of pool) { const o = ov(g.b, t.b) / Math.min(ar(g.b), ar(t.b)); if (o > .25 && o > bo && (t.cat === 'c' || o > .6)) { bo = o; b = t; } } if (b) return b; } let b = null, bd = 1e9; for (const t of pool) { const d = Math.hypot(t.x - g.p[0], t.y - g.p[1]); if (d < t.rad && d < bd) { bd = d; b = t; } } return b; };
  let best = null;
  for (let q = 0; q < 8; q++) { const [a, b] = tf(q), dc = Math.abs(a / R.W - 1) + Math.abs(b / R.L - 1); if (dc > .5) continue; const hit = found(TR[q]).filter(g => near(g, T)?.cat === g.cat).length - dc; if (!best || hit > best.hit) best = { q, hit }; }
  if (!best) return;
  const F = found(TR[best.q]), covF = new Set(), covC = new Set(), badF = new Set(), badC = new Set();
  for (const g of F) {
    const t = near(g, T); if (g.cat === 'f') { SCORE.fi++; if (!t) SCORE.fGhost++; else if (t.cat === 'f') { SCORE.fTP++; covF.add(t); } else { SCORE.c2f++; badC.add(t); } }
    else { SCORE.ci++; if (!t) SCORE.cGhost++; else if (t.cat === 'c') { SCORE.cTP++; for (const u of T) if (u.cat === 'c' && ov(g.b, u.b) / ar(u.b) > .25) covC.add(u); covC.add(t); } else { SCORE.f2c++; badF.add(t); } }
  }
  const detail = { q: best.q, map: TR[best.q], T, found: F.map(g => ({ cat: g.cat, p: g.p, hit: T.indexOf(near(g, T)) })) };
  const tf2 = T.filter(t => t.cat === 'f'), tc = T.filter(t => t.cat === 'c'); SCORE.ft += tf2.length; SCORE.ct += tc.length; SCORE.fCov += covF.size; SCORE.cCov += covC.size;
  SCORE.fBad = (SCORE.fBad || 0) + [...badF].filter(t => !covF.has(t)).length; SCORE.cBad = (SCORE.cBad || 0) + [...badC].filter(t => !covC.has(t)).length;
  return { ...detail, covC: [...covC].map(t => T.indexOf(t)) };
}
export function summary() {
  const pct = (a, b) => b ? +(a / b * 100).toFixed(1) : null, SM = { furnPrec: pct(SCORE.fTP, SCORE.fi), furnRecall: pct(SCORE.fCov, SCORE.ft), clutPrec: pct(SCORE.cTP, SCORE.ci), clutRecall: pct(SCORE.cCov, SCORE.ct), clutAsFurn: SCORE.c2f, clutAsFurnMissed: SCORE.cBad || 0, furnAsClut: SCORE.f2c, furnAsClutMissed: SCORE.fBad || 0, furnAsClutPct: pct(SCORE.fBad || 0, SCORE.ft), clutAsFurnPct: pct(SCORE.cBad || 0, SCORE.ct), trueFurn: SCORE.ft, trueClut: SCORE.ct, foundFurn: SCORE.fi, foundClut: SCORE.ci };
  
  return SM;
}
