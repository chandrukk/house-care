# House Care

A proactive maintenance plan for your house and cars, on your phone. Describe your home once (systems, appliances, outside, cars) and House Care works out what needs doing and when, reminds you on the day, and keeps the history and costs.

**Your data stays on your phone.** Everything is saved in the browser's storage on the device, with a backup file you can save. Nothing personal is stored in this repository. Gemini reading sends only that photo or document to Google with your own API key. The optional calendar feed is a secret GitHub gist made with your own token. If you turn on sharing, an encrypted copy of your data goes to a second secret gist until you stop.

## What it does

| Area | What you get |
| --- | --- |
| Setup | Five short steps: your home, heating and water, outside, appliances, cars. Every answer is optional except the ZIP code, which sets the season timing (freezing winters or not) |
| Plan | A task list built from a library of about 80 routine tasks, switched on by what you have: furnace filter, AC and furnace tune-ups, water heater flush, sump pump test, dryer vent, gutters, outdoor spigots before the freeze, smoke alarms, and more. Each has how often, the best time of year, DIY or pro, and rough time and cost. A missed seasonal job stays due until it is done. Change how often, snooze, skip once, turn off, or add your own |
| Cars | Gas, hybrid or electric. Tasks go by date or miles, whichever comes first, using your monthly mileage. Electric cars skip oil and get Tesla's own intervals; New Jersey inspection only for gas cars |
| House | Every system and appliance with brand, model, serial, age and warranty. Snap the label and Gemini fills it in. Shows when an item is near the end of its usual life. "Replaced it" keeps the old one's history |
| Scan a document | One Scan button on Home, the House tab, every appliance and every car. Take a photo of each page or pick a PDF: a receipt, invoice, service report, warranty, manual, home inspection report or car service paper. Gemini works out what it is and which appliance or car it is for (asking when there are two of a kind), then offers to log the work with its cost and the tasks it covers, set the warranty end with a reminder a month before, and turn the technician's advice into Fix list items, new tasks or new due dates (by date or miles). You check it all before it's saved |
| Documents | Every scanned page or PDF is kept with its appliance, car or log entry, and can be opened later from there or from the House tab |
| Sharing | Let someone see this home on their phone, view only. The data is encrypted on the owner's phone (AES-256-GCM) and kept in a secret GitHub gist; the key is only in the invite link. The other phone needs no GitHub account. Photos and scanned pages are not shared. Stopping deletes the shared copy |
| Recalls | After you turn it on, checks your cars (NHTSA) and appliances (CPSC) once a week when you open the app. Sends only a car's make, model and year and the kind of appliance; brand and model are matched on the phone. Add a recall to the Fix list in one tap. Warranties about to end show on Home and in the calendar |
| Quotes | Scan a contractor's quote, or type it in, and it stays with the repair instead of being logged as spending. Compare price, what is covered, what is not, warranty and expiry side by side, choose one, and its price fills in when the work is logged |
| Weekend list | Pick 30 minutes to half a day on Home and get the due jobs that matter most, grouped by place, with one shopping list. Swap jobs out, log the finished ones in one tap. Pro jobs are grouped into one visit per trade |
| Get it done | Tap any task or repair for "How to do it" (what the job involves, ways to get it done, a rough local pro price for your ZIP, and DIY steps with tools and parts on request) or "Find 2 local pros" (top-rated businesses within about 40 minutes, from Google Maps, with Call, Map and Save to Vendors). Only looked up when you tap, then kept on the phone. If your Gemini plan has no web or Maps lookups, you get rough estimates and a Google Maps search link instead |
| Log | Work done (with parts, labor, receipt photo), a Fix list for things that broke, and appointments |
| Voice | Tap the mic and say "pest guy came today, 120 dollars", "the kitchen faucet is leaking", or "plumber coming Friday at 10". The app fills in the form for you to check. Speech is turned into text by Safari and read by simple rules on the phone |
| Vendors | Contacts by trade with call, text and email, regular visit plans (quarterly pest, weekly lawn), history and total spent |
| Costs | Spend by year, month, area, vendor, and house versus each car. Export to CSV |
| Reminders | A "House Care" calendar on the iPhone: each task on its due day with an alert, appointments with alerts the day before and an hour before, and a weekly summary for the next 8 weeks. Overdue tasks ring again each week for a month |

## Use it

Open https://chandrukk.github.io/house-care/ in Safari, tap Share, then **Add to Home Screen**.

- **Gemini key:** Settings, Gemini reading. Get a free key at https://aistudio.google.com/apikey or reuse the one from your other apps.
- **Calendar:** Settings, Reminders. Make a GitHub token with only the **gist** permission, paste it, tap **Subscribe in Calendar**, then turn **Remove Alerts** off for that calendar in the Calendar app.
- **Backup:** Settings, **Save backup file**. The one file holds your data, photos and documents, so it can be large. Save it to iCloud Drive. Home reminds you once a month.

## Code

No build step. `library.js` (task library and plan engine), `voice-parse.js`, `ai.js` (Gemini), `scan.js` (scanning documents: the request, the answer check, matching and next steps), `weekend.js` (weekend list), `ics.js` (calendar), `share.js` (sharing: encryption, invite, gist), `app.js` (screens).

```
python3 -m http.server 8000      # then open http://localhost:8000
for f in tests/*.js; do node $f; done
```

## Releasing

Bump the version together in `APP_VERSION` (app.js), `version.json`, the `?v=` on the tags in index.html, and the cache name in sw.js. The home-screen app checks `version.json` when it comes to the front and reloads itself.

Task intervals are common guidance (NAHB, insurer checklists, Tesla's maintenance page, NJ MVC). Always follow your own manuals.
