// Naming: preprocessing maths, tokenizer, the word list, size sanity, when to ask, crop choice, memory bounds, failure
// paths. The model is a stand-in: nothing here says how often the real one is right (see lab/recognise.html).
import assert from 'node:assert/strict';
import { WORDS, SUPPORT, lookup, familyNames } from '../js/vocab.js';
import * as R from '../js/recognise.js';
import * as N from '../js/naming.js';
import * as G from '../js/crops.js';
import { CATALOG, make } from '../js/catalog.js';
import { Scan } from '../js/scan.js';
import { cam } from '../js/path.js';
import { person, segOf, random, rooms } from './bench2.mjs';

let done = 0; const test = async (name, fn) => { try { await fn(); done++; } catch (e) { process.exitCode = 1; console.error(`FAIL ${name}: ${e.stack || e}`); } };
const near = (a, b, e = 1e-4, m = '') => assert.ok(Math.abs(a - b) <= e, `${m} ${a} vs ${b}`);
const solid = (w, h, rgb) => { const p = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) p.set([...rgb, 255], i * 4); return p; };

await test('word list', () => {
  assert.ok(WORDS.length >= 2500, 'only ' + WORDS.length);
  assert.equal(new Set(WORDS.map(w => w.name.toLowerCase())).size, WORDS.length);
  for (const w of WORDS) { assert.ok(w.base === '' || CATALOG[w.base], `${w.name}: base ${w.base}`); assert.ok(w.h > 0 && w.h <= 240, `${w.name}: height ${w.h}`); assert.ok(w.name.length > 1 && !/[|:]/.test(w.name)); }
  const t = lookup('christmas tree'); assert.ok(t && t.holiday && !t.base); assert.ok(WORDS.indexOf(t) < R.CORE); assert.ok(!Object.values(CATALOG).some(c => /christmas/i.test(c.label)));
  assert.equal(lookup('nightstand').base, 'nightstand'); assert.equal(lookup('stack of books').store, 'books'); assert.ok(lookup('refrigerator').fixed); assert.ok(lookup('barbecue grill').outdoor);
});
await test('preprocessing numbers', () => {
  const out = R.preprocess(solid(10, 20, [255, 0, 128]), 10, 20, 8); assert.equal(out.length, 3 * 64);
  [1, 0, 128 / 255].forEach((v, c) => near(out[c * 64 + 27], (v - R.MEAN[c]) / R.STD[c], 1e-5, 'channel ' + c));
  // same size: untouched. A wide picture: only the middle is kept.
  const w = 12, h = 4, p = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) p.set([x * 20, y * 60, 7, 255], (y * w + x) * 4);
  const o = R.preprocess(p, w, h, 4); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) near(o[y * 4 + x], ((x + 4) * 20 / 255 - R.MEAN[0]) / R.STD[0], 1e-5, 'crop');
  // shrinking smooths: a one-pixel checkerboard comes out grey, not black or white
  const c = new Uint8ClampedArray(64 * 64 * 4); for (let i = 0; i < 64 * 64; i++) c.set((i + (i / 64 | 0)) % 2 ? [255, 255, 255, 255] : [0, 0, 0, 255], i * 4);
  const s = R.preprocess(c, 64, 64, 8); near(s[27] * R.STD[0] + R.MEAN[0], .5, .03, 'grey');
});
await test('softmax and unit length', () => {
  const p = R.softmax([.3, .2, .1], 100); near(p[0] + p[1] + p[2], 1, 1e-6); near(p[0] / p[1], Math.exp(10), Math.exp(10) * 1e-4); near(p[1] / p[2], Math.exp(10), Math.exp(10) * 1e-4);
  const v = R.unit([3, 4]); near(v[0], .6); near(v[1], .8);
  const u = R.unit([.5, -.3, .8, .01]), back = R.unpack(R.pack(u)); assert.ok(R.dot(u, back) > .995);
});
await test('tokenizer', () => {
  const vocab = { '<|startoftext|>': 1, '<|endoftext|>': 2, 'c': 3, 'a': 4, 't</w>': 5, 'ca': 6, 'cat</w>': 7, 's</w>': 8, '.</w>': 9 };
  const t = R.tokenizer(vocab, '#version\nc a\nca t</w>'); assert.deepEqual(t.ids('  Cat  s. '), [1, 7, 8, 9, 2]);
  assert.equal(t.ids('s '.repeat(200)).length, 77); assert.equal(t.ids('s '.repeat(200))[76], 2);
});
await test('size sanity and position', () => {
  const night = lookup('nightstand'), tall = { type: 'other', h: 84, w: 20, d: 16 };
  assert.equal(R.sizeFit(night, { type: 'other', h: 26, w: 20, d: 16 }), 1); assert.ok(R.sizeFit(night, tall) < .1);
  assert.ok(R.sizeFit(lookup('mug'), { type: 'other', h: 30, w: 80, d: 60 }) < .05);
  assert.ok(R.sizeFit(lookup('book'), { type: 'clutter', h: 6, w: 20, d: 20 }) === 1);
  assert.ok(R.sizeFit(lookup('barbecue grill'), { type: 'other', h: 45, w: 40, d: 20 }) < 1); assert.equal(R.sizeFit(lookup('barbecue grill'), { type: 'other', h: 45, w: 40, d: 20, outdoors: true }), 1);
  const words = [night, lookup('wardrobe')], vecs = new Map([['nightstand', R.unit([1, .02])], ['wardrobe', R.unit([1, 0])]]), best = R.score([R.unit([1, .02])], words, vecs, tall);
  assert.equal(best[0].word.name, 'wardrobe', 'a 7 ft thing is not a nightstand');
});
await test('asking thresholds', () => {
  const w = lookup('Christmas tree'), other = lookup('coat rack'), t = { type: 'other' }, pair = (p, q, sim = .3, word = w) => [{ word, p, sim }, { word: other, p: q, sim }];
  assert.equal(R.decide(pair(.8, .05), t), 'sure'); assert.equal(R.decide(pair(.5, .3), t), 'ask', 'no clear lead'); assert.equal(R.decide(pair(.3, .2), t), 'ask');
  assert.equal(R.decide(pair(.05, .04), t), 'unknown'); assert.equal(R.decide(pair(.9, .01, .1), t), 'unknown', 'nothing really matches');
  assert.equal(R.decide(pair(.8, .05), t, true), 'ask', 'the small model only asks');
  assert.equal(R.decide(pair(.3, .2, .3, lookup('bed')), { type: 'bed' }), 'keep', 'agrees with the scan'); assert.equal(R.decide(pair(.05, .04), { type: 'bed' }), 'keep');
  assert.equal(R.decide(pair(.3, .2), { type: 'nightstand' }), 'ask', 'disagrees with the scan'); assert.equal(R.decide(pair(.3, .2), { type: 'clutter' }), 'keep');
  assert.equal(R.decide(pair(.9, .01, .3, lookup('bare wall')), t), 'keep');
  assert.equal(R.decide(pair(.9, .01, .3, lookup('nightstand')), { type: 'other', h: 84, w: 20, d: 16 }), 'ask', 'never renames silently to the wrong size');
});

