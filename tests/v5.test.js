// Run with: node tests/v5.test.js
const assert = require('assert');
const L = require('../library.js'), I = require('../ics.js'), A = require('../ai.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const base = (since) => ({ profile: { zip: '08817', since }, items: [{ id: 'f', cat: 'furnace' }], cars: [], log: [], tasks: {}, custom: [] });
const get = (S, d, k) => L.plan(S, d).find((t) => t.key === k);
// A missed season stays due until it is done.
let S = base('2026-12-15');
ok(get(S, '2026-12-15', 'gutters').due === '2026-12-15' && get(S, '2026-12-15', 'gutters').status === 'soon', 'last season\'s task is due now, not weeks overdue');
ok(get(S, '2027-02-20', 'gutters').status === 'overdue' && get(S, '2027-02-20', 'gutters').due === '2026-12-15', 'and it does not slide away');
ok(get(S, '2027-12-01', 'service:f').status === 'overdue', 'a missed furnace tune-up is overdue');
ok(get(S, '2026-12-20', 'service:f').ask === true, 'seasonal tasks with no history are asked about');
S.tasks['service:f'] = { lastDone: '2025-12-20' };
ok(get(S, '2026-12-20', 'service:f').status === 'overdue' && !get(S, '2026-12-20', 'service:f').ask, 'done a year ago: this fall\'s is overdue');
S.tasks['service:f'] = { asked: true };
ok(!get(S, '2026-12-20', 'service:f').ask, 'asked only once');
ok(L.stillInSeason(get(S, '2026-12-22', 'service:f'), '2026-12-22') && !L.stillInSeason(get(S, '2026-12-22', 'lawn-seed'), '2026-12-22'), 'late but useful, versus wait for next year');
// Skip once.
const g = get(S, '2027-02-20', 'gutters'); S.tasks.gutters = { skipTo: L.skipDate(g, '2027-02-20'), skipAt: '2027-02-20' };
ok(get(S, '2027-02-20', 'gutters').due === '2027-04-15', 'skip goes to the next season');
ok(get(S, '2027-05-20', 'gutters').status === 'overdue', 'a skip is for one round only');
S.log.push({ date: '2027-04-20', tasks: ['gutters'] });
ok(get(S, '2027-05-20', 'gutters').due === '2027-11-30', 'done after the skip wins');
// Calendar.
S = base('2026-12-15'); S.log = [{ date: '2026-08-01', tasks: ['filter:f'] }];
const feed = (o) => I.feed(Object.assign({ tasks: L.plan(S, '2026-12-22'), appts: [], today: '2026-12-22', remindAt: '08:00', digestDay: 0, digestAt: '18:00' }, o)).replace(/\r\n /g, '');
const f = feed();
ok((f.match(/UID:digest-/g) || []).length === 8 && f.includes('UID:digest-20270214@'), 'eight weekly summaries');
ok((f.match(/UID:late-/g) || []).length === 4 && /SUMMARY:\d+ House Care jobs are still overdue/.test(f) && f.split('UID:late-1@')[1].split('END:VEVENT')[0].includes('Change the furnace filter'), 'overdue rings again weekly');
const last = f.split('UID:digest-20270214@')[1].split('END:VEVENT')[0];
ok(/Overdue \(\d+\)/.test(last) && last.includes('Clean gutters'), 'a later summary lists what would be late by then');
ok(!feed({ nudge: false }).includes('UID:late-'), 'the one-off export has no repeats');
// Gemini.
ok(A.looksLikeKey('AQ.Ab8RN6Kexamplekeyexamplekeyexamplekey') && !A.looksLikeKey('hello'), 'new keys accepted');
const ctx = { today: '2026-12-22', zip: '08817', title: 'x', kind: 'task' };
ok(A.guideBody(ctx).tools && !A.guideBody(ctx, true).tools && !/Search the web/.test(JSON.stringify(A.guideBody(ctx, true))), 'plain guide has no lookup');
ok(A.fromMaps({ groundingChunks: [{ maps: { uri: 'https://maps.google.com/x' } }] }) && !A.fromMaps({}), 'Maps answers are recognised');
(async () => {
  const fail = (status, message) => async () => ({ ok: false, status, json: async () => ({ error: { message } }) });
  const run = (fn) => A.askGrounded({}, 'k', null, fn).then(() => null, (e) => e);
  ok(A.lookupOnly(await run(fail(429, 'quota'))), 'no quota for lookups: fall back');
  ok(!A.lookupOnly(await run(fail(400, 'API key not valid'))), 'a bad key is reported');
  ok(!A.lookupOnly(await run(async () => { throw new Error('Failed to fetch'); })), 'offline is reported');
  console.log('v5: ' + n + ' checks passed');
})();
