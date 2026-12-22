/* Weekend list (v6): "I have an hour" becomes the few jobs that matter most, grouped by place, with one shopping list.
   Jobs for a pro are grouped into one visit per trade.
   Pure code: it runs in node for tests (tests/weekend.test.js). */
(function (root) {
  const TIMES = [[30, '30 minutes'], [60, '1 hour'], [120, '2 hours'], [240, 'Half a day']];
  const GUESS = 20; // minutes for a task that has no time of its own
  const minutes = (t) => (+t.min > 0 ? +t.min : GUESS);
  const canDIY = (t) => /diy/i.test(t.who || '');
  const canPro = (t) => !/^\s*(diy|online)\s*$/i.test(t.who || '');

  // What to buy, by task template. Size or part number comes from the task's note or the item.
  const BUY = {
    'filter:furnace': 'Furnace filter', 'filter:ac': 'AC filter', 'filter:heatpump': 'Heat pump filter', 'filter:fridge': 'Refrigerator water filter',
    'cartridge:waterfilter': 'Water filter cartridges', 'pad:humidifier': 'Humidifier pad', 'salt:softener': 'Water softener salt', 'hose-new:washer': 'Braided steel washer hoses',
    'clean:washer': 'Washer cleaner tablets', 'lube:garagedoor': 'Garage door lubricant', 'descale:tankless': 'Descaling solution or white vinegar',
    'alarm-batt': 'Batteries for the smoke and CO alarms', 'alarm-replace': 'Smoke and CO alarms', radon: 'Radon test kit', kit: 'Emergency kit refills: water, batteries, first aid',
    aerators: 'White vinegar', 'caulk-bath': 'Bathroom caulk', exterior: 'Exterior caulk', weatherstrip: 'Weatherstripping', snow: 'Ice melt', 'deck-seal': 'Deck cleaner and sealer',
    'cabin:car': 'Cabin air filter', 'air:car': 'Engine air filter', 'wipers:car': 'Wiper blades and winter washer fluid',
  };
  function buyFor(t, S) {
    if (t.custom) return null;
    const it = t.target === 'item' ? (S.items || []).find((i) => i.id === t.targetId) : null;
    const car = t.target === 'car' ? (S.cars || []).find((c) => c.id === t.targetId) : null;
    const what = BUY[t.tpl + (it ? ':' + it.cat : car ? ':car' : '')]; if (!what) return null;
    // A size is only useful for a part that comes in sizes.
    const size = ((it && it.notes) || '').match(/\b\d{1,2}(?:\.\d+)?\s*x\s*\d{1,2}(?:\.\d+)?\s*x\s*\d(?:\.\d+)?\b/i);
    const spec = [t.note, !t.note && size && /filter$/i.test(what) && it.cat !== 'fridge' ? size[0] : ''].filter(Boolean)[0]
      || (it && it.cat === 'fridge' ? [it.brand, it.model].filter(Boolean).join(' ') : '') || (car ? [car.year, car.make, car.model].filter(Boolean).join(' ') : '');
    return { what, spec, key: t.key };
  }

  function placeOf(t, S) {
    if (t.target === 'car') return 'Cars';
    if (/^(Outside|Yard)$/.test(t.area)) return 'Outside';
    const it = t.target === 'item' ? (S.items || []).find((i) => i.id === t.targetId) : null;
    if (it && it.location) return it.location.charAt(0).toUpperCase() + it.location.slice(1);
    if (it && it.cat === 'ac' && t.tpl === 'clear') return 'Outside';
    if (it && ['washer', 'dryer'].includes(it.cat)) return 'Laundry';
    if (it && ['fridge', 'dishwasher', 'range', 'hood', 'disposal'].includes(it.cat)) return 'Kitchen';
    if (it && ['furnace', 'boiler', 'waterheater', 'tankless', 'sump', 'softener', 'waterfilter', 'humidifier', 'dehumidifier'].includes(it.cat)) return 'Utility area';
    return 'Around the house';
  }

  // Higher = matters more. Safety and water damage come first among equally late tasks.
  function weight(t) {
    let w = t.status === 'overdue' ? 100 + Math.min(60, -t.daysLeft / 3) : t.status === 'soon' ? 70 - t.daysLeft : t.status === 'new' ? 45 : 0;
    if (t.area === 'Safety' || t.tpl === 'vent') w += 40;
    if (['sump', 'spigot-off', 'hoses', 'test', 'gutters', 'basement'].includes(t.tpl)) w += 25;
    return w;
  }
  // Worth per minute, softened, so one long job does not push out the quick safety checks.
  const score = (t) => weight(t) / Math.sqrt(minutes(t));
  const due = (t) => t.status === 'overdue' || t.status === 'soon' || t.status === 'new';

  // plan: the task list from HCLib.plan. o: {mins, skip:[keys], keep:[keys already ticked], tradeOf(task) -> trade}
  function weekend(plan, S, o) {
    const skip = new Set(o.skip || []);
    const keep = new Set(o.keep || []);
    const open = plan.filter(due);
    const mine = open.filter((t) => canDIY(t) && !skip.has(t.key)).sort((a, b) => keep.has(b.key) - keep.has(a.key) || score(b) - score(a) || minutes(a) - minutes(b) || (a.key < b.key ? -1 : 1));
    let left = o.mins; const jobs = [], rest = [];
    mine.forEach((t) => { const m = minutes(t); if (m <= left || keep.has(t.key)) { jobs.push(t); left -= m; } else rest.push(t); });
    const places = {};
    jobs.forEach((t) => { const p = placeOf(t, S); (places[p] = places[p] || []).push(t); });
    const buy = {};
    jobs.map((t) => buyFor(t, S)).filter(Boolean).forEach((b) => { const k = b.what + '|' + b.spec; if (buy[k]) buy[k].n++; else buy[k] = { what: b.what, spec: b.spec, n: 1 }; });
    const picked = new Set(jobs.map((t) => t.key)), trades = {};
    // A vendor's own regular visit is already arranged, so it is not listed as something to book.
    const regular = new Set((S.custom || []).filter((c) => c.vendorId).map((c) => 'c:' + c.id));
    // Never-logged jobs wait for a history answer before anyone is booked for them.
    open.filter((t) => t.status !== 'new' && canPro(t) && !picked.has(t.key) && !skip.has(t.key) && !regular.has(t.key) && (!canDIY(t) || minutes(t) > o.mins)).forEach((t) => { const k = o.tradeOf(t); (trades[k] = trades[k] || []).push(t); });
    return { jobs, minutes: jobs.reduce((a, t) => a + minutes(t), 0), places: Object.entries(places), buy: Object.values(buy), pros: Object.entries(trades).sort((a, b) => b[1].length - a[1].length),
      big: rest.filter((t) => t.status !== 'new' && minutes(t) <= o.mins && minutes(t) > o.mins / 2), tooLong: rest.filter((t) => minutes(t) > o.mins && !canPro(t)) };
  }
  const timeTxt = (m) => (m < 60 ? m + ' min' : (Math.round(m / 6) / 10) + ' hr');
  function asText(w) {
    const l = ['House Care: jobs for about ' + timeTxt(w.minutes)];
    w.places.forEach(([p, ts]) => { l.push('', p + ':'); ts.forEach((t) => l.push('- ' + t.title + (t.target === 'car' ? ' (' + t.targetName + ')' : '') + ', ' + timeTxt(minutes(t)))); });
    if (w.buy.length) { l.push('', 'To buy:'); w.buy.forEach((b) => l.push('- ' + (b.n > 1 ? b.n + ' x ' : '') + b.what + (b.spec ? ' (' + b.spec + ')' : ''))); }
    return l.join('\n');
  }

  const api = { TIMES, BUY, minutes, weekend, placeOf, buyFor, timeTxt, asText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HCWeekend = api;
})(typeof self !== 'undefined' ? self : this);