// A stand-in for onnxruntime: a picture's vector is its colour, a word's vector is looked up by its text.
const COLOR = { 'Christmas tree': [0, 1, 0], 'nightstand': [1, 0, 0], 'stack of books': [0, 0, 1] };
class T { constructor(type, data, dims) { this.type = type; this.data = data; this.dims = dims; } }
const texts = [], tok = { BOS: 1, EOS: 2, ids: s => { texts.push(s); return [1, texts.length + 2, 2]; } };
const fake = (fail = () => false) => ({ calls: 0, inputNames: ['input_ids', 'pixel_values', 'attention_mask'], async run(f) {
  this.calls++; if (fail(this.calls)) throw new Error('out of memory');
  const [n, L] = f.input_ids.dims, px = f.pixel_values.data, rgb = [0, 1, 2].map(c => px[c * 224 * 224] * R.STD[c] + R.MEAN[c]), img = R.unit(rgb.map(v => v + .01)), t = new Float32Array(n * 3);
  assert.equal(f.input_ids.type, 'int64'); assert.equal(f.attention_mask.data.length, n * L);
  for (let i = 0; i < n; i++) { const id = Number(f.input_ids.data[i * L + 1]), said = texts[id - 3] || '', name = Object.keys(COLOR).find(k => [...R.PROMPTS, ...R.PILE_PROMPTS].some(p => p(k) === said)); t.set(R.unit(COLOR[name] || [-1, -1, -1]), i * 3); }
  const logits = new Float32Array(n); for (let i = 0; i < n; i++) logits[i] = 100 * R.dot(img, t.subarray(i * 3, i * 3 + 3));
  return { image_embeds: { data: img }, text_embeds: { data: t }, logits_per_image: { data: logits } };
} });
const memStore = () => { const m = new Map(); return { m, getAll: async () => new Map(m), put: async rows => { for (const [k, v] of rows) m.set(k, v); } }; };
const crop = rgb => ({ px: solid(224, 224, rgb), w: 224, h: 224 });
const target = (o = {}) => ({ ref: { t: 'item', id: 'a' }, type: 'other', w: 40, d: 40, h: 70, where: 'by wall 1', crops: [crop([0, 255, 0])], ...o });
const WL = Object.keys(COLOR).map(lookup).concat(lookup('bare wall'), lookup('couch'));

