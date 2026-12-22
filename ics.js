/* Calendar files for House Care.
   feed(...) builds the whole "House Care" calendar: each task on its next due day (overdue ones on today),
   appointments at their time, and a weekly digest. The iPhone subscribes to it, so alerts ring.
   one(...) builds a single event for "Add to Calendar". Pure code, tested in node (tests/ics.test.js). */
(function (root) {
  const pad2 = (n) => String(n).padStart(2, '0');
  const ymd = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  const pd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addD = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ymd(d); };
  const toMin = (t) => { const [h, m] = String(t || '08:00').split(':').map(Number); return h * 60 + (m || 0); };
  const VTZ = ['BEGIN:VTIMEZONE', 'TZID:America/New_York', 'BEGIN:DAYLIGHT', 'TZOFFSETFROM:-0500', 'TZOFFSETTO:-0400', 'TZNAME:EDT', 'DTSTART:19700308T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU', 'END:DAYLIGHT', 'BEGIN:STANDARD', 'TZOFFSETFROM:-0400', 'TZOFFSETTO:-0500', 'TZNAME:EST', 'DTSTART:19701101T020000', 'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU', 'END:STANDARD', 'END:VTIMEZONE'];
  const txt = (t) => String(t || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  const u8 = (c) => { const n = c.codePointAt(0); return n < 128 ? 1 : n < 2048 ? 2 : n < 65536 ? 3 : 4; };
  function fold(l) { const out = []; let cur = '', len = 0; for (const ch of l) { const b = u8(ch); if (len + b > 75) { out.push(cur); cur = ' '; len = 1; } cur += ch; len += b; } out.push(cur); return out.join('\r\n'); }
  const uidSafe = (s) => String(s).replace(/[^A-Za-z0-9._-]/g, '-');
  const stamp = () => new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const alarm = (desc, trig) => ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + txt(desc), 'TRIGGER:' + trig, 'END:VALARM'];
  const plusMin = (t, n) => { const m = Math.min(toMin(t) + n, 1439); return pad2(Math.floor(m / 60)) + ':' + pad2(m % 60); };

  function taskEvent(t, date, remindAt) {
    const L = ['BEGIN:VEVENT', 'UID:task-' + uidSafe(t.key) + '@house-care', 'DTSTAMP:' + stamp(), 'SUMMARY:' + txt((t.status === 'overdue' ? 'Overdue: ' : '') + t.title + (t.target !== 'house' ? ' (' + t.targetName + ')' : '')),
      'DTSTART;VALUE=DATE:' + date.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + addD(date, 1).replace(/-/g, ''), 'TRANSP:TRANSPARENT'];
    const d = [t.who && 'Who: ' + t.who, t.how, t.last ? 'Last done: ' + t.last : 'No date logged yet', 'Mark it done in House Care.'].filter(Boolean).join('\n');
    L.push('DESCRIPTION:' + txt(d));
    L.push(...alarm(t.title, 'PT' + toMin(remindAt) + 'M'));
    L.push('END:VEVENT');
    return L;
  }
  function apptEvent(a, who, remindAt) {
    const title = a.title || 'Appointment';
    const L = ['BEGIN:VEVENT', 'UID:appt-' + uidSafe(a.id) + '@house-care', 'DTSTAMP:' + stamp(), 'SUMMARY:' + txt(title + (who ? ' (' + who + ')' : ''))];
    if (a.time) {
      const d0 = a.date.replace(/-/g, '');
      L.push('DTSTART;TZID=America/New_York:' + d0 + 'T' + a.time.replace(':', '') + '00', 'DTEND;TZID=America/New_York:' + d0 + 'T' + plusMin(a.time, 60).replace(':', '') + '00');
      L.push(...alarm(title, '-PT60M'));
      const before = toMin(a.time) + 1440 - toMin(remindAt); // the day before at the reminder time
      L.push(...alarm('Tomorrow: ' + title, '-PT' + before + 'M'));
    } else {
      L.push('DTSTART;VALUE=DATE:' + a.date.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + addD(a.date, 1).replace(/-/g, ''));
      L.push(...alarm(title, 'PT' + toMin(remindAt) + 'M'), ...alarm('Tomorrow: ' + title, '-PT' + (1440 - toMin(remindAt)) + 'M'));
    }
    if (a.notes) L.push('DESCRIPTION:' + txt(a.notes));
    L.push('END:VEVENT');
    return L;
  }

  // Summary text for the week ahead (also used in the app).
  function digest(tasks, appts, today, nameOf) {
    const end = addD(today, 7);
    // Judged against "today", so a summary written for a later week also lists what would be late by then.
    const live = tasks.filter((t) => t.status !== 'off' && t.status !== 'new');
    const over = live.filter((t) => t.due < today);
    const week = live.filter((t) => t.due >= today && t.due <= end);
    const ap = (appts || []).filter((a) => !a.done && a.date >= today && a.date <= end);
    const lines = [];
    if (over.length) { lines.push('Overdue (' + over.length + '):'); over.slice(0, 12).forEach((t) => lines.push('- ' + t.title + (t.target !== 'house' ? ' (' + t.targetName + ')' : ''))); }
    if (week.length) { lines.push('Due this week (' + week.length + '):'); week.slice(0, 12).forEach((t) => lines.push('- ' + t.title + (t.target !== 'house' ? ' (' + t.targetName + ')' : '') + ', ' + pd(t.due).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }))); }
    if (ap.length) { lines.push('Appointments:'); ap.forEach((a) => lines.push('- ' + (a.title || 'Appointment') + (nameOf && nameOf(a) ? ' with ' + nameOf(a) : '') + ', ' + pd(a.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + (a.time ? ' ' + a.time : ''))); }
    if (!lines.length) lines.push('Nothing due this week. Nice.');
    return lines.join('\n');
  }

  function feed(o) {
    const { tasks, appts, today, remindAt, digestDay, digestAt, nameOf } = o;
    const body = [];
    const horizon = addD(today, 400);
    tasks.filter((t) => t.status !== 'off' && t.status !== 'new' && t.due <= horizon).forEach((t) => body.push(...taskEvent(t, t.due < today ? today : t.due, remindAt)));
    (appts || []).filter((a) => !a.done && a.date && a.date >= addD(today, -1)).forEach((a) => body.push(...apptEvent(a, nameOf ? nameOf(a) : '', remindAt)));
    // Dated notes: a warranty about to end, recalls to answer.
    (o.notes || []).forEach((n) => body.push('BEGIN:VEVENT', 'UID:note-' + uidSafe(n.id) + '@house-care', 'DTSTAMP:' + stamp(), 'SUMMARY:' + txt(n.title), 'DTSTART;VALUE=DATE:' + n.date.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + addD(n.date, 1).replace(/-/g, ''), 'TRANSP:TRANSPARENT', 'DESCRIPTION:' + txt(n.desc), ...alarm(n.title, 'PT' + toMin(remindAt) + 'M'), 'END:VEVENT'));
    // Overdue tasks ring again each week for a month, as one event, even if the app is not opened.
    const late = o.nudge === false ? [] : tasks.filter((t) => t.status === 'overdue');
    if (late.length) for (let w = 1; w <= 4; w++) {
      const d = addD(today, 7 * w), title = late.length === 1 ? 'Still overdue: ' + late[0].title : late.length + ' House Care jobs are still overdue';
      body.push('BEGIN:VEVENT', 'UID:late-' + w + '@house-care', 'DTSTAMP:' + stamp(), 'SUMMARY:' + txt(title), 'DTSTART;VALUE=DATE:' + d.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + addD(d, 1).replace(/-/g, ''), 'TRANSP:TRANSPARENT',
        'DESCRIPTION:' + txt(late.slice(0, 20).map((t) => '- ' + t.title + (t.target !== 'house' ? ' (' + t.targetName + ')' : '')).join('\n') + '\nMark them done, or skip them, in House Care.'), ...alarm(title, 'PT' + toMin(remindAt) + 'M'), 'END:VEVENT');
    }
    if (digestDay != null && digestDay >= 0 && digestAt) {
      let first = today; let i = 0; while (pd(first).getDay() !== +digestDay && i < 7) { first = addD(first, 1); i++; }
      // Eight weeks ahead, so the summary keeps coming when the app has not been opened for a while.
      for (let w = 0; w < 8; w++) {
      const d = addD(first, 7 * w);
      const t0 = d.replace(/-/g, '') + 'T' + digestAt.replace(':', '') + '00';
      body.push('BEGIN:VEVENT', 'UID:digest-' + d.replace(/-/g, '') + '@house-care', 'DTSTAMP:' + stamp(), 'SUMMARY:House Care: week ahead',
        'DTSTART;TZID=America/New_York:' + t0, 'DTEND;TZID=America/New_York:' + d.replace(/-/g, '') + 'T' + plusMin(digestAt, 15).replace(':', '') + '00', 'TRANSP:TRANSPARENT',
        'DESCRIPTION:' + txt(digest(tasks, appts, d, nameOf)), ...alarm('House Care: week ahead', '-PT0M'), 'END:VEVENT');
      }
    }
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//House Care//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:House Care', 'X-WR-TIMEZONE:America/New_York', 'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H', ...VTZ, ...body, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
  }
  // One task or appointment as its own file.
  function one(x, kind, remindAt, who) {
    const body = kind === 'appt' ? apptEvent(x, who, remindAt) : taskEvent(x, x.date || x.due, remindAt);
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//House Care//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...VTZ, ...body, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
  }

  // The calendar feed lives in a secret GitHub gist made with the owner's token (gist permission only).
  const FEED = 'house-care.ics';
  const looksLikeToken = (t) => /^(ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})$/.test(String(t || '').trim());
  const feedURL = (owner, gist) => (owner && gist ? 'https://gist.githubusercontent.com/' + owner + '/' + gist + '/raw/' + FEED : '');
  const webcal = (u) => u.replace(/^https:/, 'webcal:');
  async function pushFeed(fetchFn, token, gist, ics) {
    const hdr = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
    let r;
    try {
      r = await fetchFn('https://api.github.com/gists' + (gist ? '/' + gist : ''), { method: gist ? 'PATCH' : 'POST', headers: hdr, cache: 'no-store', body: JSON.stringify(gist ? { files: { [FEED]: { content: ics } } } : { description: 'House Care calendar (made by the app)', public: false, files: { [FEED]: { content: ics } } }) });
    } catch (e) { throw new Error('Could not reach GitHub. Check your connection.'); }
    if (r.status === 401) throw new Error('GitHub did not accept the token. Make a new one with the "gist" permission.');
    if (r.status === 403 || r.status === 429) throw new Error('GitHub refused. The token needs the "gist" permission, or try again later.');
    if (r.status === 404) throw new Error('The calendar gist was not found. Turn the calendar off and on again.');
    if (!r.ok) throw new Error('GitHub error ' + r.status);
    const g = await r.json();
    return { gist: g.id, owner: g.owner && g.owner.login };
  }

  const api = { feed, one, digest, fold, txt, FEED, looksLikeToken, feedURL, webcal, pushFeed };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HCIcs = api;
})(typeof self !== 'undefined' ? self : this);
