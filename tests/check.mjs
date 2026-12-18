// Every module of the scan maths and layout engine must load in node.
const mods = ['classes', 'catalog', 'furniture', 'rooms', 'engine', 'prompt', 'plan', 'path', 'live', 'geo', 'objects', 'outline', 'scan', 'decor', 'furniture-more', 'variants'];
let bad = 0;
for (const m of mods) { try { await import(`../js/${m}.js`); } catch (e) { bad++; console.error(`${m}.js: ${e.message}`); } }
console.log(bad ? `${bad} module(s) failed to load` : `all ${mods.length} modules load`); process.exitCode = bad ? 1 : 0;
