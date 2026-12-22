// Run with: node tests/weekend.test.js
const assert = require('assert');
const L = require('../library.js'), W = require('../weekend.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const T = '2026-12-22';
const S = { profile: { zip: '08817', since: '2026-12-15', trees: 'yes' }, items: [{ id: 'f', cat: 'furnace', name: 'Furnace', notes: 'Filter size 16x25x1' }, { id: 'r', cat: 'fridge', name: 'Fridge', brand: 'LG', model: 'LFX1' }, { id: 'w', cat: 'washer', name: 'Washer', location: 'basement' }],
  cars: [{ id: 'c', make: 'Honda', model: 'Accord', fuel: 'gas', year: '2020', miles: 40000 }], log: [], tasks: { 'filter:f': { lastDone: '2026-07-01' }, 'service:f': { lastDone: '2025-12-01' }, 'pressure:c': { off: true } }, custom: [{ id: 'v1', title: 'Pest visit', vendorId: 'x', who: 'Joe Pest', every: [3, 'mo'], target: 'house' }] };
const tradeOf = (t) => (t.target === 'car' ? 'car' : /furnace/i.test(t.title) ? 'hvac' : 'other');
const run = (mins, skip) => W.weekend(L.plan(S, T), S, { mins, skip, tradeOf });
[30, 60, 120, 240].forEach((m) => { const w = run(m); ok(w.minutes <= m && w.jobs.length > 0, 'fits ' + m); });
const w = run(60), keys = w.jobs.map((t) => t.key);
ok(keys.includes('alarm-test'), 'safety comes first');
ok(keys.includes('filter:f') && w.buy.some((b) => b.what === 'Furnace filter' && b.spec === '16x25x1'), 'overdue filter with its size on the shopping list');
ok(!keys.includes('pressure:c') && !keys.includes('service:f'), 'turned-off and pro-only tasks are not mine to do');
ok(!run(60, ['filter:f']).jobs.some((t) => t.key === 'filter:f') && !run(60, ['filter:f']).buy.some((b) => b.what === 'Furnace filter'), 'not today swaps the job and its parts out');
ok(w.pros.some(([k, ts]) => k === 'hvac' && ts.some((t) => t.key === 'service:f')), 'pro jobs grouped by trade');
ok(!w.pros.some(([, ts]) => ts.some((t) => t.key === 'c:v1')), 'a regular visit is not something to book');
ok(w.pros.every(([, ts]) => ts.every((t) => !keys.includes(t.key))), 'nothing is listed twice');
const two = run(120);
ok(two.jobs.length > 3 && two.big.some((t) => t.key === 'gutters'), 'a 2-hour job is offered beside the quick ones, not instead of them');
ok(W.weekend(L.plan(S, T), S, { mins: 30, keep: ['gutters'], tradeOf }).jobs.some((t) => t.key === 'gutters'), 'a ticked job stays when the time changes');
ok(!w.pros.some(([, ts]) => ts.some((t) => t.status === 'new')), 'never-logged jobs are not booked');
const all = run(2000);
ok(all.places.some(([p]) => p === 'Basement') && all.places.some(([p]) => p === 'Cars') && all.places.some(([p]) => p === 'Outside'), 'grouped by place');
ok(all.buy.some((b) => b.what === 'Refrigerator water filter' && b.spec === 'LG LFX1'), 'fridge filter by model');
ok(Object.keys(W.BUY).every((k) => { const [a, c] = k.split(':'); return (!c ? L.HOUSE : c === 'car' ? L.CAR : L.ITEM[c] || []).some((t) => t.k === a); }), 'every shopping entry matches a real task');
ok(/To buy:\n/.test(W.asText(w)) && /16x25x1/.test(W.asText(w)), 'list as text');
console.log('weekend: ' + n + ' checks passed');
