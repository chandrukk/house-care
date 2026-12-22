// Run with: node tests/share.test.js
const assert = require('assert');
const H = require('../share.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; }; const no = async (p, re) => { await assert.rejects(p, re); n++; };
(async () => {
  const k = H.newKey(), G = 'a'.repeat(32), data = { profile: { zip: '08817' }, log: [{ title: 'Furnace – 120 €' }] };
  ok(/^[A-Za-z0-9_-]{43}$/.test(k) && k !== H.newKey());
  const t = await H.seal(data, k, 'T1');
  ok(!/08817|Furnace/.test(t), 'nothing readable'); assert.deepStrictEqual(await H.open(t, k), { at: 'T1', data }); n++;
  ok(t !== await H.seal(data, k, 'T1'), 'a new nonce each time');
  await no(H.open(t, H.newKey()), /does not open/); await no(H.open(t.replace(/"ct":"(.)/, (m, c) => '"ct":"' + (c === 'A' ? 'B' : 'A')), k), /does not open/); await no(H.open('<html>', k), /not a shared/); await no(H.open(t.replace('"v":1', '"v":2'), k), /newer version/);
  const link = H.invite('https://x.github.io/house-care/#home', G, k);
  ok(link === 'https://x.github.io/house-care/#join=' + G + '.' + k); assert.deepStrictEqual(H.readInvite(' Look: ' + link + ' '), { gist: G, key: k }); n++;
  ok(H.readInvite(G + '.' + k).gist === G && !H.readInvite(link.slice(0, -3)) && !H.readInvite('hello') && !H.readInvite('#join=../../x.' + k));
  // a pretend GitHub
  const db = {}, seen = []; const R = (s, b) => ({ status: s, ok: s < 300, json: async () => b, text: async () => b });
  const f = async (u, o) => { seen.push([u, o]); const id = u.split('/gists/')[1], m = o.method || 'GET', auth = (o.headers || {}).Authorization;
    if (m === 'POST') { db[G] = JSON.parse(o.body).files; assert.strictEqual(JSON.parse(o.body).public, false); return R(201, { id: G }); }
    if (!db[id]) return R(404, {}); if (m !== 'GET' && auth !== 'Bearer tok') return R(401, {}); if (m === 'PATCH') { db[id] = JSON.parse(o.body).files; return R(200, { id }); } if (m === 'DELETE') { delete db[id]; return R(204); } return R(200, { files: db[id] }); };
  ok(await H.push(f, 'tok', '', k, data, 'T1') === G); ok((await H.pull(f, G, k)).data.profile.zip === '08817');
  ok(!('Authorization' in seen[seen.length - 1][1].headers), 'the other phone needs no token'); ok(!seen.some(([u, o]) => (u + (o.body || '')).includes(k)), 'the key is never sent');
  data.profile.zip = '10001'; await H.push(f, 'tok', G, k, data, 'T2'); ok((await H.pull(f, G, k)).at === 'T2');
  const big = db[G][H.FILE].content; const f2 = (raw) => async (u) => (/api\.github/.test(u) ? R(200, { files: { [H.FILE]: { truncated: true, content: big.slice(0, 5), raw_url: raw } } }) : R(200, big));
  ok((await H.pull(f2('https://gist.githubusercontent.com/a/b'), G, k)).at === 'T2', 'large homes'); await no(H.pull(f2('https://evil.example/x'), G, k), /not a shared/);
  await no(H.push(f, 'bad', G, k, data, 'T'), /token/); await H.remove(f, 'tok', G); await H.remove(f, 'tok', G); n++;
  await assert.rejects(H.pull(f, G, k), (e) => e.gone === true); n++; await no(H.pull(async () => { throw new TypeError('x'); }, G, k), /connection/);
  console.log('share: ' + n + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