await test('a Christmas tree the app has no data for comes out as one; words are cached', async () => {
  const s = memStore(), session = fake(), t = target();
  const [r] = await R.nameAll(new R.Namer(session, T, tok), [t], { words: WL, store: s });
  assert.equal(r.level, 'sure'); assert.equal(r.name, 'Christmas tree'); assert.equal(r.choices.length, 3 > WL.length ? WL.length : r.choices.length); assert.equal(t.crops, null, 'pictures are let go');
  assert.equal(s.m.size, WL.length); assert.equal(texts.filter(x => /christmas tree/i.test(x)).length, 3, 'three wordings'); const before = session.calls; await R.nameAll(new R.Namer(session, T, tok), [target()], { words: WL, store: s }); assert.equal(session.calls - before, 1, 'only the picture the second time');
});
await test('words added later are embedded; answers are remembered', async () => {
  const s = memStore(); await R.nameAll(new R.Namer(fake(), T, tok), [target()], { words: WL.slice(0, 2), store: s }); await R.nameAll(new R.Namer(fake(), T, tok), [target()], { words: WL, store: s, extra: ['grandpa chair'] });
  assert.equal(s.m.size, WL.length + 1);
  const [r] = await R.nameAll(new R.Namer(fake(), T, tok), [target()], { words: WL, store: s, learned: [{ name: 'grandpa chair', v: R.pack(R.unit([.01, 1.01, .01])) }] });
  assert.equal(r.name, 'grandpa chair'); assert.ok(r.mine);
});
await test('model failures', async () => {
  await assert.rejects(R.nameAll(new R.Namer(fake(() => true), T, tok), [target()], { words: WL, store: memStore() }));
  const broken = { getAll: async () => { throw new Error('no IndexedDB'); }, put: async () => { throw new Error('no IndexedDB'); } };
  assert.equal((await R.nameAll(new R.Namer(fake(), T, tok), [target()], { words: WL, store: broken }))[0].name, 'Christmas tree');
  // fails while reading the less common words: go on with those that are ready
  const many = [...WL, ...WORDS.filter(w => !WL.includes(w)).slice(0, R.CORE + 300)], core = R.firstWords(many).length, f = fake(n => n > 1 + Math.ceil(core / R.BATCH));
  assert.equal((await R.nameAll(new R.Namer(f, T, tok), [target()], { words: many, store: memStore() }))[0].name, 'Christmas tree');
});
await test('common words are named first, the rest follow', async () => {
  const many = [...WL, ...WORDS.filter(w => !WL.includes(w))], s = memStore(), got = [];
  const run = () => R.nameAll(new R.Namer(fake(), T, tok), [target()], { words: many, store: s, post: m => { if (m.type === 'result') got.push({ n: s.m.size, m }); } });
  const [last] = await run(); assert.equal(got.length, 1); assert.equal(got[0].m.final, false); assert.equal(got[0].n, R.CORE); assert.equal(got[0].m.results[0].name, 'Christmas tree'); assert.equal(last.name, 'Christmas tree'); assert.equal(s.m.size, WORDS.length);
  await run(); assert.equal(got.length, 1, 'all kept: one answer only');
  const first = R.firstWords(WORDS); assert.equal(first.length, R.CORE); for (const n of ['Christmas tree', 'piano', 'clothes', 'books', 'barbecue grill', 'guitar', 'couch']) assert.ok(first.includes(lookup(n)), n);
});
await test('families: synonyms count together and show the plain name', () => {
  for (const [n, f] of [['grand piano', 'piano'], ['upright piano', 'piano'], ['jacket', 'clothes'], ['bookends', 'books'], ['charcoal grill', 'barbecue grill'], ['acoustic guitar', 'guitar'], ['artificial Christmas tree', 'Christmas tree'], ['balalaika', 'balalaika']]) assert.equal(lookup(n).family, f, n);
  assert.ok(familyNames('piano').includes('grand piano')); for (const h of SUPPORT['Christmas tree']) assert.ok(lookup(h), h);
  for (const w of WORDS) { assert.ok(lookup(w.family), 'plain name ' + w.family); assert.ok(w.prior > 0); }
  assert.ok(lookup('balalaika').prior < lookup('nightstand').prior); assert.ok(lookup('meat slicer').prior < 1 && lookup('piano').prior > 1);
  const r = (name, p) => ({ word: lookup(name), p, sim: .3 });
  // the numbers seen on a real piano photo: no word is sure, the family is
  let best = R.families([r('piano', .18), r('upright piano', .16), r('grand piano', .13), r('organ', .06)], { type: 'other' });
  assert.equal(best[0].word.name, 'piano'); near(best[0].p, .47, 1e-9); assert.equal(R.decide(best, { type: 'other', h: 48 }), 'sure');
  assert.equal(R.families([r('grand piano', .6), r('piano', .05)], { type: 'other' })[0].word.name, 'grand piano', 'one stands out');
  assert.equal(R.families([r('jacket', .3), r('clothes', .02)], { type: 'clutter' })[0].word.name, 'clothes', 'a pile has the plain name');
  // hints help the tree, do not compete with it, and are nothing without it
  best = R.families([r('Christmas tree', .19), r('tree skirt', .16), r('artificial Christmas tree', .12)], { type: 'other' });
  assert.equal(best[0].word.name, 'Christmas tree'); near(best[0].p, .31 + .3 * .16, 1e-9); assert.ok(!best.some(b => b.family === 'tree skirt'));
  assert.equal(R.families([r('tinsel', .9), r('Christmas tree', .01)], {})[0].family, 'tinsel');
  // only the best few members count, however big the family
  near(R.families(['jacket', 'coat', 'hoodie', 'sweater', 'shirt', 'jeans', 'pants'].map(n => r(n, .1)), {})[0].p, .4, 1e-9);
});
await test('commonness, and piles', () => {
  const words = [lookup('balalaika'), lookup('guitar')], v = R.unit([1, 0]), vecs = new Map([['balalaika', v], ['guitar', v]]);
  assert.equal(R.score([v], words, vecs, { type: 'other' })[0].word.name, 'guitar', 'equal evidence: the common thing wins');
  const pile = [lookup('couch'), lookup('clothes')], pv = new Map([['couch', R.unit([1, .1])], ['clothes', R.unit([.9, .4])], ['pile:clothes', R.unit([1, .1])]]);
  assert.equal(R.score([R.unit([1, .1])], pile, pv, { type: 'clutter', h: 8 })[0].word.name, 'clothes');
});
await test('crop choice', () => {
  const s = {}, c = (id, dist, whole, sharp, area) => ({ id, dist, whole, sharp, area });
  for (const x of [c('far', 120, 1, 5, .1), c('cutoff', 20, .4, 99, .9), c('close', 40, .7, 3, .5), c('crisp', 90, .8, 50, .2), c('dull', 130, .9, 1, .05)]) G.keepBest(s, x);
  assert.equal(s.closest.id, 'close'); assert.equal(s.sharpest.id, 'crisp'); assert.equal(s.whole.id, 'far'); assert.equal(G.chosen(s).length, 3);
  const flat = solid(16, 16, [90, 90, 90]), edge = solid(16, 16, [0, 0, 0]); for (let i = 0; i < 256; i += 2) edge.set([255, 255, 255, 255], i * 4);
  assert.equal(N.sharpness(flat, 16, 16), 0); assert.ok(N.sharpness(edge, 16, 16) > 1000);
  const q = N.square([0, .4, .5, .6], 600, 800); near(q.side, 336, .01); assert.equal(q.sx, 0); near(q.sy, 232, .01);
});
await test('memory stays bounded and pictures are dropped', async () => {
  const s = new N.Shots(20, 1000); for (let i = 0; i < 500; i++) s.add(i, { toBlob: ok => ok({ size: 10, id: i }) });
  assert.ok(s.map.size <= 20 && s.size <= 1000); assert.equal(s.size, s.map.size * 10); assert.ok([...s.map.keys()].some(k => k < 100) && [...s.map.keys()].some(k => k > 350), 'still spread over the scan');
  let open = 0, most = 0; const views = [...s.map.keys()].map((id, i) => ({ id, box: [.2, .2, .5, .5], whole: 1, dist: 100 - i }));
  const out = await N.cutCrops([{ ref: 1, views }, { ref: 2, views }, { ref: 3, views: [{ id: -1, box: [0, 0, 1, 1], whole: 1, dist: 1 }] }], s,
    async b => { most = Math.max(most, ++open); return { width: 100, height: 100, close: () => open--, id: b.id }; }, pic => solid(224, 224, [pic.id % 255, 0, 0]));
  assert.equal(out.length, 2); for (const t of out) { assert.ok(t.crops.length >= 1 && t.crops.length <= 3); assert.equal(t.views, undefined); }
  assert.equal(most, 1, 'one picture open at a time'); assert.equal(open, 0); assert.equal(s.map.size, 0); s.drop(); assert.equal(s.map, null);
});

