import fs from 'node:fs'; import v8 from 'node:v8';
const root = process.argv[2], dirs = process.argv.slice(3);
const { Things } = await import(root + '/js/objects.js'); const E = await import(root + '/js/engine.js'); const { score } = await import(root + '/tests/score.mjs');
for (const dir of dirs) for (const name of fs.readdirSync(dir).sort()) {
  const d = v8.deserialize(fs.readFileSync(`${dir}/${name}`)), t = new Things(); t.build(d.fit, true); const out = t.result();
  // best transform
  const k = d.k, Wf = d.f.W * k, Lf = d.f.L * k, TR = [(x, y) => [x, y], (x, y) => [Wf - x, y], (x, y) => [x, Lf - y], (x, y) => [Wf - x, Lf - y], (x, y) => [y, x], (x, y) => [Lf - y, x], (x, y) => [y, Wf - x], (x, y) => [Lf - y, Wf - x]];
  let best = 0, bs = -1e9; for (let q = 0; q < 8; q++) { const [a, b] = q < 4 ? [Wf, Lf] : [Lf, Wf], dc = Math.abs(a / d.R.W - 1) + Math.abs(b / d.R.L - 1); if (dc > .5) continue; let s = -dc; for (const c of d.R.clutter) { const cx = (c[0] + c[2]) / 2, cy = (c[1] + c[3]) / 2; for (const q2 of out.clutter) { const p = TR[q]((q2.x0 + q2.x1) / 2 * k, (q2.y0 + q2.y1) / 2 * k); if (Math.hypot(p[0] - cx, p[1] - cy) < 25) s++; } } if (s > bs) { bs = s; best = q; } }
  if (!(Math.min(...[0,4].map(q => { const [a, b] = q < 4 ? [Wf, Lf] : [Lf, Wf]; return Math.abs(a / d.R.W - 1) + Math.abs(b / d.R.L - 1); })) <= .5)) continue;
  const F = out.clutter.map(q => ({ p: TR[best]((q.x0 + q.x1) / 2 * k, (q.y0 + q.y1) / 2 * k), q })), FI = out.items.map(i => ({ p: TR[best](i.x * k, i.y * k), i }));
  if (process.env.GHOST) for (const f of F) { const q = f.q, bx = (a, b) => { const A = TR[best](q.x0 * k, q.y0 * k), B = TR[best](q.x1 * k, q.y1 * k); return [Math.min(A[0], B[0]), Math.min(A[1], B[1]), Math.max(A[0], B[0]), Math.max(A[1], B[1])]; }, b = bx();
    const hitC = d.R.clutter.some(c => Math.min(b[2], c[2]) - Math.max(b[0], c[0]) > 0 && Math.min(b[3], c[3]) - Math.max(b[1], c[1]) > 0), hitI = d.R.items.some(it => { const r = E.rect(it); return Math.min(b[2], r.x1) - Math.max(b[0], r.x0) > 0 && Math.min(b[3], r.y1) - Math.max(b[1], r.y0) > 0; });
    if (!hitC) console.log(name, 'GHOST', q.kind, Math.round(q.x1 - q.x0) + 'x' + Math.round(q.y1 - q.y0) + 'x' + q.h, hitI ? 'over-furniture' : 'empty-floor', 'room', d.R.W + 'x' + d.R.L); }
  d.R.items.forEach(it => { const r = E.rect(it), r0 = 14 + .4 * Math.max(r.x1 - r.x0, r.y1 - r.y0), fc = F.find(f => Math.hypot(f.p[0] - it.x, f.p[1] - it.y) < r0), fi = FI.find(f => Math.hypot(f.p[0] - it.x, f.p[1] - it.y) < r0); if (fc && !fi) console.log(name, 'FURN-AS-CLUTTER', it.type, Math.round(r.x1 - r.x0) + 'x' + Math.round(r.y1 - r.y0) + 'x' + it.h, '->', fc.q.kind, Math.round(fc.q.x1 - fc.q.x0) + 'x' + Math.round(fc.q.y1 - fc.q.y0) + 'x' + fc.q.h); });
  if (!process.env.ALL) continue;
  d.R.clutter.forEach(c => { const cx = (c[0] + c[2]) / 2, cy = (c[1] + c[3]) / 2, r = 14 + .4 * Math.max(c[2] - c[0], c[3] - c[1]); const fc = F.find(f => Math.hypot(f.p[0] - cx, f.p[1] - cy) < r), fi = FI.find(f => Math.hypot(f.p[0] - cx, f.p[1] - cy) < r);
    console.log(name, `W${d.R.W}xL${d.R.L}`, `pile ${Math.round(c[2] - c[0])}x${Math.round(c[3] - c[1])}x${Math.round(c[4])} gap${Math.round(Math.min(c[0], c[1], d.R.W - c[2], d.R.L - c[3]))}`, fc ? 'CLUTTER ' + fc.q.kind + ' ' + Math.round(fc.q.x1 - fc.q.x0) + 'x' + Math.round(fc.q.y1 - fc.q.y0) + 'x' + fc.q.h : fi ? 'ITEM ' + fi.i.type + ' ' + fi.i.w + 'x' + fi.i.d + 'x' + fi.i.h : 'MISSED'); });
}
