# Attendance Cacher & Dashboard — v2 (frames + password)

This version:
- Handles Google Apps Script **frames** (`sandboxFrame` → `userHtmlFrame`),
- Supports a **password field** per registration number,
- Parses subjects and attendance like your old Selenium did,
- Saves a fast `attendance.json` nightly,
- Serves an instant **dashboard**.

## Quick Start

1) **Create a new GitHub repo** and upload these files.
2) Open **`config.json`** and set:
   - `"regNumbers"` → your reg no(s)
   - `"passwords"` → map each reg to its password (optional; if absent, password is skipped)
3) Commit & push.

### Run now for testing
- Go to **Actions** → workflow **Run nightly scrape** → **Run workflow**.
- Or temporarily change the schedule to every 5 minutes by setting the cron to:
  ```yaml
  - cron: '*/5 * * * *'
  ```
  in `.github/workflows/scrape.yml`.

### Change the daily time
Edit `.github/workflows/scrape.yml` → the `cron:` line.
- It is currently set for **00:00 IST** (18:30 UTC): `30 18 * * *`
- Use https://crontab.guru/ to craft your desired time (remember GitHub cron uses **UTC**).

### Local run (optional)
- Node 18+ required.
- Install: `npm install`
- First-time: `npx playwright install --with-deps chromium`
- Run: `node scraper.js`
- Then open `index.html` (via GitHub Pages or locally).

## Notes
- Be respectful. Cache **your** data; don't scrape large batches.
- If the page structure changes, adjust selectors in `config.json`.