const roomWith = () => { const a = make('nightstand', { x: 30, y: 10, h: 25 }), b = make('other', { x: 100, y: 100, w: 36, d: 36, h: 70 }); return { a, b, r: { W: 144, L: 132, cuts: [], doors: [], windows: [], items: [a, b], clutter: [{ kind: 'box', name: 'boxes', x0: 4, y0: 60, x1: 30, y1: 80, h: 8 }] } }; };
await test('names reach items, piles and room.stuff', () => {
  const { a, b, r } = roomWith(), tree = lookup('Christmas tree'), books = lookup('stack of books');
  const res = (ref, level, w, choices = [w]) => ({ ref, level, name: w.name, base: w.base, store: w.store, choices: choices.map(c => ({ name: c.name, base: c.base, store: c.store, p: .4 })), vec: R.pack(R.unit([1, 0, 0])) });
  const targets = [{ ref: { t: 'item', id: b.id }, w: 36, d: 36, h: 70, where: 'x' }, { ref: { t: 'item', id: a.id }, w: 20, d: 16, h: 25, where: 'x' }, { ref: { t: 'clutter', x0: 4, y0: 60 }, w: 26, d: 20, h: 8, where: 'x' }, { ref: { t: 'seen', n: 0, x: 120, y: 20 }, w: 20, d: 20, h: 60, where: 'x' }];
  N.applyResults(r, targets, [res(targets[0].ref, 'sure', tree), res(targets[1].ref, 'ask', lookup('end table')), res(targets[2].ref, 'sure', books), res(targets[3].ref, 'sure', tree)]);
  assert.equal(b.name, 'Christmas tree'); assert.equal(b.type, 'other'); assert.deepEqual([b.w, b.d, b.h], [36, 36, 70], 'measured size stays');
  assert.equal(r.items.length, 3); assert.equal(r.items[2].name, 'Christmas tree 2'); assert.equal(a.name, 'Nightstand'); assert.equal(r.asks.length, 1);
  assert.equal(r.clutter[0].name, 'stack of books'); assert.deepEqual(r.stuff, [{ kind: 'books', count: 1, where: 'by wall 4' }]);
  const html = N.askBlock(r); assert.ok(/Is this an end table\?/.test(html) && /data-other/.test(html));
  const db = { rooms: [r] }; assert.ok(N.answer(db, r, r.asks[0].key, 'my <b>thing</b>')); assert.equal(a.name, 'My <b>thing</b>'); assert.equal(db.learned.length, 1); assert.equal(r.asks.length, 0); assert.equal(N.askBlock(r), '');
  // something the person renamed meanwhile is left alone
  const x = roomWith(), was = new Map([[x.b.id, 'Other piece']]); x.b.name = 'Gran’s clock';
  N.applyResults(x.r, [{ ref: { t: 'item', id: x.b.id } }], [res({ t: 'item', id: x.b.id }, 'sure', tree)], was); assert.equal(x.b.name, 'Gran’s clock');
});
await test('without the model everything is as before', async () => {
  const { r } = roomWith(), before = JSON.stringify(r.items), logs = [], store = new Map();
  globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
  const shots = new N.Shots(); shots.put(1, { size: 1 }); globalThis.createImageBitmap = async () => { throw new Error('old phone'); };
  await N.nameRoom(r, [{ ref: { t: 'item', id: r.items[0].id }, views: [{ id: 1, box: [0, 0, 1, 1], whole: 1, dist: 1 }] }], shots, { db: { rooms: [r] }, save() {}, render() { assert.fail('nothing to redraw'); }, toast() {}, log: m => logs.push(m), worker: () => assert.fail('no pictures, no worker') });
  assert.equal(JSON.stringify(r.items), before); assert.equal(shots.map, null); assert.deepEqual(r.stuff, [{ kind: 'boxes', count: 1, where: 'by wall 4' }]);
  // the page died while naming: smaller model next time, then none
  const db = {}; store.set('roomshift.naming', 'main'); assert.equal(N.tierFor(db, localStorage), 'small'); assert.equal(N.tierFor(db, localStorage), 'small'); store.set('roomshift.naming', 'small'); assert.equal(N.tierFor(db, localStorage), 'off');
});

