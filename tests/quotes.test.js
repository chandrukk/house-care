// Run with: node tests/quotes.test.js
const assert = require('assert');
const C = require('../scan.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const T = '2026-12-22';
const s = C.toScan({ kind: 'quote', title: 'Replace water heater', date: '2026-12-10', vendor: { name: 'Joe Plumbing' }, total: 1850, work: ['New 50 gal tank'], quote: { valid_days: 30, excludes: ['Permit', ''], guarantee: '1 year labor' } }, { today: T });
ok(s.kind === 'quote' && s.total === 1850, 'read as a quote');
ok(s.quote.until === '2027-01-09', 'good for 30 days from the quote date');
ok(s.quote.excludes.length === 1 && s.quote.guarantee === '1 year labor');
ok(C.toScan({ kind: 'quote', title: 'x', quote: { valid_until: '2027-02-01', valid_days: 5 } }, { today: T }).quote.until === '2027-02-01', 'a printed date wins');
ok(C.toScan({ kind: 'invoice', title: 'x' }, { today: T }).quote.excludes.length === 0, 'other documents are fine without one');
const r = C.rankQuotes([{ id: 'a', total: 900 }, { id: 'b', total: 700, until: '2026-12-01' }, { id: 'c', total: 800 }, { id: 'd', total: 0 }], T);
ok(r.map((x) => x.q.id).join('') === 'bcad', 'cheapest first, no price last');
ok(r[0].expired && !r[0].lowest && r[1].lowest && r[2].more === 100, 'an expired quote is not the lowest');
ok(!C.rankQuotes([{ total: 5 }], T)[0].lowest && !C.rankQuotes([{ total: 5 }, { total: 5 }], T).some((x) => x.lowest), 'no winner without a difference');
const body = JSON.stringify(C.scanBody([{ b64: 'x' }], { today: T, quote: true }));
ok(body.includes('quote for work that has not been done') && body.includes('valid_until'));
console.log('quotes: ' + n + ' checks passed');
