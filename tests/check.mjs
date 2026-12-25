// Every module of the scan maths and layout engine must load in node.
const mods = ['classes', 'catalog', 'furniture', 'rooms', 'engine', 'prompt', 'plan', 'path', 'live', 'geo', 'objects', 'outline', 'scan', 'decor', 'furniture-more', 'variants', 'vocab', 'crops', 'recognise', 'naming', 'ideas', 'idea-list', 'place', 'coach'];
let bad = 0;
for (const m of mods) { try { await import(`../js/${m}.js`); } catch (e) { bad++; console.error(`${m}.js: ${e.message}`); } }
console.log(bad ? `${bad} module(s) failed to load` : `all ${mods.length} modules load`); process.exitCode = bad ? 1 : 0;
// Files that need a browser to run (app.js, seg.js, brain.js, sw.js) are at least parsed, which catches duplicate names and typos.
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
const files = ['sw.js', ...readdirSync(new URL('../js/', import.meta.url)).filter(f => f.endsWith('.js')).map(f => 'js/' + f)];
let syn = 0;
for (const f of files) { try { execFileSync(process.execPath, ['--check', new URL('../' + f, import.meta.url).pathname], { stdio: 'pipe' }); } catch (e) { syn++; console.error(`${f}: ${String(e.stderr).split('\n').slice(0, 5).join(' ')}`); } }
console.log(syn ? `${syn} file(s) do not parse` : `all ${files.length} files parse`); if (syn) process.exitCode = 1;
