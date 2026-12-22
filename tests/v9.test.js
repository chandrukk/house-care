// QA fixes B32, B33, B34. Run with: node tests/v9.test.js
const assert = require('assert');
const L = require('../library.js'), A = require('../ai.js'), V = require('../voice-parse.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; }; const eq = (a, b, m) => { assert.strictEqual(a, b, m); n++; };
const T = '2026-12-22'; // a Tuesday
const plan = (S, t) => L.plan(Object.assign({ profile: { setup: true, zip: '08817', deck: 'wood', trees: 'yes', since: '2025-01-01' }, items: [], cars: [], log: [], tasks: {}, custom: [] }, S), t || T);
const get = (S, k, t) => plan(S, t).find((x) => x.key === k);

// B33: sticker and card dates
const car = (o) => Object.assign({ id: 'g', make: 'Honda', fuel: 'gas', miles: 0 }, o);
eq(get({ cars: [car({ regDue: '2026-12-01' })] }, 'register:g').status, 'soon', 'not overdue inside the due month');
eq(get({ cars: [car({ regDue: '2026-11-01' })] }, 'register:g').status, 'overdue');
eq(get({ cars: [car({ inspDue: '2028-11-01' })], log: [{ date: '2026-11-10', tasks: ['inspect:g'] }] }, 'inspect:g').due, '2028-11-30', 'a new sticker date counts after one was logged');
eq(get({ cars: [car({ regDue: '2027-01-01' })], log: [{ date: '2026-12-10', tasks: ['register:g'] }] }, 'register:g').due, '2028-01-31', 'renewed a little early: a year from the card');
eq(get({ cars: [car({ inspDue: '2026-10-01' })], log: [{ date: '2026-12-10', tasks: ['inspect:g'] }] }, 'inspect:g').due, '2028-12-10', 'done late: two years from then');
// B33: every 2 or 3 years
eq(get({ log: [{ date: '2026-06-10', tasks: ['deck-seal'] }] }, 'deck-seal').due, '2028-05-15');
eq(get({ log: [{ date: '2026-05-01', tasks: ['deck-seal'] }] }, 'deck-seal').due, '2028-05-15');
eq(get({ log: [{ date: '2025-06-10', tasks: ['roof-pro'] }] }, 'roof-pro').due, '2028-05-01');
eq(get({ log: [{ date: '2026-12-01', tasks: ['gutters'] }] }, 'gutters').due, '2027-04-15', 'twice a year is unchanged');
// B33: mileage
const m = { cars: [car({ miles: 20000, milesAt: '2026-12-01' })], log: [{ date: '2026-12-01', tasks: ['oil:g'], miles: 16000 }] };
const k = plan(m).find((x) => x.target === 'car' && x.mi && x.key.startsWith('oil')).key; m.log[0].tasks = [k];
eq(get(m, k, '2026-12-22').due, get(m, k, '2027-02-10').due, 'the due date stays put with no monthly miles');
eq(L.milesOn({ miles: 20000, milesAt: '2026-12-01', perMonth: 1000 }, '2026-11-01'), 19014);
eq(L.milesOn({}, T), 0);
const e = { cars: m.cars, log: [{ date: '2026-12-01', tasks: [k], miles: 0, milesEst: 16000 }] };
eq(get(e, k).due, get(m, k).due, 'an estimate still spaces the next visit');
eq(L.estMiles({ miles: 5000, milesAt: '2026-01-01' }, T), 5000, 'the shown odometer is not a guess');

// B34
const ctx = { today: T, vendors: [{ id: 'v', name: 'Bug Busters', trade: 'pest' }], items: [{ id: 'w', name: 'Washer', cat: 'washer' }, { id: 'd', name: 'Dishwasher', cat: 'dishwasher' }], cars: [{ id: 'c', make: 'Honda', model: 'Accord' }] };
const p = (t) => V.parse(t, ctx);
eq(p('pest guy came Monday').date, '2026-12-21'); eq(p('pest guy came Friday').date, '2026-12-18'); eq(p('pest guy came Tuesday').date, T);
eq(p('plumber coming Friday at 10').date, '2026-12-25', 'a coming visit is still ahead');
eq(p('the dishwasher is leaking').targetId, 'd'); eq(p('the washer is leaking').targetId, 'w');
let r = p('pest guy came, it was 5 days ago'); eq(r.cost, 0); eq(r.date, '2026-12-17'); eq(r.title, 'Pest guy came');
eq(p('cleaned the gutters for 2 hours').cost, 0); eq(p('pest guy came, it was 120').cost, 120); eq(p('paid 85 for the plumber today').cost, 85);
r = p('plumber in 2 weeks'); eq(r.kind, 'appt'); eq(r.date, '2027-01-05'); eq(r.title, 'Plumber');
eq(p('plumber coming two weeks from now').date, '2027-01-05'); eq(p('chimney sweep in a couple of days').date, '2026-12-24');
r = p('plumber coming 12 January at 3pm'); eq(r.date, '2027-01-12'); eq(r.time, '15:00'); eq(r.title, 'Plumber coming');
eq(p('plumber coming on the 12th of January').date, '2027-01-12'); eq(p('furnace serviced 12 November').date, '2026-11-12'); eq(p('furnace serviced November 12').date, '2026-11-12');
eq(p('I marked 12 boxes and cleaned the filter').date, T, '"marked 12" is not March');

// B32
const enums = []; (function walk(o) { if (o && typeof o === 'object') { if (Array.isArray(o.enum)) enums.push(...o.enum); Object.values(o).forEach(walk); } })(A.docBody({ text: 'x' }, { today: T }));
ok(enums.length > 20 && !enums.includes(''), 'no blank choices');
const json = { contents: [], generationConfig: { responseMimeType: 'application/json' } };
const good = { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"a":1}' }] } }] }) }, bad = (s) => ({ ok: false, status: s, json: async () => ({ error: { message: 'x' } }) });
const store = () => { const o = {}; return { getItem: (x) => o[x] || null, setItem: (x, v) => { o[x] = v; }, o }; };
(async () => {
  for (const s of [503, 429]) { let c = 0; const st = store(); eq(await A.ask(json, 'k', st, async () => (c++ ? good : bad(s))), '{"a":1}', s + ': the next model is tried'); eq(Object.keys(st.o).length, 0, 'and the usual one is asked first next time'); }
  let c = 0; await assert.rejects(A.ask(json, 'k', store(), async () => { c++; return bad(503); }), /busy right now/); eq(c, A.MODELS.length);
  c = 0; await assert.rejects(A.ask(json, 'k', store(), async () => { c++; return bad(403); }), /did not accept/); eq(c, 1, 'a bad key is not retried');
  await assert.rejects(A.ask(json, 'k', store(), async () => ({ ok: true, json: async () => ({ candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: '{"a":' }] } }] }) })), /cut off/); n++;
  await assert.rejects(A.ask(json, 'k', store(), async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"a":' }] } }] }) })), /cut off/); n++;
  console.log('v9: ' + n + ' checks passed');
})().catch((x) => { console.error(x); process.exit(1); });
