// Run with: node tests/ics-ai.test.js
const assert = require('assert');
const L = require('../library.js'), I = require('../ics.js'), A = require('../ai.js');
let n = 0;
const T = '2026-12-15';
const S = { profile: { zip: '08817' }, items: [{ id: 'f', cat: 'furnace' }], cars: [], log: [{ date: '2026-08-01', tasks: ['filter:f'] }], tasks: {}, custom: [] };
const tasks = L.plan(S, T);
const ics = I.feed({ tasks, appts: [{ id: 'a1', date: '2026-12-18', time: '10:00', title: 'Plumber, kitchen', done: false }], today: T, remindAt: '08:00', digestDay: 0, digestAt: '18:00', nameOf: () => 'Joe' });
assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n')); n++;
assert.ok(ics.includes('SUMMARY:Overdue: Change the furnace filter') && ics.includes('DTSTART;VALUE=DATE:20261215'), 'overdue task sits on today'); n++;
assert.ok(ics.includes('TRIGGER:PT480M')); n++;
assert.ok(ics.includes('SUMMARY:Plumber\\, kitchen (Joe)') && ics.includes('DTSTART;TZID=America/New_York:20261218T100000') && ics.includes('TRIGGER:-PT1560M'), 'appointment with alerts the day before at 8am and an hour before'); n++;
assert.ok(ics.includes('UID:digest-20261220@house-care') && ics.includes('DTSTART;TZID=America/New_York:20261220T180000')); n++;
assert.ok(!tasks.filter((t) => t.status === 'new').some((t) => ics.includes('task-' + t.key.replace(/[^A-Za-z0-9._-]/g, '-') + '@')), 'never-logged tasks stay out of the calendar'); n++;
assert.ok(ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75)); n++;
assert.strictEqual(I.webcal(I.feedURL('me', 'g1')), 'webcal://gist.githubusercontent.com/me/g1/raw/house-care.ics'); n++;
assert.ok(I.looksLikeToken('ghp_' + 'a'.repeat(36)) && !I.looksLikeToken('x')); n++;

// Gemini answers are checked before use
const lab = A.toLabel('```json\n{"category":"waterheater","brand":"Rheem","model":"XG50T06EC36U1","serial":"Q101912345","made":"2019-10","size":"50 gal"}\n```');
assert.deepStrictEqual([lab.cat, lab.brand, lab.installed, lab.size], ['waterheater', 'Rheem', '2019-10', '50 gal']); n++;
assert.strictEqual(A.toLabel({ category: 'spaceship' }).cat, 'other'); n++;
const doc = A.toDoc({ profile: { built: 'circa 1998', beds: '4' }, items: [{ category: 'furnace', brand: 'Carrier', installed: '2012' }, { category: 'other' }], history: [{ date: '2026-03-02', title: 'Furnace repair', cost: '$350.00', vendor: 'ABC HVAC' }, { date: '2027-01-01', title: 'Future' }, { date: 'last spring', title: 'Vague' }], issues: [{ title: 'GFCI missing in kitchen', priority: 'urgent' }, { title: 'Grade slopes to house', priority: 'weird' }] }, { today: T });
assert.strictEqual(doc.profile.built, '1998'); assert.strictEqual(doc.items.length, 1); assert.strictEqual(doc.history.length, 1); assert.strictEqual(doc.history[0].cost, 350); assert.strictEqual(doc.issues[1].priority, 'soon'); n++;
const sg = A.toSuggest({ tasks: [{ title: 'Clean pond pump', every_months: 6, best_month: 4, who: 'DIY' }, { title: 'Yearly', every_months: 12 }] });
assert.deepStrictEqual(sg[0].every, [6, 'mo']); assert.deepStrictEqual(sg[0].on, [[4, 1]]); assert.deepStrictEqual(sg[1].every, [1, 'y']); n++;
assert.ok(A.docBody({ text: 'hi' }, { today: T }).contents[0].parts[0].text.includes('hi')); assert.strictEqual(A.labelBody('AAA', 'image/jpeg', {}).generationConfig.responseMimeType, 'application/json'); n++;
assert.ok(A.looksLikeKey('AIza' + 'x'.repeat(35)) && !A.looksLikeKey('nope')); n++;
console.log('ics and ai: ' + n + ' checks passed');
