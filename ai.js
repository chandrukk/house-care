/* Gemini reading for House Care, with the owner's own API key.
   label: a photo of an appliance's rating plate -> item fields.
   doc: a home inspection report, receipt or invoice (PDF, photo or pasted text) -> items, past work and repairs to review.
   suggest: tasks for an item the library does not know.
   The request builders and the answer checkers are pure and run in node (tests/ai.test.js). */
(function (root) {
  const MODELS = ['gemini-flash-latest', 'gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'];
  const MODEL_KEY = 'housecare-gemini-model';
  const pad2 = (n) => String(n).padStart(2, '0');
  const okDate = (s) => { s = String(s || '').trim(); if (/^\d{4}$/.test(s)) return s; if (/^\d{4}-\d{2}$/.test(s)) return s; if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return ''; const [y, m, d] = s.split('-').map(Number); const x = new Date(y, m - 1, d); return x.getMonth() === m - 1 && x.getDate() === d ? s : ''; };
  const str = (v, n) => String(v == null ? '' : v).trim().replace(/\s+/g, ' ').slice(0, n || 120);
  const money = (v) => { const n = typeof v === 'number' ? v : parseFloat(String(v || '').replace(/[$,]/g, '')); return Number.isFinite(n) && n > 0 && n < 1e7 ? Math.round(n * 100) / 100 : 0; };

  function cats() { return root.HCLib ? Object.keys(root.HCLib.CATS) : (typeof require === 'function' ? Object.keys(require('./library.js').CATS) : ['other']); }

  const LABEL_SCHEMA = () => ({
    type: 'OBJECT',
    properties: {
      category: { type: 'STRING', enum: cats() },
      name: { type: 'STRING', description: 'Short everyday name, like "Basement furnace" or "Kitchen fridge"' },
      brand: { type: 'STRING' }, model: { type: 'STRING' }, serial: { type: 'STRING' },
      made: { type: 'STRING', description: 'Manufacture date as YYYY-MM or YYYY when printed or decodable from the serial, else empty' },
      fuel: { type: 'STRING', description: 'gas, electric, oil, propane or empty' },
      size: { type: 'STRING', description: 'Capacity like "50 gal", "80,000 BTU", "3 ton", else empty' },
      notes: { type: 'STRING', description: 'Anything useful, like a filter size, in a few words' },
    },
    required: ['category'],
  });
  function labelPrompt(ctx) {
    return ['You read photos of the rating plate or label on home appliances and systems for a home maintenance app.',
      ctx && ctx.hint ? 'The owner says this is: "' + ctx.hint + '".' : '',
      'Read the brand, model number and serial number exactly as printed. Do not guess characters you cannot see.',
      'Many makers hide the manufacture month and year in the serial number. Decode it when you know the maker\'s pattern, else leave made empty.',
      'Pick the category that fits best. Use "other" if none fits.'].filter(Boolean).join('\n');
  }
  function labelBody(b64, mime, ctx) {
    return { contents: [{ role: 'user', parts: [{ inline_data: { mime_type: mime || 'image/jpeg', data: b64 } }, { text: labelPrompt(ctx) }] }], generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: LABEL_SCHEMA() } };
  }
  function toLabel(json) {
    const o = parseJson(json) || {}; const cs = cats();
    return { cat: cs.includes(o.category) ? o.category : 'other', name: str(o.name, 60), brand: str(o.brand, 40), model: str(o.model, 40), serial: str(o.serial, 40), installed: okDate(o.made), fuel: str(o.fuel, 20), size: str(o.size, 30), notes: str(o.notes, 200) };
  }

  const DOC_SCHEMA = () => ({
    type: 'OBJECT',
    properties: {
      kind: { type: 'STRING', enum: ['inspection', 'receipt', 'other'] },
      profile: {
        type: 'OBJECT', properties: {
          built: { type: 'STRING', description: 'Year built' }, beds: { type: 'STRING' }, baths: { type: 'STRING' }, sqft: { type: 'STRING' },
          heat: { type: 'STRING', enum: ['furnace', 'boiler', 'heatpump', 'electric', 'none'] }, fuel: { type: 'STRING', enum: ['gas', 'oil', 'propane', 'electric'] },
          cool: { type: 'STRING', enum: ['central', 'heatpump', 'minisplit', 'window', 'none'] },
          roof: { type: 'STRING', description: 'Roof material and age if stated' }, basement: { type: 'STRING', enum: ['finished', 'unfinished', 'crawl', 'slab'] },
          water: { type: 'STRING', enum: ['city', 'well'] }, sewer: { type: 'STRING', enum: ['city', 'septic'] },
        },
      },
      items: { type: 'ARRAY', items: { type: 'OBJECT', properties: { category: { type: 'STRING', enum: cats() }, name: { type: 'STRING' }, brand: { type: 'STRING' }, model: { type: 'STRING' }, installed: { type: 'STRING', description: 'YYYY, YYYY-MM or YYYY-MM-DD when stated or the age is given' }, location: { type: 'STRING' }, condition: { type: 'STRING' } }, required: ['category'] } },
      history: { type: 'ARRAY', description: 'Work already done, with a date', items: { type: 'OBJECT', properties: { date: { type: 'STRING', description: 'YYYY-MM-DD' }, title: { type: 'STRING' }, cost: { type: 'NUMBER' }, vendor: { type: 'STRING' }, phone: { type: 'STRING' }, category: { type: 'STRING', enum: cats(), description: 'The item worked on, or other for the house' } }, required: ['date', 'title'] } },
      issues: { type: 'ARRAY', description: 'Problems that still need fixing', items: { type: 'OBJECT', properties: { title: { type: 'STRING' }, priority: { type: 'STRING', enum: ['urgent', 'soon', 'later'] }, location: { type: 'STRING' }, notes: { type: 'STRING' } }, required: ['title'] } },
    },
    required: ['items', 'history', 'issues'],
  });
  function docPrompt(ctx) {
    return ['You read home documents for a home maintenance app: home inspection reports, contractor invoices and receipts.',
      'Today is ' + ctx.today + '.' + (ctx.zip ? ' The home is in ZIP ' + ctx.zip + '.' : ''),
      ctx.tag ? 'The owner labelled this "' + ctx.tag + '".' : '',
      '- profile: facts about the house that are stated (year built, bedrooms, heating type...). Leave out what is unknown.',
      '- items: each system or appliance named (furnace, water heater, AC, sump pump, washer...), with brand, model and install year or age when stated. For "15 years old", give the year as today minus 15.',
      '- history: work already done, only when there is a date. A receipt or invoice is usually one history entry with its total cost and the company name and phone.',
      '- issues: defects or recommended repairs from an inspection that still need doing. urgent = safety or active leaks, soon = within a few months, later = monitor.',
      'Do not invent anything that is not in the document. Keep titles short and plain.'].filter(Boolean).join('\n');
  }
  function docBody(input, ctx) {
    const part = input.text != null ? { text: 'The document text, between the lines of dashes:\n-----\n' + String(input.text).slice(0, 60000) + '\n-----' } : { inline_data: { mime_type: input.mime || 'application/pdf', data: input.b64 } };
    return { contents: [{ role: 'user', parts: [part, { text: docPrompt(ctx) }] }], generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: DOC_SCHEMA() } };
  }
  function toDoc(json, ctx) {
    const o = parseJson(json) || {}; const cs = cats(); const today = ctx.today;
    const P = o.profile && typeof o.profile === 'object' ? o.profile : {};
    const profile = {};
    ['built', 'beds', 'baths', 'sqft', 'heat', 'fuel', 'cool', 'basement', 'water', 'sewer', 'roof'].forEach((k) => { const v = str(P[k], 60); if (v) profile[k] = v; });
    if (profile.built && !/^\d{4}$/.test(profile.built)) { const m = profile.built.match(/(1[89]|20)\d{2}/); if (m) profile.built = m[0]; else delete profile.built; }
    const items = (Array.isArray(o.items) ? o.items : []).filter((x) => x && typeof x === 'object').map((x) => ({ cat: cs.includes(x.category) ? x.category : 'other', name: str(x.name, 60), brand: str(x.brand, 40), model: str(x.model, 40), installed: okDate(x.installed), location: str(x.location, 40), notes: str(x.condition, 200) })).filter((x) => x.name || x.cat !== 'other');
    const history = (Array.isArray(o.history) ? o.history : []).filter((x) => x && typeof x === 'object').map((x) => ({ date: okDate(x.date), title: str(x.title, 100), cost: money(x.cost), vendor: str(x.vendor, 60), phone: str(x.phone, 30), cat: cs.includes(x.category) ? x.category : 'other' })).filter((x) => x.title && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && x.date <= today);
    const issues = (Array.isArray(o.issues) ? o.issues : []).filter((x) => x && typeof x === 'object' && str(x.title)).map((x) => ({ title: str(x.title, 100), priority: ['urgent', 'soon', 'later'].includes(x.priority) ? x.priority : 'soon', location: str(x.location, 60), notes: str(x.notes, 300) }));
    return { kind: ['inspection', 'receipt'].includes(o.kind) ? o.kind : 'other', profile, items, history, issues };
  }

  const SUG_SCHEMA = { type: 'OBJECT', properties: { tasks: { type: 'ARRAY', items: { type: 'OBJECT', properties: { title: { type: 'STRING' }, every_months: { type: 'NUMBER' }, best_month: { type: 'NUMBER', description: '1-12 when the season matters, else 0' }, who: { type: 'STRING', enum: ['DIY', 'Pro', 'DIY or pro'] }, how: { type: 'STRING' } }, required: ['title', 'every_months'] } } }, required: ['tasks'] };
  function suggestBody(item, ctx) {
    const txt = ['You suggest routine maintenance for a home maintenance app. Only real, commonly recommended upkeep, at most 4 tasks.',
      'The home is in ZIP ' + (ctx.zip || 'unknown') + '. Today is ' + ctx.today + '.',
      'The item: ' + [item.name, item.brand, item.model, item.notes].filter(Boolean).join(', ') + '.',
      'Give each task a short title, how often in months, the best month when the season matters, who does it, and a one-line tip.'].join('\n');
    return { contents: [{ role: 'user', parts: [{ text: txt }] }], generationConfig: { temperature: 0.2, responseMimeType: 'application/json', responseSchema: SUG_SCHEMA } };
  }
  function toSuggest(json) {
    const o = parseJson(json) || {};
    return (Array.isArray(o.tasks) ? o.tasks : []).filter((x) => x && str(x.title)).slice(0, 6).map((x) => {
      let m = Math.round(+x.every_months || 12); m = Math.max(1, Math.min(120, m));
      const every = m % 12 === 0 ? [m / 12, 'y'] : [m, 'mo'];
      const bm = Math.round(+x.best_month || 0);
      return { title: str(x.title, 80), every, on: bm >= 1 && bm <= 12 && m >= 6 ? [[bm, 1]] : null, who: ['DIY', 'Pro', 'DIY or pro'].includes(x.who) ? x.who : 'DIY', how: str(x.how, 160) };
    });
  }

  function parseJson(j) {
    if (j && typeof j === 'object') return j;
    const s = String(j || '').replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '');
    try { return JSON.parse(s); } catch (e) { return null; }
  }

  // Browser parts.
  async function shrink(file, maxSide, quality) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('That file is not a photo this phone can open')); i.src = url; });
      const sc = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * sc); c.height = Math.round(img.naturalHeight * sc);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      return await new Promise((ok) => c.toBlob((b) => ok(b), 'image/jpeg', quality));
    } finally { URL.revokeObjectURL(url); }
  }
  const toB64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = () => no(r.error); r.readAsDataURL(blob); });

  async function call(model, key, payload, fetchFn) {
    const f = fetchFn || root.fetch.bind(root);
    const res = await f('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(payload) });
    let j = null; try { j = await res.json(); } catch (e) { }
    if (!res.ok) { const err = new Error((j && j.error && j.error.message) || 'HTTP ' + res.status); err.status = res.status; throw err; }
    const parts = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts;
    const text = parts ? parts.map((p) => p.text || '').join('') : '';
    if (!text) { const why = j && j.promptFeedback && j.promptFeedback.blockReason; throw new Error(why ? 'Gemini would not read it (' + why + ')' : 'Gemini sent back an empty answer'); }
    const cut = j.candidates[0].finishReason === 'MAX_TOKENS', wantsJson = (payload.generationConfig || {}).responseMimeType === 'application/json';
    if (cut || (wantsJson && !parseJson(text))) { const err = new Error('The answer was cut off'); err.cut = true; throw err; }
    return text;
  }
  async function ask(payload, key, store, fetchFn) {
    let saved = ''; try { saved = store && store.getItem(MODEL_KEY) || ''; } catch (e) { }
    const order = saved ? [saved, ...MODELS.filter((m) => m !== saved)] : MODELS;
    // A model that is gone is not asked again. One that is only busy or over its limit is skipped this time.
    let last, busy = false;
    for (const m of order) {
      try { const t = await call(m, key, payload, fetchFn); if (!busy) try { store && store.setItem(MODEL_KEY, m); } catch (e) { } return t; }
      catch (e) {
        const gone = e.status === 404 || (e.status === 400 && /model/i.test(e.message)), later = e.status === 429 || e.status >= 500;
        if (!last || !gone) last = e;
        if (later) busy = true;
        if (!gone && !later) break;
      }
    }
    throw friendly(last);
  }
  function friendly(e) {
    const s = e && e.status, m = (e && e.message) || '';
    if ((s === 400 && /api key/i.test(m)) || s === 401 || s === 403) return new Error('Google did not accept the Gemini key. Check it in Settings.');
    if (s === 429) return new Error('Gemini says the free limit is used up for now. Try again in a minute, or tomorrow.');
    if (s >= 500) return new Error('Gemini is busy right now. Try again in a few minutes.');
    if (e && e.cut) return new Error('Gemini\'s answer was cut off. Try again, or scan fewer pages at a time.');
    if (!s && /fetch|network|load/i.test(m)) return new Error('Could not reach Gemini. Check your connection and try again.');
    return new Error('Gemini could not read it: ' + m);
  }

  // ---------- On-demand help for one task (v3) ----------
  // guide: what the job involves, ways to get it done, DIY steps and parts, and a rough local pro price (Google Search grounding).
  // pros: the top 2 local businesses that serve the ZIP (Google Maps grounding).
  const GMODEL_KEY = 'housecare-gemini-gmodel';
  // Free lookups were last offered on the 2.5 models, so those are tried too.
  const GMODELS = [...MODELS, 'gemini-2.5-flash-lite'];
  function loose(text) {
    const j = parseJson(text); if (j) return j;
    const s = String(text || ''), a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a < 0 || b <= a) return null;
    try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; }
  }
  const num = (v) => { const n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(/[$,~]/g, '')); return Number.isFinite(n) ? n : 0; };
  function aboutTxt(ctx) {
    return [ctx.thing ? 'It is for: ' + ctx.thing + '.' : '', ctx.where ? 'Where: ' + ctx.where + '.' : '', ctx.home ? 'The home: ' + ctx.home + '.' : '', ctx.note ? 'Owner note: ' + ctx.note + '.' : ''].filter(Boolean).join(' ');
  }
  // plain: no web search, for keys whose plan does not include it.
  function guideBody(ctx, plain) {
    const p = ['You help a homeowner with one maintenance or repair job. Today is ' + ctx.today + '. The home is in US ZIP code ' + ctx.zip + '.',
      'The job: "' + ctx.title + '"' + (ctx.kind === 'fix' ? ' (something that needs fixing).' : ' (routine maintenance).'), aboutTxt(ctx),
      (plain ? 'Use what you know to give rough, typical prices for that area. Do not name any business.' : 'Search the web for current local prices near that ZIP code.') + ' Then answer with ONLY one JSON object, no other text, in this shape:',
      '{"summary":"1 or 2 plain sentences: what this job is and why it matters",',
      '"pro_does":"what a pro actually does on this visit, in 1 or 2 sentences",',
      '"options":[{"way":"short name of one way to get it done, e.g. Do it yourself, Gas station air pump, Tire shop, Local mechanic, Hire a pro","cost":"price as text like $0, $2, or $150 to $300","note":"one short line"}],',
      '"pro_cost":{"low":number,"high":number,"unit":"per visit, per hour, per window, etc.","notes":"what moves the price, one line"},',
      '"diy":{"ok":true or false,"difficulty":"Easy, Moderate, Hard or Pro only","time":"like 20 minutes","steps":["short step"],"tools":[{"name":"tool","cost":number}],"parts":[{"name":"part or supply","cost":number}],"safety":"one line, or empty"},',
      '"call_pro_when":"when to stop and call a pro, one line",',
      '"business_type":"the kind of local business to search for on a map to hire for this, e.g. air duct cleaning service, tire shop, plumber"}',
      'Rules: 2 to 4 options, cheapest first. Prices are rough ranges in US dollars for that area today; use 0 when free and leave pro_cost at 0 and 0 if no one would hire this out. Steps: at most 8, short and in order. If DIY is unsafe or needs a license, set ok to false and keep steps empty. Plain words, no brand promotion.'];
    return { contents: [{ role: 'user', parts: [{ text: p.filter(Boolean).join('\n') }] }], ...(plain ? {} : { tools: [{ google_search: {} }] }), generationConfig: { temperature: 0.3 } };
  }
  function sources(meta) {
    const out = [], seen = {};
    ((meta && meta.groundingChunks) || []).forEach((c) => { const w = c && (c.web || c.maps); if (!w || !/^https:\/\//.test(w.uri || '') || seen[w.uri]) return; seen[w.uri] = 1; out.push({ uri: w.uri, title: str(w.title || w.uri, 80) }); });
    return out.slice(0, 6);
  }
  function toGuide(text, meta) {
    const j = loose(text); if (!j || typeof j !== 'object') return null;
    const d = j.diy && typeof j.diy === 'object' ? j.diy : {};
    const things = (a) => (Array.isArray(a) ? a : []).slice(0, 10).map((x) => typeof x === 'string' ? { name: str(x, 60), cost: 0 } : { name: str(x && x.name, 60), cost: Math.max(0, Math.round(num(x && x.cost))) }).filter((x) => x.name);
    let lo = Math.max(0, Math.round(num(j.pro_cost && j.pro_cost.low))), hi = Math.max(0, Math.round(num(j.pro_cost && j.pro_cost.high)));
    if (hi && lo > hi) [lo, hi] = [hi, lo]; if (lo && !hi) hi = lo; if (hi > 200000) lo = hi = 0;
    const g = {
      summary: str(j.summary, 400), proDoes: str(j.pro_does, 300),
      options: (Array.isArray(j.options) ? j.options : []).slice(0, 5).map((o) => ({ way: str(o && o.way, 50), cost: str(o && o.cost, 40), note: str(o && o.note, 140) })).filter((o) => o.way),
      proCost: { low: lo, high: hi, unit: str(j.pro_cost && j.pro_cost.unit, 40), notes: str(j.pro_cost && j.pro_cost.notes, 200) },
      diy: { ok: d.ok !== false && d.ok !== 'false', difficulty: str(d.difficulty, 20), time: str(d.time, 30), steps: (Array.isArray(d.steps) ? d.steps : []).slice(0, 10).map((s) => str(s, 200)).filter(Boolean), tools: things(d.tools), parts: things(d.parts), safety: str(d.safety, 200) },
      callPro: str(j.call_pro_when, 200), business: str(j.business_type, 60),
      sources: sources(meta), suggest: meta && meta.searchEntryPoint && typeof meta.searchEntryPoint.renderedContent === 'string' ? meta.searchEntryPoint.renderedContent.slice(0, 20000) : '',
    };
    if (!g.diy.ok) g.diy.steps = [];
    if (!g.summary && !g.options.length && !g.proCost.high) return null;
    return g;
  }
  function prosBody(ctx) {
    const p = ['Find the 2 best local businesses that a homeowner in US ZIP code ' + ctx.zip + ' could hire for this job: "' + ctx.title + '".',
      'Kind of business: ' + (ctx.business || 'the right local trade for this job') + '. ' + aboutTxt(ctx),
      'Use Google Maps. Only pick businesses that serve that ZIP code and are based within about 40 minutes\' drive of it; closer is better. Never pick one far away.',
      'Prefer a rating of 4.5 or more with many reviews; weigh rating, number of reviews, distance and how well they fit this job. Skip businesses that look closed.',
      'Answer with ONLY one JSON object, no other text: {"pros":[{"name":"","rating":number,"reviews":number,"phone":"","address":"","town":"","drive_minutes":number,"why":"one short line on why it was picked"}],"note":"one line, or empty"}. At most 2 pros. Leave a field empty when you do not know it.'];
    return { contents: [{ role: 'user', parts: [{ text: p.filter(Boolean).join('\n') }] }], tools: [{ google_maps: {} }], generationConfig: { temperature: 0.2 } };
  }
  const squash = (s) => String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]/g, '');
  const words = (s) => String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/'s\b/g, '').split(/[^a-z0-9]+/).filter((w) => w && !['the', 'and', 'of', 'inc', 'llc', 'co'].includes(w));
  function same(a, b) {
    const x = squash(a), y = squash(b); if (!x || !y) return false; if (x === y || x.includes(y) || y.includes(x)) return true;
    const wa = words(a), wb = words(b), short = wa.length <= wb.length ? wa : wb, long = short === wa ? wb : wa;
    return short.length >= 2 && short.filter((w) => long.includes(w)).length / short.length >= 0.75;
  }
  function toPros(text, meta, zip) {
    const j = loose(text); const list = j && Array.isArray(j.pros) ? j.pros : (Array.isArray(j) ? j : []);
    const places = ((meta && meta.groundingChunks) || []).map((c) => c && c.maps).filter((m) => m && /^https:\/\//.test(m.uri || ''));
    const pros = list.map((x) => {
      const name = str(x && x.name, 80); if (!name) return null;
      const pl = places.find((m) => same(m.title, name));
      const r = num(x.rating), dm = Math.round(num(x.drive_minutes));
      return { name, rating: r > 0 && r <= 5 ? Math.round(r * 10) / 10 : 0, reviews: Math.max(0, Math.round(num(x.reviews))), phone: str(x.phone, 30).replace(/[^0-9+()\-. ]/g, ''), address: str(x.address, 120), town: str(x.town, 40), drive: dm > 0 && dm < 600 ? dm : 0, why: str(x.why, 160),
        url: pl ? pl.uri : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(name + ' ' + (str(x.town, 40) || zip || '')), placeId: pl && pl.placeId ? str(pl.placeId, 120) : '' };
    }).filter((x) => x && !(x.drive > 60)).slice(0, 2);
    return { pros, note: str(j && j.note, 200), sources: sources(meta).filter((s) => !pros.some((p) => p.url === s.uri)) };
  }
  async function callRaw(model, key, payload, fetchFn) {
    const f = fetchFn || root.fetch.bind(root);
    const res = await f('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(payload) });
    let j = null; try { j = await res.json(); } catch (e) { }
    if (!res.ok) { const err = new Error((j && j.error && j.error.message) || 'HTTP ' + res.status); err.status = res.status; throw err; }
    const c = j && j.candidates && j.candidates[0], parts = c && c.content && c.content.parts;
    const text = parts ? parts.map((p) => p.text || '').join('') : '';
    if (!text) { const why = j && j.promptFeedback && j.promptFeedback.blockReason; throw new Error(why ? 'Gemini would not answer (' + why + ')' : 'Gemini sent back an empty answer'); }
    return { text, meta: (c && c.groundingMetadata) || {} };
  }
  // Grounded calls: the newest models may not offer Search or Maps on the free tier, so move on to the next model on 400 or 429.
  async function askGrounded(payload, key, store, fetchFn) {
    let saved = ''; try { saved = store && store.getItem(GMODEL_KEY) || ''; } catch (e) { }
    const order = saved ? [saved, ...GMODELS.filter((m) => m !== saved)] : GMODELS;
    let last;
    for (const m of order) {
      try { const r = await callRaw(m, key, payload, fetchFn); try { store && store.setItem(GMODEL_KEY, m); } catch (e) { } return r; }
      catch (e) { last = e; const s = e.status; if (s === 401 || s === 403 || (s === 400 && /api key/i.test(e.message)) || !s) break; }
    }
    const err = friendly(last), st = last && last.status, msg = (last && last.message) || '';
    err.keyBad = st === 401 || (st === 400 && /api key/i.test(msg)); err.offline = !st && /fetch|network|load/i.test(msg);
    throw err;
  }
  // A real Maps answer names its places. Without them the model may have made the businesses up.
  const fromMaps = (meta) => ((meta && meta.groundingChunks) || []).some((c) => c && c.maps && c.maps.uri);
  // Did the lookup itself fail (plan or model), rather than the key or the connection?
  const lookupOnly = (e) => !!e && !e.keyBad && !e.offline;
  // Google's older keys start with AIza, the newer ones with AQ.
  const looksLikeKey = (s) => /^(AIza[0-9A-Za-z_-]{30,}|AQ\.[0-9A-Za-z_.-]{20,})$/.test(String(s || '').trim());

  const api = { MODELS, labelBody, toLabel, docBody, toDoc, suggestBody, toSuggest, parseJson, shrink, toB64, ask, looksLikeKey, guideBody, toGuide, prosBody, toPros, askGrounded, fromMaps, lookupOnly };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HCAI = api;
})(typeof self !== 'undefined' ? self : this);
