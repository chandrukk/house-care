/* Recalls (v8): official US recall notices for the saved cars (NHTSA) and appliances (CPSC).
   Only a car's make, model and year, and the kind of appliance ("dishwasher"), are sent. Brands and models are matched here on the phone.
   Pure code apart from check(), which takes fetch as an argument. Tested in node (tests/recalls.test.js). */
(function (root) {
  const L = root.HCLib || (typeof require === 'function' ? require('./library.js') : null);
  const WEEK = 7;
  const NHTSA = 'https://api.nhtsa.gov/recalls/recallsByVehicle', CPSC = 'https://www.saferproducts.gov/RestWebServices/Recall', VIN_URL = 'https://www.nhtsa.gov/recalls';
  const str = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n || 200);
  const low = (v) => String(v == null ? '' : v).toLowerCase();

  // CPSC words for each kind of appliance, and what to leave out when the same word means something else.
  const WORDS = {
    furnace: [['furnace']], boiler: [['boiler']], heatpump: [['heat pump']], ac: [['air condition'], /portable|window/], minisplit: [['mini-split', 'mini split', 'heat pump', 'air condition'], /portable|window/],
    humidifier: [['humidifier']], dehumidifier: [['dehumidifier']], waterheater: [['water heater']], tankless: [['water heater']], sump: [['sump pump']], softener: [['water softener']], waterfilter: [['water filt']],
    washer: [['washer', 'washing machine'], /pressure washer|power washer/], dryer: [['dryer'], /hair|hand dryer/], fridge: [['refrigerator', 'freezer']], dishwasher: [['dishwasher']],
    range: [['range', 'oven', 'stove', 'cooktop'], /toaster|camp/], hood: [['range hood', 'microwave']], disposal: [['disposal', 'disposer']], garagedoor: [['garage door']], generator: [['generator']],
  };
  function wordsFor(it) {
    if (WORDS[it.cat]) return { words: WORDS[it.cat][0], not: WORDS[it.cat][1] };
    const n = low(it.name).replace(/[^a-z0-9 -]/g, ' ').replace(/\s+/g, ' ').trim().replace(/s$/, '');
    return { words: n.length >= 4 ? [n.slice(0, 30)] : [], not: null };
  }
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const startsWord = (text, w) => new RegExp('(^|[^a-z0-9])' + esc(w)).test(text);
  // "LG Electronics Inc." and "Jenn-Air" compare as "lg" and "jennair".
  const flat = (s) => low(s).replace(/[-®™.']/g, '');
  const brandKey = (b) => { const f = flat(b).replace(/[^a-z0-9& ]/g, ' ').replace(/\s+/g, ' ').trim(); return f.replace(/( (electronics|appliances?|inc|corp|corporation|company|co|llc|usa|america|home))+$/, '') || f; };
  const hasBrand = (text, b) => { const k = brandKey(b); return k.length > 1 && new RegExp('(^|[^a-z0-9])' + esc(k) + '($|[^a-z0-9])').test(flat(text)); };
  // True when the notice prints this model number, or the start of it ("models beginning with WDT750").
  function namesModel(text, model) {
    const m = flat(model).replace(/[^a-z0-9]/g, '');
    if (m.length < 5 || !/\d/.test(m)) return false;
    return flat(text).split(/[^a-z0-9]+/).some((w) => w === m || (w.length >= 5 && /\d/.test(w) && /[a-z]/.test(w) && (m.startsWith(w) || w.startsWith(m))));
  }

  // What was checked for: when this changes (a new model, another year), the old answers no longer count.
  function sigOf(type, x) { return type === 'car' ? low([x.year, x.make, x.model].map((v) => str(v)).join('|')) : low([x.cat, x.cat === 'other' ? x.name : '', x.brand, x.model].map((v) => str(v)).join('|')); }
  function targets(S) {
    const out = [], missing = [];
    (S.cars || []).forEach((c) => { const ok = /^(19|20)\d\d$/.test(c.year || '') && c.make && c.model; (ok ? out : missing).push({ type: 'car', id: c.id, x: c, sig: sigOf('car', c), need: 'make, model and year' }); });
    (S.items || []).filter((i) => !i.retired).forEach((i) => { const ok = i.brand && wordsFor(i).words.length; (ok ? out : missing).push({ type: 'item', id: i.id, x: i, sig: sigOf('item', i), need: 'brand' }); });
    return { ready: out, missing };
  }

  // NHTSA files some recalls under the base name and some under a longer one, so both are asked for.
  function carNames(c) {
    let m = str(c.model, 30);
    if (/tesla/i.test(c.make) && /^[3sxy]\b/i.test(m)) m = 'Model ' + m;
    const p = m.split(' '), out = [m];
    if (c.fuel === 'hybrid' && !/hybrid/i.test(m)) out.push(m + ' Hybrid');
    for (let n = p.length - 1; n >= 1 && out.length < 4; n--) { const s = p.slice(0, n).join(' '); if (!/^(model|grand|santa|land|range|series|class)$/i.test(s)) out.push(s); }
    return [...new Set(out)];
  }
  // NHTSA writes 27/01/2022, day first.
  function carDay(v) { const m = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(str(v)); if (!m) return ''; const [d, mo] = +m[2] > 12 ? [m[2], m[1]] : [m[1], m[2]]; const s = m[3] + '-' + mo + '-' + d; return L.isDate(s) ? s : ''; }
  const tidy = (s) => { const t = low(s).split(':').slice(0, 2).map((x) => x.trim()).filter(Boolean).join(', '); return t ? t[0].toUpperCase() + t.slice(1) : ''; };
  function toCar(r, t) {
    const n = str(r.NHTSACampaignNumber, 20).replace(/[^A-Za-z0-9]/g, ''); if (!n) return null;
    return { key: 'n-' + n + '-' + t.id, src: 'NHTSA', num: n, type: 'car', id: t.id, sig: t.sig, title: tidy(r.Component) || 'Safety recall', date: carDay(r.ReportReceivedDate), summary: str(r.Summary, 700), risk: str(r.Consequence, 300), remedy: str(r.Remedy, 500),
      flag: r.parkIt === true ? 'drive' : r.parkOutSide === true ? 'outside' : '', ota: r.overTheAirUpdate === true, named: false, url: VIN_URL, st: '', fixId: '' };
  }
  const names = (a) => (Array.isArray(a) ? a : []).map((x) => str(x && (x.Name || x.Option), 400)).filter(Boolean);
  function toItem(r, t, today) {
    const n = str(r.RecallNumber, 20).replace(/[^A-Za-z0-9]/g, ''), date = str(r.RecallDate).slice(0, 10); if (!n || !L.isDate(date)) return null;
    const prods = names(r.Products).join('; '), what = low(r.Title + ' ; ' + prods), w = wordsFor(t.x);
    if (!w.words.some((x) => startsWord(what, x)) || (w.not && w.not.test(what))) return null;
    const all = [r.Title, prods, r.Description, names(r.Manufacturers).join(' ; '), names(r.Importers).join(' ; ')].join(' ; ');
    if (!hasBrand(all, t.x.brand)) return null;
    // A recall from well before it was installed cannot be about it.
    const inst = L.asDate(t.x.installed), from = inst ? L.addD(inst, -365) : L.addD(today, -15 * 365);
    if (date < from) return null;
    const url = /^https:\/\/(www\.)?cpsc\.gov\//.test(r.URL || '') ? str(r.URL, 300) : 'https://www.cpsc.gov/Recalls';
    return { key: 'c-' + n + '-' + t.id, src: 'CPSC', num: n, type: 'item', id: t.id, sig: t.sig, title: str(r.Title, 160), date, summary: str(r.Description, 700), risk: names(r.Hazards).join(' ').slice(0, 300), remedy: names(r.Remedies).join(' ').slice(0, 500),
      flag: '', ota: false, named: namesModel(all, t.x.model), url, st: '', fixId: '' };
  }

  // Asks both agencies. Answers {list, checked: {targetId: sig}, failed: [target ids]}.
  async function check(S, today, fetcher) {
    const { ready } = targets(S), list = [], checked = {}, failed = [], cache = {};
    const add = (r) => { if (r && !list.some((x) => x.key === r.key)) list.push(r); };
    for (const t of ready.filter((x) => x.type === 'car')) {
      let ok = false;
      for (const [i, name] of carNames(t.x).entries()) {
        try {
          const res = await fetcher(NHTSA + '?make=' + encodeURIComponent(str(t.x.make, 30)) + '&model=' + encodeURIComponent(name) + '&modelYear=' + t.x.year);
          if (res.status === 400) { if (!i) ok = true; continue; } // NHTSA answers 400 when it has nothing under that name
          if (!res.ok) continue;
          const j = await res.json(); if (!Array.isArray(j.results)) continue;
          if (!i) ok = true;
          j.results.forEach((r) => add(toCar(r, t)));
        } catch (e) { /* offline, or this name was refused */ }
      }
      if (ok) checked[t.id] = t.sig; else failed.push(t.id);
    }
    const since = L.addD(today, -30 * 365);
    for (const t of ready.filter((x) => x.type === 'item')) {
      let ok = true;
      for (const w of wordsFor(t.x).words) {
        if (!(w in cache)) {
          cache[w] = null;
          try {
            const res = await fetcher(CPSC + '?format=json&RecallDateStart=' + since + '&ProductName=' + encodeURIComponent(w));
            const j = res.ok ? await res.json() : null; if (Array.isArray(j)) cache[w] = j;
          } catch (e) { /* counted as failed below */ }
        }
        if (cache[w]) cache[w].forEach((r) => add(toItem(r, t, today))); else ok = false;
      }
      if (ok) checked[t.id] = t.sig; else failed.push(t.id);
    }
    return { list, checked, failed };
  }

  // Joins a new answer to the saved one: what the person decided stays, and a target that could not be checked keeps its old notices.
  function merge(old, res, today) {
    const was = {}; (old.list || []).forEach((r) => { was[r.key] = r; });
    const list = res.list.map((r) => (was[r.key] ? Object.assign({}, r, { st: was[r.key].st, fixId: was[r.key].fixId }) : r));
    (old.list || []).forEach((r) => { if (res.failed.includes(r.id) && !list.some((x) => x.key === r.key)) list.push(r); });
    const checked = Object.assign({}, res.checked); res.failed.forEach((id) => { if ((old.checked || {})[id]) checked[id] = old.checked[id]; });
    const got = Object.keys(res.checked).length > 0;
    return { on: true, at: got ? today : old.at || '', list, checked, failed: res.failed, fresh: list.filter((r) => !was[r.key]).length };
  }

  // Notices still waiting for an answer. One on the Fix list counts as handled while that repair exists.
  function split(S) {
    const sig = {}; targets(S).ready.forEach((t) => { sig[t.id] = t.sig; });
    const live = ((S.recalls || {}).list || []).filter((r) => sig[r.id] === r.sig);
    const handled = (r) => r.st === 'done' || (r.fixId && (S.fixes || []).some((f) => f.id === r.fixId));
    const rank = (r) => (r.flag === 'drive' ? 0 : r.flag ? 1 : r.named ? 2 : 3);
    const sort = (a, b) => rank(a) - rank(b) || (a.date < b.date ? 1 : -1);
    return { open: live.filter((r) => !handled(r)).sort(sort), closed: live.filter(handled).sort(sort) };
  }
  function due(S, today) {
    const r = S.recalls || {}; if (!r.on) return false;
    const ready = targets(S).ready; if (!ready.length) return false;
    return !r.at || L.days(r.at, today) >= WEEK || r.at > today || ready.some((t) => (r.checked || {})[t.id] !== t.sig);
  }
  function clean(r) {
    r = r && typeof r === 'object' ? r : {};
    const id = (v) => String(v == null ? '' : v).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60), day = (v) => (L.isDate(v || '') ? v : '');
    const map = {}; Object.entries(r.checked && typeof r.checked === 'object' ? r.checked : {}).slice(0, 200).forEach(([k, v]) => { if (id(k)) map[id(k)] = str(v, 200); });
    return { on: !!r.on, at: day(r.at), checked: map, failed: (Array.isArray(r.failed) ? r.failed : []).map(id).filter(Boolean),
      list: (Array.isArray(r.list) ? r.list : []).filter((x) => x && typeof x === 'object' && x.key).slice(0, 400).map((x) => ({ key: id(x.key), src: x.src === 'NHTSA' ? 'NHTSA' : 'CPSC', num: id(x.num), type: x.type === 'car' ? 'car' : 'item', id: id(x.id), sig: str(x.sig, 200), title: str(x.title, 160), date: day(x.date), summary: str(x.summary, 700), risk: str(x.risk, 300), remedy: str(x.remedy, 500),
        flag: ['drive', 'outside'].includes(x.flag) ? x.flag : '', ota: !!x.ota, named: !!x.named, url: /^https:\/\/www\.(cpsc|nhtsa)\.gov\//.test(x.url || '') ? str(x.url, 300) : VIN_URL, st: x.st === 'done' ? 'done' : '', fixId: id(x.fixId) })) };
  }

  const api = { VIN_URL, targets, carNames, carDay, brandKey, hasBrand, namesModel, toCar, toItem, check, merge, split, due, clean, sigOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HCRecalls = api;
})(typeof window !== 'undefined' ? window : globalThis);
