# Security update — build 2026.12.18

## What changed
| Area | Change |
|---|---|
| Stored XSS | Added `escHtml()`, `escJsAttr()`, `safeUrl()` to both apps. ~177 places that showed asset names, notes, custodians, locations, comments, usernames, custom fields, photo URLs etc. now escape them. |
| Admin photo retake | Uploads with the logged-in session (not the public key); success is reported only if upload AND database update both worked; a failed upload no longer risks writing base64 into the asset row. |
| Offline | New `/sw.js` (the Field App was already trying to register it). Network-first for the app page, cached fallback offline/slow; never touches Supabase or the Admin App. |
| Demo logins | `admin123 / field123 / audit123` removed; default-admin SQL seed in the setup guide removed. |
| Spreadsheet library | SheetJS 0.18.5 → 0.20.3 from SheetJS's own CDN, with automatic fallback to 0.18.5 if it fails to load. |
| Headers (`vercel.json`) | Enforced: frame-ancestors, object-src, base-uri, form-action, nosniff, referrer, permissions policies. Full CSP is in **Report-Only** mode (see below). |
| SQL | `sql/00-audit-export.sql` (read-only schema/policy export) and `sql/01-strip-angle-brackets.sql` (database-side defence). |

## Deploy order (staging first, then production)
1. Supabase SQL Editor: run `sql/00-audit-export.sql` → Export CSV → keep it / send it for review.
2. Run `sql/01-strip-angle-brackets.sql`.
3. Deploy the repo to Vercel (staging, then production).
4. Run the checks below.

## Checks after deploying
- Register an asset named `<img src=x onerror=alert(1)>` in the Field App. In the Admin App (Assets, Approval, review popup, QR) it must appear as plain text, no alert. (Once step 2 is run it will show as `‹img src=x onerror=alert(1)›`.)
- Field App: open once online, switch phone to airplane mode, reopen — the page must load.
- Admin App: import a small .xlsx file; exports still download.
- Admin App: replace an asset photo; confirm it shows, and that an expired session shows a clear error.
- Browser console on both apps: look for `Content-Security-Policy-Report-Only` warnings. If none concern your normal screens, the full policy can be switched from Report-Only to enforced.

## Not done / known limits
- Plain-variable renderings (e.g. `${loc}` in dropdowns built from lists) were not all converted; the database trigger and the headers cover that gap, and a later pass can finish it.
- No SRI hashes on CDN scripts (hashes could not be fetched from the build environment).
- `recon-phase1.sql`, `assets-barcode-unique.sql`, the core schema and the Edge Function code are still not in the repo — run `00-audit-export.sql` and export the functions from Supabase so they can be committed.
