// Run with: node tests/library.test.js
const assert = require('assert');
const L = require('../library.js');
let n = 0;
const T = '2026-12-15';
const base = () => ({ profile: { zip: '08817', setup: true }, items: [], cars: [], log: [], tasks: {}, custom: [] });
const find = (p, k) => p.find((t) => t.key === k);

// Climate from ZIP
assert.ok(L.coldFromZip('08817')); assert.ok(!L.coldFromZip('33101')); assert.ok(!L.coldFromZip('78701')); n++;

// Freeze tasks only in cold places
let S = base(); assert.ok(find(L.plan(S, T), 'spigot-off')); S.profile.zip = '33101'; assert.ok(!find(L.plan(S, T), 'spigot-off')); S.profile.winter = 'cold'; assert.ok(find(L.plan(S, T), 'spigot-off')); n++;

// Never-logged interval task is "new"; logging it moves it ahead
S = base(); S.items = [{ id: 'f', cat: 'furnace', name: 'Furnace' }];
let t = find(L.plan(S, T), 'filter:f'); assert.strictEqual(t.status, 'new'); n++;
S.log = [{ date: '2026-11-01', tasks: ['filter:f'] }]; t = find(L.plan(S, T), 'filter:f'); assert.strictEqual(t.due, '2027-02-01'); assert.strictEqual(t.status, 'later'); n++;
// Pets: monthly
S.profile.pets = 'yes'; t = find(L.plan(S, T), 'filter:f'); assert.strictEqual(t.due, '2026-12-01'); assert.strictEqual(t.status, 'overdue'); n++;
// Owner's own interval wins
S.tasks['filter:f'] = { every: [2, 'mo'] }; assert.strictEqual(find(L.plan(S, T), 'filter:f').due, '2027-01-01'); n++;
// Snooze and off
S.tasks['filter:f'] = { snooze: '2027-03-01' }; assert.strictEqual(find(L.plan(S, T), 'filter:f').due, '2027-03-01'); n++;
S.tasks['filter:f'] = { off: true }; assert.strictEqual(find(L.plan(S, T), 'filter:f').status, 'off'); n++;
// "Don't know" start date
S.tasks['filter:f'] = { firstDue: '2026-12-29' }; S.log = []; assert.strictEqual(find(L.plan(S, T), 'filter:f').due, '2026-12-29'); n++;

// Seasonal task lands on its best date after the last one
S = base(); S.log = [{ date: '2025-11-30', tasks: ['gutters'] }];
assert.strictEqual(find(L.plan(S, T), 'gutters').due, '2026-04-15'); n++;
S.log.push({ date: '2026-12-01', tasks: ['gutters'] }); assert.strictEqual(find(L.plan(S, T), 'gutters').due, '2027-04-15'); n++;
S = base(); S.log = [{ date: '2026-10-20', tasks: ['spigot-off'] }]; assert.strictEqual(find(L.plan(S, T), 'spigot-off').due, '2027-10-25'); n++;

// Alarm replacement from the install year
S = base(); S.profile.alarmsYear = '2018'; assert.strictEqual(find(L.plan(S, T), 'alarm-replace').due, '2028-07-01'); n++;
S.profile.alarms = 'sealed'; assert.ok(!find(L.plan(S, T), 'alarm-batt')); n++;

// Cars: electric has no oil, NJ inspection from the sticker date, miles bring a task forward
S = base(); S.cars = [{ id: 'e', make: 'Tesla', fuel: 'ev', miles: 30000, milesAt: T, perMonth: 1000 }, { id: 'g', make: 'Honda', fuel: 'gas', miles: 60000, milesAt: T, perMonth: 1000, inspDue: '2027-03' }];
let p = L.plan(S, T);
assert.ok(!find(p, 'oil:e') && find(p, 'oil:g')); n++;
assert.strictEqual(find(p, 'rotate:e').mi, 6250); assert.strictEqual(find(p, 'rotate:g').mi, 7500); n++;
assert.ok(find(p, 'brakelube:e') && !find(p, 'brakelube:g')); n++;
assert.strictEqual(find(p, 'inspect:g').due, '2027-03-01'); assert.ok(!find(p, 'inspect:e')); n++;
S.log = [{ date: '2026-10-15', tasks: ['oil:g'], miles: 56000 }];
t = find(L.plan(S, T), 'oil:g'); assert.strictEqual(t.dueMiles, 63500); assert.strictEqual(t.milesLeft, 3500); assert.strictEqual(t.due, L.addD(T, Math.round(3500 / 1000 * 30.44))); n++;
assert.strictEqual(L.estMiles({ miles: 10000, milesAt: '2026-11-15', perMonth: 3044 }, T), 13000); n++;
S.log = [{ date: '2025-03-01', tasks: ['inspect:g'] }]; assert.strictEqual(find(L.plan(S, T), 'inspect:g').due, '2027-03-01'); n++;

// Replaced items drop out; custom tasks and vendor plans show up
S = base(); S.items = [{ id: 'a', cat: 'washer', retired: '2026-01-01' }, { id: 'b', cat: 'washer' }];
p = L.plan(S, T); assert.ok(!find(p, 'clean:a') && find(p, 'clean:b')); n++;
S.custom = [{ id: 'x', title: 'Pest visit', target: 'house', every: [3, 'mo'] }, { id: 'y', title: 'Gone', target: 'nope', every: [1, 'y'] }];
p = L.plan(S, T); assert.ok(find(p, 'c:x')); assert.ok(!find(p, 'c:y')); n++;

// Sorting: overdue first
S = base(); S.items = [{ id: 'f', cat: 'furnace' }]; S.log = [{ date: '2026-01-01', tasks: ['filter:f'] }];
assert.strictEqual(L.plan(S, T)[0].key, 'filter:f'); n++;

assert.ok(/budget/.test(L.ageNote({ cat: 'waterheater', installed: '2010' }, T))); assert.strictEqual(L.ageNote({ cat: 'washer' }, T), ''); n++;
assert.strictEqual(L.addM('2026-01-31', 1), '2026-02-28'); n++;
// A season that just passed is due now for a new home, not weeks overdue
S = base(); t = find(L.plan(S, T), 'leaves'); assert.strictEqual(t.due, T); assert.strictEqual(t.status, 'soon'); n++;
// Miles with no monthly figure still move toward due (1,000 a month assumed)
S = base(); S.cars = [{ id: 'g', make: 'Honda', fuel: 'gas', miles: 70000, milesAt: T }]; S.log = [{ date: '2026-10-01', tasks: ['oil:g'], miles: 60000 }];
t = find(L.plan(S, T), 'oil:g'); assert.ok(t.milesLeft < 0 && t.status === 'overdue'); n++;
console.log('library: ' + n + ' checks passed');
