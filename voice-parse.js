/* Reads what the owner says or types, like "pest guy came today, 120 dollars" or "kitchen faucet is leaking",
   and turns it into a draft: a log entry, a repair for the Fix list, or an appointment. Nothing leaves the phone.
   parse(text, ctx) -> {kind:'log'|'fix'|'appt', date, time, cost, miles, title, vendorId, trade, targetType, targetId, priority}
   ctx: {today:'YYYY-MM-DD', vendors:[{id,name,trade}], items:[{id,name,cat}], cars:[{id,name,make,model}]} */
(function (root) {
  const pad2 = (n) => String(n).padStart(2, '0');
  const ymd = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  const pd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addD = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ymd(d); };
  const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  const WD = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100 };

  // Trades, the words people use for them, and the item kinds they work on.
  const TRADES = [
    ['pest', /\b(pest|exterminator|bug|termite|ants?|mice|mouse|rodent)s?\b/],
    ['plumber', /\b(plumb(er|ing)|pipe|drain|clog|toilet|faucet|sewer)\b/],
    ['hvac', /\b(hvac|furnace|boiler|heat(ing)? guy|a\/?c guy|ac guy|air condition(ing|er)|heat pump)\b/],
    ['lawn', /\b(lawn|garden(er|ing)?|landscap(er|ing)|mow(ing|ed|er)?|yard)\b/],
    ['electrician', /\b(electric(ian|al)|wiring|outlet|breaker)\b/],
    ['movers', /\b(mov(er|ers|ing) (guy|company|crew)|movers)\b/],
    ['roofer', /\b(roof(er|ing)?|gutter guy)\b/],
    ['gutters', /\bgutters?\b/],
    ['cleaner', /\b(cleaner|cleaning lady|maid|house ?keeper)\b/],
    ['appliance', /\b(appliance repair|repair ?man)\b/],
    ['handyman', /\bhandy ?man\b/],
    ['tree', /\b(tree (guy|service)|arborist)\b/],
    ['chimney', /\bchimney\b/],
    ['car', /\b(mechanic|dealer(ship)?|service center|jiffy|tire shop|oil change)\b/],
  ];
  const ITEMW = { furnace: /furnace/, boiler: /boiler/, heatpump: /heat pump/, ac: /\b(a\/?c|air condition)/, minisplit: /mini ?split/, waterheater: /water heater|hot water/, tankless: /tankless/, sump: /sump/, softener: /softener/, washer: /\bwasher\b|washing machine/, dryer: /\bdryer\b/, fridge: /fridge|refrigerator/, dishwasher: /dishwasher/, range: /\b(stove|range|oven)\b/, hood: /\bhood\b|microwave/, disposal: /disposal/, garagedoor: /garage door/, generator: /generator/ };

  function num(s) {
    s = String(s).toLowerCase().replace(/,/g, '');
    if (/^\d+(\.\d+)?$/.test(s)) return +s;
    let tot = 0, cur = 0;
    s.split(/[\s-]+/).forEach((w) => { if (w === 'and') return; const n = NUMW[w]; if (n == null) return; if (n === 100) cur = (cur || 1) * 100; else cur += n; });
    tot += cur; return tot || NaN;
  }

  function findDate(t, today) {
    let m;
    if (/\bday before yesterday\b/.test(t)) return { date: addD(today, -2), past: true };
    if (/\byesterday\b/.test(t)) return { date: addD(today, -1), past: true };
    if (/\btomorrow\b/.test(t)) return { date: addD(today, 1), future: true };
    if (/\b(today|this morning|this afternoon|tonight|just now)\b/.test(t)) return { date: today };
    if (/\blast week\b/.test(t)) return { date: addD(today, -7), past: true };
    if (/\bnext week\b/.test(t)) return { date: addD(today, 7), future: true };
    if (/\blast month\b/.test(t)) { const d = pd(today); d.setMonth(d.getMonth() - 1); return { date: ymd(d), past: true }; }
    { const o = t.match(/\b(?:on )?the (\d{1,2})(?:st|nd|rd|th)\b/); if (o && +o[1] >= 1 && +o[1] <= 31) { const d = today.slice(0, 8) + pad2(+o[1]); return { date: d, dayOnly: true }; } }
    if ((m = t.match(/\b(\d+|a|one|two|three|four|five|six)\s+(day|week|month)s?\s+ago\b/))) {
      const n = m[1] === 'a' ? 1 : num(m[1]); const k = m[2];
      if (k === 'day') return { date: addD(today, -n), past: true };
      if (k === 'week') return { date: addD(today, -7 * n), past: true };
      const d = pd(today); d.setMonth(d.getMonth() - n); return { date: ymd(d), past: true };
    }
    if ((m = t.match(/\b(last|next|this|on)?\s*(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/))) {
      const want = WD.indexOf(m[2]), now = pd(today).getDay();
      if (m[1] === 'last') { let back = (now - want + 7) % 7 || 7; return { date: addD(today, -back), past: true }; }
      let fwd = (want - now + 7) % 7; if (m[1] === 'next' && fwd === 0) fwd = 7;
      return { date: addD(today, fwd), future: fwd > 0, wd: true };
    }
    const mre = new RegExp('\\b(' + MONTHS.map((x) => x.slice(0, 3)).join('|') + ')[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b');
    if ((m = t.match(mre))) {
      const mo = MONTHS.findIndex((x) => x.startsWith(m[1])); const y0 = +today.slice(0, 4);
      let y = m[3] ? +m[3] : y0; let d = y + '-' + pad2(mo + 1) + '-' + pad2(+m[2]);
      return { date: d, explicitMonth: true, noYear: !m[3] };
    }
    if ((m = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))) {
      let y = m[3] ? +m[3] : +today.slice(0, 4); if (y < 100) y += 2000;
      return { date: y + '-' + pad2(+m[1]) + '-' + pad2(+m[2]), explicitMonth: true, noYear: !m[3] };
    }
    return null;
  }

  function findTime(t) {
    const m = t.match(/\b(?:at|around|by)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.|in the morning|in the afternoon|in the evening)?\b/);
    if (!m) { const n = t.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)\b/); if (!n) return ''; return to24(+n[1], +(n[2] || 0), n[3]); }
    return to24(+m[1], +(m[2] || 0), m[3]);
  }
  function to24(h, mi, ap) {
    if (h > 23 || mi > 59) return '';
    ap = String(ap || '');
    if (/p|afternoon|evening/.test(ap) && h < 12) h += 12; else if (/a\.?m|morning/.test(ap) && h === 12) h = 0;
    else if (!ap && h >= 1 && h <= 6) h += 12; // "at 3" means 3pm for a home visit
    return pad2(h) + ':' + pad2(mi);
  }

  function findCost(t) {
    let m = t.match(/\$\s?(\d[\d,]*(?:\.\d{1,2})?)/);
    if (m) return num(m[1]);
    m = t.match(/\b(\d[\d,]*(?:\.\d{1,2})?)\s*(dollars|bucks|usd)\b/);
    if (m) return num(m[1]);
    m = t.match(/\b((?:(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|and|a)[\s-]*)+)\s*(dollars|bucks)\b/);
    if (m) { const n = num(m[1].replace(/\ba\b/, 'one')); if (n) return n; }
    m = t.match(/\b(?:paid|cost|charged|for|was)\s+(\d[\d,]*(?:\.\d{1,2})?)\b(?!\s*(miles|mi|k\b|am|pm|:))/);
    if (m) return num(m[1]);
    return 0;
  }
  function findMiles(t) {
    let m = t.match(/\b(\d[\d,]*)\s*(miles|mi)\b/); if (m) return num(m[1]);
    m = t.match(/\b(\d{1,3})\s*k\s*(miles)?\b/); if (m) return +m[1] * 1000;
    return 0;
  }

  const lc = (s) => String(s || '').toLowerCase();
  function parse(text, ctx) {
    const raw = String(text || '').trim(); const t = ' ' + lc(raw).replace(/[“”]/g, '"') + ' ';
    const today = ctx.today; const out = { kind: 'log', date: today, time: '', cost: 0, miles: 0, title: '', vendorId: '', trade: '', targetType: 'house', targetId: '', priority: 'normal', text: raw };
    const dt = findDate(t, today);
    out.time = findTime(t);
    // What kind of note is it?
    const fixW = /\b(leak(s|ing|y)?|broke(n)?|not working|doesn'?t work|stopped working|won'?t (start|turn|drain|heat|cool|close|open|flush|spin|dry)|(not|isn'?t|is not|aren'?t|stopped) (draining|working|cooling|heating|starting|closing|opening|flushing|spinning|drying|turning on)|broke down|out of order|clogged|crack(ed)?|drip(ping|s)?|needs? (fixing|repair)|fix the|repair the|noisy|making (a )?noise|smells?|no (heat|hot water|power|water)|flood(ed|ing)?)\b/;
    const apptW = /\b(coming|will come|scheduled|schedule|appointment|booked|is due to come|visit on|to come)\b/;
    const doneW = /\b(came|come by|was here|did|done|finished|replaced|changed|cleaned|serviced|paid|installed|fixed|repaired|flushed|rotated|tested|mowed)\b/;
    if (apptW.test(t) && !(/\bcame\b/.test(t))) out.kind = 'appt';
    else if (fixW.test(t) && !doneW.test(t)) out.kind = 'fix';
    else out.kind = 'log';
    if (dt) out.date = dt.date;
    if (out.kind === 'appt' && dt && dt.date < today && dt.wd) out.date = addD(dt.date, 7);
    if (out.kind === 'appt' && !dt) out.date = '';
    // A month and day said without a year: logs are in the past, appointments are ahead.
    if (dt && dt.dayOnly) {
      const mv = (n) => { const d = pd(out.date.slice(0, 8) + '01'); d.setMonth(d.getMonth() + n); return ymd(d).slice(0, 8) + out.date.slice(8); };
      if (out.kind === 'log' && out.date > today) out.date = mv(-1);
      if (out.kind === 'appt' && out.date < today) out.date = mv(1);
    }
    if (dt && dt.noYear) {
      if (out.kind === 'log' && out.date > today) out.date = (+out.date.slice(0, 4) - 1) + out.date.slice(4);
      if (out.kind === 'appt' && out.date < today) out.date = (+out.date.slice(0, 4) + 1) + out.date.slice(4);
    }
    out.cost = findCost(t);
    out.miles = findMiles(t);
    if (/\b(urgent|emergency|asap|right away|flood(ing)?|no heat|gas smell|smell gas)\b/.test(t)) out.priority = 'urgent';
    // Who: a saved vendor by name, else by trade.
    const vs = ctx.vendors || [];
    const byName = vs.find((v) => v.name && lc(v.name).split(/\s+/).filter((w) => w.length > 2 && !/^(the|and|inc|llc|co)$/.test(w)).some((w) => new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(t)));
    for (const [k, re] of TRADES) { if (re.test(t)) { out.trade = k; break; } }
    const v = byName || (out.trade ? vs.find((x) => x.trade === out.trade) : null);
    if (v) { out.vendorId = v.id; if (!out.trade) out.trade = v.trade || ''; }
    // What: a car, then an item, else the house.
    const car = (ctx.cars || []).find((c) => [c.name, c.make, c.model].filter(Boolean).some((w) => lc(w).length > 1 && t.includes(' ' + lc(w)) ));
    if (car || (out.trade === 'car' && (ctx.cars || []).length === 1)) { const c = car || ctx.cars[0]; out.targetType = 'car'; out.targetId = c.id; }
    else {
      const items = ctx.items || [];
      let it = items.find((i) => i.name && i.name.length > 2 && t.includes(lc(i.name)));
      if (!it) { const kind = Object.keys(ITEMW).find((k) => ITEMW[k].test(t)); if (kind) it = items.find((i) => i.cat === kind); }
      if (it) { out.targetType = 'item'; out.targetId = it.id; }
    }
    out.title = titleFrom(raw, out);
    return out;
  }

  // A short title: the sentence without dates, money and filler.
  function titleFrom(raw, o) {
    let s = ' ' + raw + ' ';
    s = s.replace(/\$\s?\d[\d,]*(\.\d+)?/g, ' ').replace(/\b\d[\d,]*(\.\d+)?\s*(dollars|bucks|usd)\b/gi, ' ')
      .replace(/\b(and )?(i )?(paid|it cost|cost|charged|was)\b\s*(\$?\s?\d[\d,]*(\.\d+)?)?\s*(for\b)?/gi, ' ')
      .replace(/\b(today|yesterday|tomorrow|this (morning|afternoon)|tonight|just now|day before yesterday|(last|next) (week|month))\b/gi, ' ').replace(/\b(on )?the \d{1,2}(st|nd|rd|th)\b/gi, ' ')
      .replace(/\b((?:(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|and|a)[\s-]*)+)(dollars|bucks)\b/gi, ' ')
      .replace(/\b(on\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(st|nd|rd|th)?(,?\s+\d{4})?\b/gi, ' ').replace(/\b(on\s+)?\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g, ' ')
      .replace(/\b(at\s+)?\d[\d,]*\s*(miles|mi)\b/gi, ' ').replace(/\b(at\s+)?\d{1,3}\s*k\s*miles\b/gi, ' ')
      .replace(/\b((last|next|this|on)\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/gi, ' ')
      .replace(/\b(\d+|a|one|two|three)\s+(day|week|month)s?\s+ago\b/gi, ' ')
      .replace(/\b(at|around)\s+\d{1,2}(:\d{2})?\s*(am|pm)?(?![\d,])/gi, ' ')
      .replace(/\s{2,}/g, ' ').replace(/^[\s,.-]+|[\s,.-]+$/g, '').replace(/\s+(for|and|on|at|,)$/i, '');
    if (!s) s = o.kind === 'fix' ? 'Repair' : o.kind === 'appt' ? 'Appointment' : 'Maintenance';
    s = s.charAt(0).toUpperCase() + s.slice(1);
    return s.length > 80 ? s.slice(0, 77) + '...' : s;
  }

  const api = { parse, findDate, findCost, findMiles, findTime, TRADES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HCVoice = api;
})(typeof self !== 'undefined' ? self : this);
