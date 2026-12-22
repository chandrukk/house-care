// Run with: node tests/scan.test.js
const assert = require('assert');
const L = require('../library.js'), SC = require('../scan.js');
let n = 0;
const T = '2026-12-20';

// The answer is checked: kinds, dates, money, VIN, next steps and the warranty end.
const sc = SC.toScan('```json\n' + JSON.stringify({
  kind: 'service', title: 'Water heater service', date: '2026-12-18', vendor: { name: 'Edison Plumbing', phone: '(732) 555-0100 ext' }, total: '$245.00', parts: 45, labor: 200,
  subject: { category: 'waterheater', brand: 'Rheem', model: 'XG50T06EC36U1', serial: 'Q1019 12345' },
  work: ['Flushed the tank', 'Tested the relief valve'],
  next: [{ title: 'Replace the anode rod', due_in_months: 12 }, { title: 'Flush the water heater', repeat_months: 12 }, { title: 'Relief valve drips', repair: true }, { title: 'Old date', due_date: '2020-01-01' }],
}) + '\n```', { today: T });
assert.deepStrictEqual([sc.kind, sc.date, sc.total, sc.vendor.phone, sc.work.length], ['service', '2026-12-18', 245, '(732) 555-0100 ', 2]); n++;
assert.strictEqual(sc.next[0].due, '2027-12-18'); assert.strictEqual(sc.next[1].repeat, 12); assert.ok(sc.next[2].repair); assert.strictEqual(sc.next[3].due, ''); n++;
const odd = SC.toScan({ kind: 'spaceship', date: '2027-05-01', subject: { vin: '1hgcv1f3xla000001', is_car: 'true' }, odometer: -5 }, { today: T });
assert.deepStrictEqual([odd.kind, odd.date, odd.title, odd.subject.vin, odd.subject.isCar, odd.odometer], ['other', '', 'Document', '1HGCV1F3XLA000001', true, 0]); n++;
const rc = SC.toScan({ kind: 'receipt', title: 'New washer', date: '2026-11-02', subject: { category: 'washer', brand: 'LG' }, warranty: { months: 12, covers: 'Parts and labor' } }, { today: T });
assert.deepStrictEqual([rc.warranty.bought, rc.warranty.end], ['2026-11-02', '2027-11-02'], 'warranty end from purchase date + months'); n++;

// Matching: serial beats everything, two fridges are a question, a car invoice goes to the car.
const items = [{ id: 'w1', cat: 'waterheater', name: 'Water heater', brand: 'Rheem', model: '', serial: 'Q101912345' }, { id: 'f1', cat: 'fridge', name: 'Kitchen fridge', brand: 'LG' }, { id: 'f2', cat: 'fridge', name: 'Garage fridge', brand: 'GE' }];
const cars = [{ id: 'c1', name: 'Tesla', make: 'Tesla', model: 'Model Y', year: '2023', notes: '' }, { id: 'c2', name: 'Accord', make: 'Honda', model: 'Accord', year: '2020', notes: 'VIN 1HGCV1F3XLA000001' }];
let m = SC.matchTarget(sc, items, cars);
assert.deepStrictEqual([m.type, m.id, m.sure], ['item', 'w1', true]); n++;
m = SC.matchTarget(SC.toScan({ kind: 'invoice', title: 'Fridge repair', subject: { category: 'fridge' } }, { today: T }), items, cars);
assert.strictEqual(m.type, 'item'); assert.strictEqual(m.sure, false, 'two fridges and no brand: ask'); assert.strictEqual(m.options.length, 2); n++;
m = SC.matchTarget(SC.toScan({ kind: 'invoice', title: 'Fridge repair', subject: { category: 'fridge', brand: 'GE' } }, { today: T }), items, cars);
assert.deepStrictEqual([m.id, m.sure], ['f2', true], 'the brand tells them apart'); n++;
m = SC.matchTarget(SC.toScan({ kind: 'car', title: 'Oil change', odometer: 40210, subject: { car_make: 'Honda', car_model: 'Accord Sport' } }, { today: T }), items, cars);
assert.deepStrictEqual([m.type, m.id, m.sure], ['car', 'c2', true]); n++;
m = SC.matchTarget(SC.toScan({ kind: 'car', title: 'Service', subject: { vin: '1HGCV1F3XLA000001' } }, { today: T }), items, cars);
assert.strictEqual(m.id, 'c2', 'VIN in the car notes'); n++;
m = SC.matchTarget(rc, items, cars);
assert.deepStrictEqual([m.type, m.newItem.cat, m.newItem.brand], ['new', 'washer', 'LG'], 'a receipt for something new offers a new item'); n++;
m = SC.matchTarget(SC.toScan({ kind: 'invoice', title: 'Gutter cleaning' }, { today: T }), items, cars);
assert.deepStrictEqual([m.type, m.sure], ['house', true]); n++;
m = SC.matchTarget(SC.toScan({ kind: 'invoice', title: 'Fridge repair', subject: { category: 'fridge' } }, { today: T }), items, cars, { type: 'item', id: 'f1' });
assert.deepStrictEqual([m.id, m.sure], ['f1', true], 'scanned from the item itself'); n++;

