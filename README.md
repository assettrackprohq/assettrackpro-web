# Inventory Companion (counters' phone app) and Admin console

A plain website: `index.html`, `sw.js`, `manifest.webmanifest`, `icon.svg`. No build step.
It talks to the `inventory-companion` Supabase project with the public (anon) key. The service key is never in this app.

## What it does
- Counter signs in with the account the admin created; a temporary password forces a new password at first login.
- **My assignments:** only the counter's own open locations and rounds.
- Items are downloaded through `get_my_assignment_items()` and cached on the phone. **No system quantities ever reach the phone.**
- Search by SKU, part number or description; `*` = any characters, `?` = one character.
- Quantity (decimals allowed), condition, flag, expiry, remarks. Counts of the same item in one round add up.
- Discovery counts: counter can add a new item (with the engagement's custom fields, e.g. HP for pumps); a reconciler approves it later.
- **Offline:** counts are saved on the phone at once and sync when there is a connection. Each count has its own id, so a retry never duplicates. A refused count (for example a recount by the same person) stays visible with the reason.
- Submit a location when everything has synced. After that no more counts can be added.

## Put it online (Vercel)
1. Create a GitHub repository (private) and upload these files (Add file, Upload files), or drag the folder into a new Vercel project.
2. In Vercel: Add New, Project, import the repository, Framework "Other", no build command. Deploy.
3. Optional: add your own subdomain (for example `count.yourdomain`) under the project's Domains.
4. Counters open the link on their phone and use "Add to Home Screen" to install it.

## Supabase settings to change (dashboard, Authentication)
- **Turn off "Allow new users to sign up".** Accounts must be created by an admin only.
- **URL configuration:** set Site URL to your deployed address.
- **Email:** set up a custom email sender if you will send invitations (the default sender has a very low hourly limit).

## First admin (one time, SQL editor of the project)
1. Authentication, Users, Add user: create yourself (email and password). Copy the user's id.
2. Run, replacing `<USER_ID>` and the names:
```sql
with o as (insert into organizations (name, code) values ('Skyrit Technologies', 'SKYRIT') returning id),
     s as (insert into organization_settings (organization_id) select id from o),
     m as (insert into organization_members (organization_id, user_id) select id, '<USER_ID>' from o),
     p as (insert into profiles (user_id, organization_id, display_name) select '<USER_ID>', id, 'Your name' from o)
insert into user_roles (user_id, role_id, organization_id)
  select '<USER_ID>', r.id, o.id from o, app_roles r where r.code = 'admin';
```
Per the design, each client is its own organisation, and your staff are members of it. Repeat per client.

## Creating counters
Use `admin.html` (Team tab). It calls the deployed `admin-create-user` function. Counters must hold ONLY the counter (or team_lead) role to stay blind.

## Not included yet
Camera or barcode scanning; password reset by email (admin resets for now); photo capture; report templates and merging proposed items in the Admin console.

## Checks run
`tests/smoke.js` runs the app in a simulated browser against a stand-in database (login, search with wildcards, decimal counts, offline queue and sync, proposed items sent before their counts, refused counts, submit). It passes. It has NOT been run against the live project with a real login, because no user exists yet.

## Admin console (`admin.html`)
Host it beside `index.html`. Sign in as an admin or manager. Tabs: Engagements (create, preset, activate/close), Import (CSV of items and system quantities), Team (create/suspend accounts), Assignments (share locations among counters, sign off), Reconcile (variances, approve, recount assignments, new items), Reports (final, variance, KPI, exceptions as CSV or Excel).
Syntax-checked only; not run against the live project. Not in this version: report templates, merging proposed items into existing ones, audit log view.

## Keeping a free Supabase project awake (stopgap)
`.github/workflows/keepalive.yml` calls the database function `keepalive()` once a day. Upload the whole folder, including the hidden `.github` folder, to your GitHub repository. Then open the repository's Actions tab, choose "Keep Supabase awake" and press "Run workflow" once to confirm it shows a green tick.
- It is a stopgap for development. It adds no backups, and Supabase can change its pausing rule. Move to a paid plan before real client data.
- GitHub may switch off scheduled runs in a public repository after 60 days without activity. Keep the repository private and look at the Actions tab now and then.
- The key in the file is the public anon key, the same one the apps use. Do not put any other key in it.

## Who can see what in the Admin console
The console hides sections by role (the database enforces the same rules, so hiding is a courtesy, not the only protection):
- **Admin:** everything, including Team (create accounts, change roles, suspend, remove, delete login) and Data tools (company name, clear or delete engagements, delete locations and items, reset everything).
- **Manager:** Engagements, Import, Item fields, Assignments, Reconcile, Reports. No Team, no Data tools.
- **Team lead:** Assignments only (share out, move, unassign, sign off).
- **Reconciler:** Reconcile and Reports.
- **Counter, viewer, field operator:** "Access denied" screen. Counters use the Field app.

Team emails come from the database function `count_team_list(p_org)` (admins and managers only).
Admin data tools are the database functions `count_wipe_engagement`, `count_reset_all`, `count_delete_location`, `count_delete_item`, `count_delete_master`, `count_remove_member`; moving counters uses `count_reassign_assignment` and `count_unassign_assignment`. All check the caller's role and write an audit event. Counts are normally append-only; the wipe functions switch that protection off only for the duration of the delete.

## Field app
- After sign-in the counter sees the company name (the organisation name, editable in Data tools) at the top and on every count sheet.
- A counter with locations in more than one open (active) engagement chooses the count first; "Change count" goes back to the chooser.
- Final figure used by Reconcile and Reports: the latest round counted (round 3, else round 2, else round 1). An approved variance is recorded as a case and adjustment.

## What changed in this version
- **Name and identity:** the product is "Inventory Companion" by Skyrit Technologies (app, admin console, manifest, icons). Logo files and a brand guide are in `brand/`.
- **Client name:** every engagement has a client name, shown on every screen (Client > Engagement bar in the console; Client strip and count sheet in the app) and in report file names. Set it when creating an engagement, or later with "Client name" / "Set client name".
- **Import:** an optional `counter` column (name or email) assigns each row's location to that counter, in the round chosen on the Import tab.
- **Approvals:** the Final count in Reports is the approved quantity once a line is approved (status "Approved"), otherwise the latest round counted. Reconcile has tick boxes and "Approve selected"; results appear in a pop-up.
- **Coverage by round:** the Assignments tab lists every location with who has it in rounds 1, 2 and 3, or "Not assigned", with a filter.
- **Rack order:** locations are shown to counters in natural order (RACK-1, RACK-2 ... RACK-10) and numbered 1, 2, 3.
- **Sessions:** the console and the app now keep separate sign-in sessions, so signing in as a counter in one tab no longer signs the administrator out of another tab. If a session ends, the console returns to sign-in with a clear message.
- Database functions added: `count_approve_many`, plus the earlier `count_wipe_engagement`, `count_reset_all`, `count_delete_*`, `count_remove_member`, `count_reassign_assignment`, `count_unassign_assignment`, `count_team_list`. Column added: `count_engagements.client_name`. `count_lines_core` now returns approved quantities.

## Install on a phone (home-screen app)
- Counters open the app address once, then add it to the home screen. Android shows an in-app **Install Inventory Companion** button; iPhone (Safari only) shows the Share > Add to Home Screen steps. The card is hidden once installed, after "Not now" (for 14 days) and while counting.
- What phones get: the Inventory Companion icon (label "Companion"), a navy launch screen with the logo, full-screen app mode (no browser bars), brand-coloured status bar.
- Files: `manifest.webmanifest`, `icons/` (incl. maskable and `icons/splash/` iPhone launch screens), `sw.js` (offline shell, cache `inventory-companion-v4`).
- Hand-out for counters: `docs/install-on-phone.html` (printable, with a QR code to the app address). `brand/png/install-qr.png` is the QR on its own. If the app address changes, regenerate the QR.
- Updating the app later: change the files, push; phones pick up the new version the next time the app is opened with a signal.

## Forgotten passwords (admin resets)
- Team tab > **Reset password** (admin only): sets a temporary password (a readable one is suggested; you can type your own, 8+ characters). The person is signed out everywhere and must choose their own password at their next sign-in, in the app or the console.
- One-time setup: run `supabase/count-password-reset.sql` once in the Supabase SQL editor. Until then the button explains that setup is missing.
- The temporary password is shown once, to the admin, and the reset is written to the audit log.

## Who sees which locations
- The Inventory Companion app lists only locations assigned to the signed-in user's own account, whatever their role (an administrator with nothing assigned sees none and is told why).
- The Admin console is for administration: its Assignments tab shows every location so they can be shared out (and shows which are not yet assigned). It says that locations assigned to you personally are counted in the app.

## Category on the add-new-item screen
Category is a dropdown already filled with the organisation's categories (the ones created by imports), pre-selected to the category used last time in that engagement. "Other (type a new one)" allows a new category; a typed name that matches an existing one (any capitals) is saved with the standard spelling. If no categories exist yet it falls back to a typing box. Item fields that apply to certain categories appear as soon as that category is chosen.

## Update 5
- **Unit** on the add-new-item screen is a ready-filled dropdown (pre-selected: the unit used last, else "pcs"), with "Other (type a new one)" and a typing fallback when no units exist.
- **Admin > Item fields > Categories:** add, rename and delete categories (a rename also updates item fields tied to it; a category used by items cannot be deleted).
- **Check before submit (app):** before a location is submitted the counter is shown the items not counted (reference counts) and the items counted as zero, then must confirm ("Submit anyway" / "Go back and count"). An empty location gets a stronger warning.
- **Engagements:** Archive (closed engagements only; hidden but kept; "Show archived engagements" and Restore) and Delete (admin; typed DELETE; permanent).
- **Admin idle time:** the console signs out after 15 minutes without activity, with a "Still there?" warning at 14 minutes. It also signs out on reopening after more than 15 idle minutes. Counters are not affected.
- One-time SQL: `supabase/count-archive-and-categories.sql` (archive column, category permissions, read access for the dropdowns). Until it is run, the Archive button and category changes explain what is missing.

## Detailed count report (Update 6)
Admin > Reports > **Detailed count report (all fields)**, as CSV, Excel or on-screen preview. One row for every count taken, plus listed items that were never counted. Columns: client, engagement, location, SKU, OEM part no., description, category, unit, every extra item field defined for the engagement (blank when not filled in), any other field values found on items (marked "field no longer defined"), source (on list / new item awaiting approval / new item approved), round, counted qty, condition, flag, expiry date, remarks, counted by, counted at, system qty, line final count (approved quantity once approved) and line status. New items added by counters appear even before they are approved. Text starting with = + - @ is prefixed with an apostrophe so spreadsheets do not run it as a formula.

## Editing counts before submitting (Update 7)
In the app, **Counted here** lists every count for the location with **Edit** and **Remove** until the location is submitted. Edit changes quantity, condition, flag, expiry and remarks. A count still on the phone is changed locally; a count that has already synced is changed through `count_edit_entry` / `count_void_entry` (run `supabase/count-edit-entries.sql` once). Only the assigned counter can use them, only before submission and while the engagement is active; each change is written to the audit log with the old values. Counts made on another phone are not listed on this one. After submission, corrections go through a recount.

## Update 8: unit of measure, unit cost and report rationalisation
- **Item master (Admin > Item master):** edit each item's UOM and unit cost; filter for items missing either; add, rename and delete units of measure one at a time or in bulk (paste a list or choose a CSV with `CODE, Name`). Admin and manager only. Unit cost is never sent to counters (the phone app has always received UOM but not cost). Correcting an existing value needs a reason. Every change is written to the audit log (old value, new value, who, reason) and the last 25 appear on the same screen.
- **Import:** now reads an optional `unit_cost` column. By default only empty unit costs are filled; tick "Overwrite" to replace existing ones. Blank category, uom or unit_cost cells no longer erase what is already saved (previously a blank uom or category cell cleared it).
- **Cost snapshot:** `approve_case` now records the unit cost on the adjustment when a quantity is approved, so correcting a cost later does not rewrite earlier financial variances. Lines approved before this update, and lines not yet approved, use the item's current unit cost (the Detailed report shows "Cost basis").
- **Reports (Admin > Reports):**
  - **Summary Variance Report:** one row per item; Count 1..N side by side for however many rounds exist; system, approved quantity, quantity variance, cost variance; flags for counts that differ, recounts needed, partial approval, no unit cost.
  - **Detailed Approved Count Report:** one row per item and location; same layout plus UOM, unit cost, recount information, approved by, approved on, approval note.
  - Cost variance = (Approved qty - System qty) x Unit cost. Lines not approved show "Pending"; approved items with no unit cost show "No cost" (never 0). Totals count approved, costed lines only and are shown separately for shortages and overages.
  - Filters: status, location, search. Export: Excel, CSV, PDF (landscape print layout; choose "Save as PDF" in the print window).
  - Removed as duplicates: "Final / comprehensive count report" and "Count performance variance report" (they had identical columns; the second was the first filtered to non-matching lines). Replaced by the Summary Variance Report with the status filter.
  - Kept: the old "Detailed count report" renamed **Count entry log** (one row per count taken, the raw counting audit trail), KPI summary (now with approved cost variance), and the Obsolescence, damage and exceptions report.
- **Flag field reviewed and kept:** it records identification and location problems (Unidentified, Wrongly located) and feeds the exceptions report; Condition records physical state. No count-sheet fields were removed.
- **Database:** one added column (`count_adjustments.unit_cost`), audit triggers on item UOM/cost and UOM list changes, `count_update_item_master`, `count_report_wide`. `count_lines` and Reconcile are untouched. Applied to the live project on 2026-11-04; the SQL record is `supabase/count-unit-cost-and-reports.sql`.
- Tested: the new report returned the same rows, rounds, statuses and approvals as the existing `count_lines` function on all four test engagements; cost variance, snapshot basis and rounds beyond 3 were checked on sample data (including the example row 125 / 120, 118, 120 / -5 / -25,000). Console screens were syntax-checked and the report logic unit-tested; they have not been clicked through in a browser against a live login.

### Update 8b: items found during a Reference Count
- Counters on a **Reference Count** now see "Found an item that is not on the list? Record it" (previously only Discovery and Wall to wall counts could add items; cycle counts still cannot). The database never restricted this by count type, so no database change was needed.
- A recorded item goes through the existing flow: it is counted, a reconciler approves it or merges it into an existing item, and it then appears in the reports.
- Because it has no system quantity, it is kept out of every variance: reports show status "Not on list" with N/A for approved quantity and variances, a separate count in the report totals, and a "Found, not on the list" filter.
- The service worker cache moved to v5 so phones pick up the change.
- Reports: an unlisted item approved on an engagement that posts to stock is now reported with system quantity 0 (the basis `approve_case` uses for the ledger), so its quantity and cost variance match what was posted. Unapproved unlisted items remain N/A.
- Reports: lines whose count equals the system quantity (status Matched) need no approval in Reconcile, so they now show approved quantity = system and variance 0 instead of Pending, and are counted separately in the totals. Filter "Needs approval" now lists only lines that actually await approval.
- Reconcile: lines with status "Not on list" (counted, but no system quantity, typical in Discovery counts) now have an Approve box. `approve_case` closes such a case with the approved quantity and no adjustment when the engagement does not post to stock (no variance, nothing posted); on stock-posting engagements the existing rule (system quantity 0, full quantity posted) is unchanged. Reports show these as Approved with variance N/A.
- Layout: every table in the admin console now fits the page width (cells wrap, wider page) and keeps its header row frozen while the rows scroll inside the table area (Reconcile, Reports preview, Item master, Assignments, Engagements, audit lists). Printing the page drops the scroll limit.

### Update 9: field app progress and duplicate protection
- **Progress before you submit.** On Reference and Cycle counts the count sheet shows "1 of 12 items on the list counted" with a progress bar and the number not counted yet; the submit check repeats it ("1 of 12 items on the list counted in <location>") and lists the items not counted (previously only on Reference counts). Items recorded as not on the list are shown separately. On Discovery and Wall to wall counts there is no fixed list on the phone, so it shows how many items have been counted so far.
- **Already counted.** Picking an item you have already counted in this location and round now asks: Add more to it (enter the extra quantity; the total updates), Edit the existing count, Count it separately (new line, as before) or Cancel. It works for counts already synced (uses count_edit_entry) and for counts still waiting to sync. It checks this phone's own counts for the location; counts by another counter are still added together by the system within a round.
- Service worker cache moved to v6.
- **Edit and Remove stay available until the location is submitted (original behaviour, unchanged).** Counts sync to the database automatically when there is signal, but they can still be edited or removed until the counter submits the location; the database refuses changes after submission, and every edit or removal is written to the audit log with the old values. Picking an item that is already counted in this location and round now says so and offers to open the Edit box for that count (change the quantity to add to it) or to count it separately. Service worker cache v8.
- **Phone updates.** The field app now checks for a new version each time it is opened or returns to the front (and every 20 minutes) and shows an "Update now" banner when one is ready; navigations bypass the browser cache. The footer shows the build ("App build v9 · 9 Nov 2026") so you can confirm which version a phone is running. Counts are stored in the phone's own storage, so reloading never loses unsynced counts. Cache v9.
- **Which phone counted.** Each phone gets a short label (e.g. Android-3F9A, shown in the app footer) saved with every count in the new `count_entries.device_label` column. The Count entry log has a Phone column. When a location is submitted the app also looks for counts saved from other phones on the same login: it warns that submitting closes the location for every phone, and includes those counts in the "X of N counted" check. Counts entered before this update have no phone label. Cache v10, build v10.

### Google Play kit
`privacy-policy.html` (root, replace the CONTACT-EMAIL-HERE placeholders) and `docs/play-store/` (listing text, data-safety answers, app-access note, feature graphic, assetlinks template and release steps). Nothing in the running app changed.

### Update 10: engagement-scoped access and the Sub-admin role
- **Engagements are private to the people assigned to them, enforced in the database (not just on screen).** Administrators see every engagement. Managers, sub-admins, reconcilers, team leads and viewers see only the engagements they are assigned to (entries, baselines, assignments, cases, approvals, reports, field settings, proposed items and the functions that act on them are all scoped). Counters still work through their own assignments. Test: a manager assigned to PPML2 sees 10 entries, 27 baseline lines and 23 assignments there, and none from PPML, Test 1 or KPMG; calling the reconcile, report or approve functions on another engagement is refused.
- **New role: Sub-admin.** Full rights inside assigned engagements (create engagements, assign people, import, assignments, reconcile and approve, reports, item master). Cannot see other engagements, create accounts, change roles, or wipe/delete data (admin only). Whoever creates an engagement is assigned to it automatically.
- **Managers** keep their day-to-day rights but only in assigned engagements, and can no longer create engagements.
- **Admin console:** Engagements tab has a **People** button (admin and sub-admin) to tick who is assigned; the Team tab role list includes Sub-admin (create the account there as Admin; the create-user function now accepts the role). The New engagement card is hidden for managers.
- **Audit trail:** administrators see all events; everyone else sees their own actions and item master / UOM changes.
- **Existing managers/reconcilers/team leads/viewers were given every current engagement** so nobody was locked out; remove them from engagements you do not want them on via the People button.
- Still organisation-wide by design: the item master, locations and the staff list (names, roles).
- Record: `supabase/engagement-access.sql`.

### Update 11: import templates
- `templates/inventory-import-template.xlsx` (sheet "Import" with headings only, required columns navy and optional ones blue, header notes, text-formatted code columns and number checks; sheet "How to fill"; sheet "Example (do not upload)"), `templates/inventory-import-template.csv` (headings only) and `templates/inventory-import-example.csv` (3 sample rows). Download links are on Admin > Import. Headings: sku, description, oem, category, uom, unit_cost, location, system_qty, counter.
- Admin > Import now also accepts Excel (.xlsx/.xls) files (first sheet only), as well as CSV. A headings-only file imports nothing and shows "No usable rows".

### Update 12: sub-admin master data and category force delete
- **Fixed:** imports and master-data edits by a Sub-admin were refused with "new row violates row-level security policy for table categories". The write rules on categories, units of measure, locations and items listed only admin and manager. They now use a dedicated helper `count_can_manage_master` (admin, sub-admin, manager) that does not widen access to the older tables. Applied to the live database; no redeploy is needed for the import itself.
- **Item fields > Categories > Delete** is now interactive. For a category that items use it shows how many, lets you choose another category to move them to (or leave them uncategorised) and force-deletes. A plain delete of a used category fails in the database (the item link also holds organization_id), so the new function `count_delete_category(category, move_to)` first moves or clears the link, detaches sub-categories, deletes, and writes an audit event. Allowed for admin, sub-admin and manager.

### Update 13: menu as a column
The admin console menu now runs down the left side (sticky while you scroll), with the page content to its right. On screens narrower than about 820 px it returns to a wrapped row above the content. Printing ignores the menu.

### Update 14: re-import updates, reassigning and unassigning locations
- **Import now shows a review first.** After you press Import, the console lists what would change (new and changed items, unit-of-measure, category and cost updates, new/changed/unchanged/removed system quantities with the first 8 old to new examples, and location assignment changes) and saves nothing until you press **Apply import**. A file that would change nothing offers no Apply button.
- **Re-import updates:** existing items are updated by sku; a blank part number no longer erases the saved one (blank category, unit and cost never did). System quantities are updated for rows that exist.
- **Moving quantities between locations:** tick "remove system quantities not in the file" to delete the old rows for the locations in the file. Rows already counted or approved are kept. Approved results are never recalculated; the review warns when changed lines are already approved.
- **Reassign and unassign by import:** tick "Reassign locations that already have a counter" to move a location to the counter named in the file, or type UNASSIGN in the counter column to remove it. Only locations where counting has not started can change (the existing rule: use a round 2 recount for another counter after that).
- **Assignments tab:** tick several locations, then Move ticked or Unassign ticked.
- Templates updated with these notes. Service worker cache v14.

### Update 15: counter and location filters, who confirmed each quantity, template download, banner
- **Reconcile:** filter by **Location** and **Counter** (as well as status), a **Counted by** column (with "last: name" when several counters counted a line), and "Showing X of Y". Bulk approve and "Tick all shown" act only on the lines shown, so each counter's or location's lines can be reviewed and approved on their own. **Create recount assignments** now exists (the button had no handler before) and, when a location or counter filter is set, creates recounts only for those lines (`create_recount_assignments` takes an optional list of lines).
- **Who confirmed each approved quantity:** when a line is approved, the system records who confirmed it. If the approver keeps the quantity the counters reached in the latest round, the counter who made the latest count in that round is credited ("Last counter"). If the approver changes the quantity, the approver is credited ("Manager / admin set the quantity"). Shown in the Summary Variance Report and Detailed Approved Count Report as **Confirmed by (last counter)** (Detailed also has **Confirmed as**), next to **Counted by** (everyone who counted the line). Existing approvals were backfilled with the same rule.
- **Reports:** new **Counter** filter alongside Location, Status and Search; it also applies to the Count entry log. PDF/Excel/CSV exports include the new columns and the filter text.
- **Import templates now download from the page itself** (built in the browser; nothing to deploy). The Import tab has buttons for the Excel template, a headings-only CSV and an example file.
- **Banner:** "by Skyrit Technologies" removed from the phone app banner and the admin banner (now just "Inventory Companion" / "Admin console"); the manifest description no longer names the company.
- Phone app build v11; service worker cache v15.

### Update 16: large imports
- After an import of more than 2,000 items or system quantities the console calls `count_refresh_statistics()` (ANALYZE on the main tables, about 3 seconds at 50,000 rows). Without it, the reconcile query can be very slow for the first minute after a big import and hit the database's 8-second request limit.
- Measured on a test copy (rolled back) with 50,000 items, 50,000 system quantities and 50,000 counts in one engagement: reconcile query 0.6 s, report query 1.3 s per request, database 111 MB (from 15 MB).

### Update 17: tidy assignment lists, import progress, reject file with reasons
Only `admin.html` and this README changed (no database change, no phone-app change).
- **Assignments > Create assignments:** counters and locations are now two tidy lists, one entry per line in a scrollable box, with a running number, the location code and, on the right, who has it in the chosen round (or "Not assigned"). The status follows the **Round** selector. Counters show how many locations they already hold in that round. New: a **search box** (`*` and `?` work as wildcards), **Tick all shown**, **Clear**, **Only this engagement's list**, **Only not assigned in this round**, and a live "x ticked / showing y of z" count.
- **Import progress:** two visible steps with a percentage bar, the current action, "n of N" counts and elapsed seconds. Step 1 checks the file; step 2 (after you press Apply import) saves. The Import button is locked while it runs. If something stops the import, the message says what was already saved and that the same file can safely be run again.
- **Reject file and reasons:** every row that cannot be imported, or only partly, is listed with its **file row number** and a reason, in the review window (before anything is saved), in the finished window, and in a **Last import** card that stays on the Import tab. **Download reject file (Excel or CSV)** gives the original columns plus `file_row`, `outcome`, `reject_reason`, `details` (Excel also has a Summary sheet). Correct it and upload it again; the four extra columns are ignored.
  - *Rejected, not imported:* missing SKU; missing description; item refused by the database (reason quoted).
  - *Partly imported (item saved, part of the row ignored):* system_qty not a number or without a location; unit_cost not a valid number; counter named without a location; counter name not found; second counter named for the same location; location already has a counter (left alone); counter cannot be changed because counting started; duplicate SKU + location (the later row is used); same SKU with a different description (the later description is used); database refused a quantity or an assignment.
- **A bad row no longer stops the import.** Good rows are saved and bad rows are reported. If the database refuses a batch, the batch is split until the exact row is found, so only that row is rejected (the import stops only after 200 database refusals or on a connection/sign-in failure).
- Row numbers match the spreadsheet row (header is row 1; blank lines count). For Excel files only the first sheet is read.
- Tested on a mock database with 12 deliberately faulty rows: all reasons produced, saved counts correct, CSV/Excel files correct.