await test('a second round of names replaces the first, not the person', () => {
  const { a, b, r } = roomWith(), res = (ref, name, level = 'sure') => ({ ref, level, name, base: lookup(name).base, store: lookup(name).store, choices: [{ name, base: '', store: '', p: .5 }] });
  const targets = [a, b].map(i => ({ ref: { t: 'item', id: i.id }, w: 20, d: 20, h: 40 })).concat({ ref: { t: 'seen', n: 0, x: 60, y: 60 }, w: 20, d: 20, h: 60 });
  const apply = N.rounds(r, targets), was = () => new Map([[a.id, a.name], [b.id, b.name]]), first = was();
  apply([res(targets[0].ref, 'coat rack'), res(targets[1].ref, 'piano'), res(targets[2].ref, 'Christmas tree')], first); assert.equal(r.items.length, 3); assert.equal(a.name, 'Coat rack'); assert.equal(a.type, 'other');
  b.name = 'Mum’s piano';
  apply([res(targets[1].ref, 'couch')], first); assert.equal(a.name, 'Nightstand'); assert.equal(a.type, 'nightstand'); assert.equal(b.name, 'Mum’s piano'); assert.equal(r.items.length, 2, 'the extra thing went with its name');
});

await test('view geometry', () => {
  const f = { th: .3, camH: 54, W: 144, L: 132, d: [1.2, 1.4, 144 / 54 - 1.2, 132 / 54 - 1.4] }; f.d = [1.4, 1.2, 132 / 54 - 1.4, 144 / 54 - 1.2];
  for (const [x, y] of [[0, 0], [.7, -.4]]) { const [X, Y] = G.toRoom(f, x, y), [a, b] = G.fromRoom(f, X, Y); near(a, x, 1e-9); near(b, y, 1e-9); }
  // a camera looking straight at a thing has it in the middle of the picture; one facing away does not have it at all
  const [X, Y] = G.toRoom(f, 0, 2.5), box = { x0: X - 8, x1: X + 8, y0: Y - 8, y1: Y + 8, h: 40 }, level = d => ({ fwd: [0, d, 0], right: [d, 0, 0], up: [0, 0, 1] });
  const v = G.viewOf(f, { pos: [0, 0], pose: level(1), W: 960, H: 1280 }, box); near((v.box[0] + v.box[2]) / 2, .5, .03); near(v.dist, 135, 1); assert.equal(v.whole, 1);
  assert.equal(G.viewOf(f, { pos: [0, 0], pose: level(-1), W: 960, H: 1280 }, box), null);
});
await test('views from a simulated scan', () => {
  const Rm = rooms.bedroom, P = person(Rm, 'still', 5), seg = segOf(P, Rm, random(9)); cam.f = .76; const s = new Scan({ height: { h: P.camH, sd: .05 } });
  let job = null, at = 0, id = 0;
  for (let t = 0; t < P.T; t += .1) { s.see(P.gray(t, 240, 320), 240, 320, P.sensed(t)); if (job && t >= at) { s.measured(job, job.r, 960, 1280); job.key.fr.jid = job.id; job = null; } if (!job) { job = s.take(); if (job) { job.id = ++id; job.r = seg(t, 48, 64); at = t + .3; } } }
  const f = s.finish(); assert.ok(f); const out = s.things.result(), targets = G.targetsOf(f, s.fit.frames, out), items = targets.filter(t => t.ref.t === 'item');
  console.log(`simulated bedroom: ${items.length} of ${out.items.length} pieces have views, ${targets.filter(t => t.ref.t === 'seen').length} extra things`);
  assert.ok(items.length >= Math.ceil(out.items.length / 2)); for (const t of targets) { assert.ok(t.views.length >= 1 && t.views.length <= 8); for (const v of t.views) assert.ok(v.box.every(n => n >= 0 && n <= 1) && v.box[2] > v.box[0] && v.box[3] > v.box[1] && v.id > 0); }
});
await test('a thing only the naming step knows about is found on the floor', () => {
  cam.f = .76;
  // a camera 54 in up, tilted 20 degrees down, sees a "tree"-labelled shape whose foot is on the floor
  const f = { th: 0, camH: 54, W: 200, L: 200, d: [1.5, 1.5, 200 / 54 - 1.5, 200 / 54 - 1.5] }, p = -.35, pose = { fwd: [0, Math.cos(p), Math.sin(p)], right: [1, 0, 0], up: [0, -Math.sin(p), Math.cos(p)] };
  const g = { gw: 36, gh: 48, cls: new Uint8Array(36 * 48) }; for (let y = 0; y < 48; y++) for (let x = 0; x < 36; x++) g.cls[y * 36 + x] = y >= 34 ? 3 : y >= 12 && x >= 14 && x < 22 ? 4 : 0;
  const frames = [0, 1, 2].map(() => ({ g, pose, W: 960, H: 1280, pos: [0, 0] })), found = G.seenOnly(f, frames, [], []);
  assert.equal(found.length, 1); assert.ok(found[0].h > 20 && found[0].h < 96 && found[0].w >= 6 && found[0].w < 60, JSON.stringify(found[0]));
  assert.equal(G.seenOnly(f, frames.slice(0, 2), [], []).length, 0, 'two views are not enough');
});
console.log(process.exitCode ? 'recognise: FAILED' : `recognise: ${done} checks passed (${WORDS.length} words)`);