// Next steps: a repair goes to the Fix list, routine advice becomes or changes a task, a date moves a task.
const S = { profile: { zip: '08817' }, items: [items[0]], cars: [], log: [], tasks: {}, custom: [] };
const ts = L.plan(S, T).filter((t) => t.targetId === 'w1');
const flushKey = ts.find((t) => /flush/i.test(t.title)).key;
const guess = (title) => /flush/i.test(title) ? [flushKey] : [];
const acts = SC.nextActions(sc.next, { tasks: ts, guess, date: sc.date, today: T, doneKeys: [flushKey] });
assert.deepStrictEqual(acts.map((a) => a.act), ['once', 'every', 'fix', 'fix']); n++;
assert.strictEqual(acts[1].same, true, 'yearly flush is already yearly'); assert.strictEqual(acts[1].on, false); assert.strictEqual(acts[2].priority, 'soon'); assert.strictEqual(acts[3].priority, 'later'); n++;
const mv = SC.nextActions([{ title: 'Flush again', due: '2027-06-01', miles: 0, repeat: 0 }], { tasks: ts, guess, date: '2026-12-18', today: T, doneKeys: [] });
assert.deepStrictEqual([mv[0].act, mv[0].due, mv[0].on], ['move', '2027-06-01', true]); n++;
const nw = SC.nextActions([{ title: 'Clean the intake screen', repeat: 6 }], { tasks: ts, guess, date: '2026-12-18', today: T });
assert.deepStrictEqual([nw[0].act, nw[0].every, nw[0].firstDue], ['new', [6, 'mo'], '2027-06-18']); n++;

// The plan honours advice: dueBy until the task is next done, one-off tasks leave once done, at-miles tasks.
S.tasks[flushKey] = { dueBy: '2027-03-01', dueFrom: '2026-12-18' };
S.log.push({ date: '2026-12-18', tasks: [flushKey] });
let t = L.plan(S, T).find((x) => x.key === flushKey);
assert.deepStrictEqual([t.due, t.why], ['2027-03-01', 'advice']); n++;
S.log.push({ date: '2027-02-20', tasks: [flushKey] });
t = L.plan(S, '2027-02-21').find((x) => x.key === flushKey);
assert.strictEqual(t.due, '2028-02-20', 'done again after the advice: back to the normal interval'); n++;
S.custom.push({ id: 'o1', title: 'Replace the anode rod', target: 'w1', every: [1, 'y'], once: true });
S.tasks['c:o1'] = { firstDue: '2027-12-18' };
t = L.plan(S, T).find((x) => x.key === 'c:o1');
assert.deepStrictEqual([t.due, t.once, t.status], ['2027-12-18', true, 'later']); n++;
S.log.push({ date: '2026-12-19', tasks: ['c:o1'] });
assert.ok(!L.plan(S, T).some((x) => x.key === 'c:o1'), 'a one-off task leaves the plan once done'); n++;
const S2 = { profile: {}, items: [], cars: [{ id: 'c2', make: 'Honda', model: 'Accord', fuel: 'gas', miles: 40000, milesAt: T, perMonth: 1000 }], log: [], tasks: {}, custom: [{ id: 'm1', title: 'Next oil change', target: 'c2', every: [1, 'y'], once: true, atMiles: 45000 }] };
t = L.plan(S2, T).find((x) => x.key === 'c:m1');
assert.deepStrictEqual([t.dueMiles, t.milesLeft, t.why], [45000, 5000, 'miles']); assert.ok(t.due > '2027-05-01' && t.due < '2027-06-15'); n++;

// Backups carry every photo and document, and only real images or PDFs come back.
assert.deepStrictEqual(SC.fileIdsOf({ profile: { photo: 'p1' }, items: [{ photo: 'p2' }], log: [{ photo: 'p2' }], docs: [{ files: ['p3', 'p4'] }] }).sort(), ['p1', 'p2', 'p3', 'p4']); n++;
assert.deepStrictEqual(SC.dataUrlParts('data:application/pdf;base64,JVBERi0='), { mime: 'application/pdf', b64: 'JVBERi0=' });
assert.strictEqual(SC.dataUrlParts('data:text/html;base64,PHNjcmlwdD4='), null); assert.strictEqual(SC.dataUrlParts('javascript:alert(1)'), null); n++;

// The request: every page goes in, plus the owner's list.
const body = SC.scanBody([{ b64: 'AAA', mime: 'image/jpeg' }, { b64: 'BBB', mime: 'image/jpeg' }, { text: 'Invoice 12' }], { today: T, known: ['Water heater (Rheem)'] });
const parts = body.contents[0].parts;
assert.strictEqual(parts.length, 4); assert.ok(parts[2].text.includes('Invoice 12')); assert.ok(parts[3].text.includes('- Water heater (Rheem)')); assert.strictEqual(body.generationConfig.responseSchema.properties.kind.enum.length, 9); n++;
console.log('scan: ' + n + ' checks passed');
