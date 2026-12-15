// Run with: node tests/help.test.js  (per-task help: guide and local pros)
const assert = require('assert');
const A = require('../ai.js');
let n = 0;
const ctx = { title: 'Check tire pressure', kind: 'task', thing: 'car: 2019 Honda Accord', zip: '08817', today: '2026-12-15', home: '', where: '', note: '' };
const gb = A.guideBody(ctx);
assert.deepStrictEqual(gb.tools, [{ google_search: {} }]); assert.ok(!gb.generationConfig.responseMimeType, 'no JSON mode with tools'); n++;
assert.ok(gb.contents[0].parts[0].text.includes('08817') && gb.contents[0].parts[0].text.includes('Honda Accord')); n++;
const meta = { groundingChunks: [{ web: { uri: 'https://example.com/a', title: 'Tire guide' } }, { web: { uri: 'http://bad.example', title: 'x' } }], searchEntryPoint: { renderedContent: '<div>chips</div>' } };
const txt = 'Here you go:\n```json\n{"summary":"Keeps tires safe.","options":[{"way":"Do it yourself","cost":"$0","note":"Own gauge"},{"way":"Gas station air pump","cost":"$0 to $2"},{"note":"no way"}],"pro_cost":{"low":"$40","high":20,"unit":"per visit"},"diy":{"ok":true,"difficulty":"Easy","time":"10 minutes","steps":["Check when cold","Add air"],"tools":[{"name":"Tire gauge","cost":"$12"},"Air pump"],"parts":[]},"call_pro_when":"A tire keeps losing air","business_type":"tire shop"}\n```';
const g = A.toGuide(txt, meta);
assert.strictEqual(g.options.length, 2, 'options with no name are dropped'); n++;
assert.deepStrictEqual([g.proCost.low, g.proCost.high], [20, 40], 'low and high are put in order'); n++;
assert.deepStrictEqual(g.diy.tools, [{ name: 'Tire gauge', cost: 12 }, { name: 'Air pump', cost: 0 }]); n++;
assert.strictEqual(g.sources.length, 1, 'only https sources'); assert.strictEqual(g.suggest, '<div>chips</div>'); assert.strictEqual(g.business, 'tire shop'); n++;
const g2 = A.toGuide('{"summary":"Gas line work.","diy":{"ok":false,"steps":["do not"]},"pro_cost":{"low":200,"high":400}}', {});
assert.ok(!g2.diy.ok && g2.diy.steps.length === 0, 'unsafe DIY shows no steps'); n++;
assert.strictEqual(A.toGuide('Sorry, I cannot help', {}), null); n++;
const pb = A.prosBody(Object.assign({ business: 'tire shop' }, ctx));
assert.deepStrictEqual(pb.tools, [{ google_maps: {} }]); assert.ok(/40 minutes/.test(pb.contents[0].parts[0].text) && pb.contents[0].parts[0].text.includes('tire shop')); n++;
const pm = { groundingChunks: [{ maps: { uri: 'https://maps.google.com/?cid=1', title: "Joe's Tire & Auto", placeId: 'places/abc' } }, { web: { uri: 'https://example.com/r', title: 'Reviews' } }] };
const pt = '{"pros":[{"name":"Joe\'s Tire and Auto","rating":4.8,"reviews":"1,204","phone":"(732) 555-0100","town":"Edison","drive_minutes":8,"why":"Top rated"},{"name":"Far Away Tires","rating":5,"reviews":20,"drive_minutes":300},{"name":"Metro Tire","rating":7,"reviews":90,"town":"Metuchen","drive_minutes":12},{"name":"Third","rating":4.9}],"note":""}';
const p = A.toPros(pt, pm, '08817');
assert.deepStrictEqual(p.pros.map((x) => x.name), ["Joe's Tire and Auto", 'Metro Tire'], 'far away dropped, at most 2'); n++;
assert.strictEqual(p.pros[0].reviews, 1204); assert.strictEqual(p.pros[1].rating, 0, 'bad rating cleared'); n++;
assert.strictEqual(p.pros[0].url, 'https://maps.google.com/?cid=1', 'matched to the Maps place'); assert.ok(p.pros[1].url.startsWith('https://www.google.com/maps/search/?api=1&query=Metro%20Tire')); n++;
assert.deepStrictEqual(p.sources.map((s) => s.uri), ['https://example.com/r']); n++;
// Grounded calls move on to the next model when one has no free grounding.
(async () => {
  const seen = []; const store = { v: {}, getItem(k) { return this.v[k] || null; }, setItem(k, v) { this.v[k] = v; } };
  const f = async (url) => { const m = url.match(/models\/([^:]+)/)[1]; seen.push(m); if (m !== 'gemini-2.5-flash') return { ok: false, status: m === 'gemini-flash-latest' ? 429 : 400, json: async () => ({ error: { message: 'Search grounding is not supported' } }) }; return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"a":1}' }] }, groundingMetadata: { x: 1 } }] }) }; };
  const r = await A.askGrounded(gb, 'k', store, f);
  assert.deepStrictEqual(r, { text: '{"a":1}', meta: { x: 1 } }); assert.strictEqual(seen.length, 4); assert.strictEqual(store.v['housecare-gemini-gmodel'], 'gemini-2.5-flash'); n++;
  const bad = async () => ({ ok: false, status: 403, json: async () => ({ error: { message: 'denied' } }) });
  await assert.rejects(A.askGrounded(gb, 'k', { getItem() { return null; }, setItem() { } }, bad), /did not accept/); n++;
  console.log('help: ' + n + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
