// Background worker: builds one piece of furniture at a time from its photos, so the app stays smooth meanwhile.
import { build } from './build3d.js';
onmessage = ({ data: d }) => { try { const t = performance.now(), m = build(d.item, d.views, { others: d.others }); m.ms = Math.round(performance.now() - t); m.id = d.id; postMessage(m, m.why ? [] : [m.pos.buffer, m.nor.buffer, m.uv.buffer, m.idx.buffer, m.tex.px.buffer]); } catch (e) { postMessage({ id: d.id, why: String(e?.stack || e).split('\n').slice(0, 2).join(' ') }); } };
