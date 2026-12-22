/* Scan any document (v4): one Gemini read for receipts, invoices, service reports, warranties, manuals,
   inspection reports and car service invoices, then pure helpers that decide what the app does with it.
   scanBody: the request (one or more pages). toScan: the checked answer.
   matchTarget: which item or car the document is about. nextActions: what each piece of advice becomes.
   Everything here is pure and runs in node (tests/scan.test.js). */
(function (root) {
  const L = root.HCLib || (typeof require === 'function' ? require('./library.js') : null);
  const KINDS = { receipt: 'Receipt', invoice: 'Invoice', quote: 'Quote', service: 'Service report', warranty: 'Warranty', manual: 'Manual', inspection: 'Inspection report', car: 'Car service', other: 'Document' };
  const str = (v, n) => String(v == null ? '' : v).trim().replace(/\s+/g, ' ').slice(0, n || 120);
  const num = (v) => { const n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(/[$,~]/g, '')); return Number.isFinite(n) ? n : 0; };
  const money = (v) => { const n = num(v); return n > 0 && n < 1e7 ? Math.round(n * 100) / 100 : 0; };
  const okDay = (s) => { s = String(s || '').trim(); if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return ''; const [y, m, d] = s.split('-').map(Number); const x = new Date(y, m - 1, d); return x.getMonth() === m - 1 && x.getDate() === d ? s : ''; };
  const alnum = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const low = (s) => String(s || '').toLowerCase();
  const cats = () => Object.keys(L.CATS);
  function parseJson(j) {
    if (j && typeof j === 'object') return j;
    const s = String(j || '').replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '');
    try { return JSON.parse(s); } catch (e) { const a = s.indexOf('{'), b = s.lastIndexOf('}'); if (a < 0 || b <= a) return null; try { return JSON.parse(s.slice(a, b + 1)); } catch (x) { return null; } }
  }

  const SCHEMA = () => ({
    type: 'OBJECT',
    properties: {
      kind: { type: 'STRING', enum: Object.keys(KINDS), description: 'receipt = a purchase; invoice = a bill for work done; quote = an estimate, proposal or bid for work NOT done yet; service = a technician\'s visit report; car = any car service or repair paper' },
      title: { type: 'STRING', description: 'Short plain name, like "Furnace tune-up" or "New Samsung washer"' },
      summary: { type: 'STRING', description: 'One plain sentence on what the document says' },
      date: { type: 'STRING', description: 'Date of the purchase, visit or document, YYYY-MM-DD' },
      vendor: { type: 'OBJECT', properties: { name: { type: 'STRING' }, phone: { type: 'STRING' } } },
      total: { type: 'NUMBER' }, parts: { type: 'NUMBER' }, labor: { type: 'NUMBER' },
      odometer: { type: 'NUMBER', description: 'Car mileage printed on the document, else 0' },
      subject: {
        type: 'OBJECT', description: 'The one appliance, system or car the document is about',
        properties: {
          is_car: { type: 'BOOLEAN' }, known: { type: 'STRING', description: 'The exact name from the owner\'s list when it clearly matches, else empty' },
          category: { type: 'STRING', enum: cats() }, name: { type: 'STRING' }, brand: { type: 'STRING' }, model: { type: 'STRING' }, serial: { type: 'STRING' },
          car_make: { type: 'STRING' }, car_model: { type: 'STRING' }, car_year: { type: 'STRING' }, vin: { type: 'STRING' },
        },
      },
      work: { type: 'ARRAY', description: 'Each job done on this visit, short', items: { type: 'STRING' } },
      next: {
        type: 'ARRAY', description: 'Advice for what to do next, from the technician, the shop or the maker',
        items: {
          type: 'OBJECT', properties: {
            title: { type: 'STRING' }, repeat_months: { type: 'NUMBER', description: 'How often in months when it is routine, else 0' },
            repeat_miles: { type: 'NUMBER', description: 'How often in miles for car work, else 0' },
            due_date: { type: 'STRING', description: 'YYYY-MM-DD when a date is given' }, due_in_months: { type: 'NUMBER', description: 'When it says "in 6 months" or "next year"' },
            due_miles: { type: 'NUMBER', description: 'Odometer reading when it is due, like 45000' },
            repair: { type: 'BOOLEAN', description: 'true when something is broken or worn and needs fixing' }, urgent: { type: 'BOOLEAN', description: 'true for safety issues or active leaks' },
          }, required: ['title'],
        },
      },
      warranty: { type: 'OBJECT', properties: { purchase_date: { type: 'STRING' }, price: { type: 'NUMBER' }, months: { type: 'NUMBER', description: 'Length of the warranty in months' }, end_date: { type: 'STRING' }, covers: { type: 'STRING' } } },
      quote: { type: 'OBJECT', description: 'Quotes only', properties: { valid_until: { type: 'STRING', description: 'YYYY-MM-DD when the offer ends' }, valid_days: { type: 'NUMBER', description: 'When it says "good for 30 days"' }, excludes: { type: 'ARRAY', description: 'What it says is not included or costs extra', items: { type: 'STRING' } }, guarantee: { type: 'STRING', description: 'Warranty offered on the work, short' } } },
      profile: { type: 'OBJECT', description: 'Inspection reports only: facts about the house', properties: { built: { type: 'STRING' }, beds: { type: 'STRING' }, baths: { type: 'STRING' }, sqft: { type: 'STRING' }, roof: { type: 'STRING' } } },
      items: { type: 'ARRAY', description: 'Inspection reports only: each system or appliance named', items: { type: 'OBJECT', properties: { category: { type: 'STRING', enum: cats() }, name: { type: 'STRING' }, brand: { type: 'STRING' }, model: { type: 'STRING' }, installed: { type: 'STRING' }, location: { type: 'STRING' }, condition: { type: 'STRING' } }, required: ['category'] } },
      history: { type: 'ARRAY', description: 'Inspection reports only: past work with a date', items: { type: 'OBJECT', properties: { date: { type: 'STRING' }, title: { type: 'STRING' }, cost: { type: 'NUMBER' }, vendor: { type: 'STRING' }, phone: { type: 'STRING' }, category: { type: 'STRING', enum: cats() } }, required: ['date', 'title'] } },
      issues: { type: 'ARRAY', description: 'Inspection reports only: repairs still to do', items: { type: 'OBJECT', properties: { title: { type: 'STRING' }, priority: { type: 'STRING', enum: ['urgent', 'soon', 'later'] }, location: { type: 'STRING' }, notes: { type: 'STRING' } }, required: ['title'] } },
    },
    required: ['kind', 'title'],
  });
  function prompt(ctx) {
    const known = (ctx.known || []).slice(0, 60).map((k) => '- ' + k).join('\n');
    return ['You read home and car documents for a home maintenance app: receipts, invoices, technician reports, warranty cards, owner\'s manuals, home inspection reports and car service invoices. The pages may be several photos of one document.',
      'Today is ' + ctx.today + '.' + (ctx.zip ? ' The home is in ZIP ' + ctx.zip + '.' : ''),
      ctx.about ? 'The owner says this is about: ' + ctx.about + '.' : '',
      ctx.quote ? 'The owner says this is a quote for work that has not been done.' : '',
      known ? 'The owner\'s appliances, systems and cars:\n' + known : '',
      '- subject: the one item or car it is about. Copy brand, model, serial and VIN exactly as printed. Do not guess characters you cannot read.',
      '- work: what was done on this visit. total, parts and labor in US dollars.',
      '- An estimate, proposal or bid is a quote: put the jobs it covers in work, the full price in total, and fill quote. Nothing in it has been done yet.',
      '- next: every recommendation for later, like "replace the anode rod next year", "next oil change at 45,000 miles", "change the filter every 3 months". For a manual, list the maker\'s routine maintenance with how often.',
      '- warranty: from a receipt or warranty card, the purchase date, price and how long it is covered.',
      '- profile, items, history and issues are only for home inspection reports; leave them empty otherwise.',
      'Do not invent anything that is not in the document. Keep titles short and plain.'].filter(Boolean).join('\n');
  }
  // pages: [{b64, mime}] (photos as image/jpeg, PDFs as application/pdf) or [{text}] for pasted text
  function scanBody(pages, ctx) {
    const parts = pages.map((p) => p.text != null ? { text: 'The document text, between the lines of dashes:\n-----\n' + String(p.text).slice(0, 60000) + '\n-----' } : { inline_data: { mime_type: p.mime || 'image/jpeg', data: p.b64 } });
    parts.push({ text: prompt(ctx) });
    return { contents: [{ role: 'user', parts }], generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: SCHEMA() } };
  }

  function toScan(json, ctx) {
    const o = parseJson(json) || {}; const today = ctx.today; const cs = cats();
    const kind = Object.prototype.hasOwnProperty.call(KINDS, o.kind) ? o.kind : 'other';
    let date = okDay(o.date); if (date > today) date = '';
    const s = o.subject && typeof o.subject === 'object' ? o.subject : {};
    const subject = {
      isCar: s.is_car === true || s.is_car === 'true' || kind === 'car', known: str(s.known, 60), cat: cs.includes(s.category) ? s.category : 'other',
      name: str(s.name, 60), brand: str(s.brand, 40), model: str(s.model, 40), serial: str(s.serial, 40),
      make: str(s.car_make, 30), carModel: str(s.car_model, 30), year: /^(19|20)\d{2}$/.test(str(s.car_year, 4)) ? str(s.car_year, 4) : '', vin: alnum(s.vin).length === 17 ? alnum(s.vin) : '',
    };
    const v = o.vendor && typeof o.vendor === 'object' ? o.vendor : {};
    const base = date || today;
    const next = (Array.isArray(o.next) ? o.next : []).filter((x) => x && typeof x === 'object' && str(x.title)).slice(0, 10).map((x) => {
      const rm = Math.round(num(x.repeat_months)), rmi = Math.round(num(x.repeat_miles)), inm = Math.round(num(x.due_in_months)), dmi = Math.round(num(x.due_miles));
      let due = okDay(x.due_date); if (!due && inm > 0 && inm <= 240) due = L.addM(base, inm);
      if (due && due < base) due = '';
      return { title: str(x.title, 100), repeat: rm > 0 && rm <= 240 ? rm : 0, repeatMiles: rmi >= 500 && rmi <= 200000 ? rmi : 0, due, miles: dmi > 0 && dmi < 1e6 ? dmi : 0, repair: x.repair === true || x.repair === 'true', urgent: x.urgent === true || x.urgent === 'true' };
    });
    const w = o.warranty && typeof o.warranty === 'object' ? o.warranty : {};
    let bought = okDay(w.purchase_date); if (bought > today) bought = '';
    if (!bought && (kind === 'receipt' || kind === 'warranty') && date) bought = date;
    const months = Math.round(num(w.months));
    let end = okDay(w.end_date); if (!end && bought && months > 0 && months <= 600) end = L.addM(bought, months);
    const warranty = end || bought ? { bought, price: money(w.price), months: months > 0 ? months : 0, end, covers: str(w.covers, 120) } : null;
    const q = o.quote && typeof o.quote === 'object' ? o.quote : {}, qd = Math.round(num(q.valid_days));
    const quote = kind === 'quote' || o.quote ? { until: okDay(q.valid_until) || (kind === 'quote' && qd > 0 && qd <= 730 ? L.addD(base, qd) : ''), excludes: (Array.isArray(q.excludes) ? q.excludes : []).map((x) => str(x, 100)).filter(Boolean).slice(0, 8), guarantee: str(q.guarantee, 120) } : { until: '', excludes: [], guarantee: '' };
    let odo = Math.round(num(o.odometer)); if (!(odo > 0 && odo < 1e6)) odo = 0;
    return {
      kind, title: str(o.title, 80) || KINDS[kind], summary: str(o.summary, 300), date, vendor: { name: str(v.name, 60), phone: str(v.phone, 30).replace(/[^0-9+()\-. ]/g, '') },
      total: money(o.total), parts: money(o.parts), labor: money(o.labor), odometer: odo, subject,
      work: (Array.isArray(o.work) ? o.work : []).map((x) => str(x, 100)).filter(Boolean).slice(0, 12), next, warranty, quote,
    };
  }

  // Which item or car the document is about. items: active items; cars: all cars.
  // Returns {type, id, sure, options:[{type,id,score}], newItem} where type is house, item, car or new.
  function matchTarget(sc, items, cars, hint) {
    const s = sc.subject || {}; const out = [];
    const kn = low(s.known);
    (items || []).forEach((i) => {
      let p = 0;
      if (s.serial && i.serial && alnum(s.serial) === alnum(i.serial)) p += 100;
      if (s.model && i.model && alnum(s.model) === alnum(i.model)) p += 60;
      if (kn && low(i.name || (L.CATS[i.cat] || {}).name) === kn) p += 50;
      if (s.cat !== 'other' && i.cat === s.cat) p += 25;
      if (p >= 25 && s.brand && i.brand && low(s.brand) === low(i.brand)) p += 15;
      if (s.isCar) p -= 40;
      if (p > 0) out.push({ type: 'item', id: i.id, score: p });
    });
    (cars || []).forEach((c) => {
      let p = 0;
      if (s.vin && alnum(c.notes).includes(s.vin)) p += 100;
      if (kn && (low(c.name) === kn || low([c.make, c.model].filter(Boolean).join(' ')) === kn)) p += 50;
      if (s.make && c.make && low(s.make) === low(c.make)) p += 30;
      if (s.carModel && c.model && low(s.carModel).includes(low(c.model))) p += 25;
      if (s.year && c.year === s.year) p += 10;
      if (s.isCar || sc.odometer) p += 15;
      if (p > 15 || (p === 15 && cars.length === 1)) out.push({ type: 'car', id: c.id, score: p });
    });
    if (hint && hint.type !== 'house') { const h = out.find((x) => x.type === hint.type && x.id === hint.id); if (h) h.score += 80; else out.push({ type: hint.type, id: hint.id, score: 80 }); }
    out.sort((a, b) => b.score - a.score);
    const top = out[0], second = out[1];
    const canNew = !s.isCar && (s.cat !== 'other' || s.brand || s.name) && !(top && top.score >= 60);
    const newItem = canNew ? { cat: s.cat, name: s.name || (L.CATS[s.cat] || {}).name || 'New item', brand: s.brand, model: s.model, serial: s.serial } : null;
    if (!top || top.score < 20) {
      if (newItem && (sc.kind === 'receipt' || sc.kind === 'warranty' || sc.kind === 'manual')) return { type: 'new', id: '', sure: false, options: out, newItem };
      return { type: 'house', id: '', sure: !newItem && !out.length, options: out, newItem };
    }
    // Two of the same kind with nothing to tell them apart: pick one, but say it needs a look.
    const sure = top.score >= 60 || !second || second.score < top.score;
    return { type: top.type, id: top.id, sure, options: out, newItem };
  }

  // What each piece of advice becomes. ctx: {tasks: plan tasks for the target, guess(title) -> task keys, date, today, doneKeys}
  // act: fix (Fix list), every (change how often), move (set the next due), new (new routine task), once (one-off task).
  function nextActions(next, ctx) {
    const base = ctx.date || ctx.today;
    return (next || []).map((n) => {
      const key = n.repair ? '' : (ctx.guess(n.title) || [])[0] || '';
      const t = key && (ctx.tasks || []).find((x) => x.key === key);
      if (n.repair) {
        const soon = n.urgent || !n.due || L.days(base, n.due) <= 120;
        return { n, act: 'fix', priority: n.urgent ? 'urgent' : soon ? 'soon' : 'later', on: true };
      }
      if (n.repeat || n.repeatMiles) {
        const every = n.repeat ? (n.repeat % 12 === 0 ? [n.repeat / 12, 'y'] : [n.repeat, 'mo']) : null;
        if (t) {
          const same = (!every || (L.stepDue('2026-01-01', every) === L.stepDue('2026-01-01', t.every))) && (!n.repeatMiles || n.repeatMiles === t.mi);
          return { n, act: 'every', key, every, mi: n.repeatMiles, on: !same, same };
        }
        return { n, act: 'new', every: every || [1, 'y'], mi: n.repeatMiles, firstDue: n.due || L.stepDue(base, every || [1, 'y']), on: true };
      }
      if (!n.due && !n.miles) return { n, act: 'fix', priority: 'later', on: true };
      if (t) {
        // Already covered when the plan, after this visit, lands within two weeks of the advice anyway.
        const done = (ctx.doneKeys || []).includes(key);
        const planned = done && t.every ? L.stepDue(base, t.every) : t.due;
        const close = n.due && planned && Math.abs(L.days(planned, n.due)) <= 14 && !n.miles;
        return { n, act: 'move', key, due: n.due, miles: n.miles, on: !close, same: close };
      }
      return { n, act: 'once', due: n.due, miles: n.miles, on: true };
    });
  }

  // Quotes for one repair, cheapest first. lowest: the cheapest that has not expired, when there is something to compare.
  function rankQuotes(quotes, today) {
    const r = (quotes || []).map((q) => ({ q, expired: !!q.until && q.until < today })).sort((a, b) => (a.q.total || 1e12) - (b.q.total || 1e12));
    const priced = r.filter((x) => x.q.total > 0 && !x.expired);
    r.forEach((x) => { x.lowest = priced.length > 1 && x === priced[0] && priced[1].q.total > priced[0].q.total; x.more = priced.length > 1 && priced.includes(x) ? x.q.total - priced[0].q.total : 0; });
    return r;
  }

  // A backup file that carries photos and documents: {id: data URL}. Pure parts for node tests.
  const fileIdsOf = (S) => {
    const ids = new Set();
    if (S.profile && S.profile.photo) ids.add(S.profile.photo);
    (S.items || []).forEach((i) => i.photo && ids.add(i.photo));
    (S.log || []).forEach((l) => l.photo && ids.add(l.photo));
    (S.docs || []).forEach((d) => (d.files || []).forEach((f) => ids.add(f)));
    return [...ids].filter(Boolean);
  };
  function dataUrlParts(u) {
    const m = /^data:([a-z0-9.+\/-]+)?(;base64)?,(.*)$/i.exec(String(u || '')); if (!m || !m[2]) return null;
    const mime = m[1] || 'application/octet-stream';
    if (!/^(image\/(jpeg|png|webp|heic|heif|gif)|application\/pdf)$/i.test(mime)) return null;
    return { mime, b64: m[3] };
  }

  const api = { KINDS, SCHEMA, scanBody, toScan, matchTarget, nextActions, rankQuotes, fileIdsOf, dataUrlParts, parseJson };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HCScan = api;
})(typeof self !== 'undefined' ? self : this);
