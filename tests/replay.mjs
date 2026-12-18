// Fast check of furniture/clutter classification: re-runs only the object finder on scans saved by `DUMP=dir node tests/fuzz.mjs ...`.
// Usage: [V=1] node tests/replay.mjs <dir> [<dir> ...]
import fs from 'node:fs'; import v8 from 'node:v8';
import { Things } from '../js/objects.js'; import * as E from '../js/engine.js'; import { score, SCORE, summary } from './score.mjs';
const V = process.env.V, dirs = process.argv.slice(2);
for (const dir of dirs) for (const name of fs.readdirSync(dir).filter(n => n.endsWith('.bin')).sort()) {
  const d = v8.deserialize(fs.readFileSync(`${dir}/${name}`)), t = new Things(); t.build(d.fit, true); const out = t.result();
  if (V) { console.log(name, 'items', out.items.map(i => `${i.type}${i.w}x${i.d}x${i.h}`).join(' '), '| clutter', out.clutter.map(c => `${c.kind}${Math.round(c.x1 - c.x0)}x${Math.round(c.y1 - c.y0)}x${c.h}`).join(' '), '| true', d.R.items.map(i => `${i.type}${i.w}x${i.d}x${i.h}`).join(' '), '| tclutter', d.R.clutter.map(c => `${Math.round(c[2] - c[0])}x${Math.round(c[3] - c[1])}x${Math.round(c[4])}`).join(' ')); }
  score(d.R, d.f, d.k, out, E);
}
console.log(JSON.stringify(summary()));
