// Pictures and furniture built from them are too big for the small store the rooms live in, so they go in the phone's
// database. If that is blocked (private browsing) they last until the app is closed. Nothing here leaves the phone.
const mem = new Map(); let db = null;
const open = () => db ||= new Promise(ok => { try { const q = indexedDB.open('roomshift', 1); q.onupgradeneeded = () => q.result.createObjectStore('files'); q.onsuccess = () => ok(q.result); q.onerror = q.onblocked = () => ok(null); } catch { ok(null); } });
const run = async (mode, fn) => { const d = await open(); if (!d) return undefined; return new Promise(ok => { try { const t = d.transaction('files', mode), q = fn(t.objectStore('files')); if (mode === 'readonly') { q.onsuccess = () => ok(q.result); q.onerror = () => ok(undefined); } else { t.oncomplete = () => ok(true); t.onerror = t.onabort = () => ok(undefined); } } catch { ok(undefined); } }); };
export async function put(key, value) { if (await run('readwrite', s => s.put(value, key))) mem.delete(key); else mem.set(key, value); }
export async function get(key) { return mem.get(key) ?? await run('readonly', s => s.get(key)); }
export async function drop(test) { for (const k of [...mem.keys()]) if (test(k)) mem.delete(k); const all = await run('readonly', s => s.getAllKeys()) || [], old = all.filter(test); if (old.length) await run('readwrite', s => { for (const k of old) s.delete(k); }); }
