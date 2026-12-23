# Order Tracker Website

Mobile-responsive static order tracker. Fixed prices:
- Single — ₱85
- Duo — ₱160
- Quadro — ₱300

Total is automatically calculated as quantity × unit price. Includes add/edit/delete, generated order numbers, payment status, search/filter, dashboard totals, and CSV export.

## Deploy free on GitHub Pages
1. Create a GitHub repository and upload `index.html`, `style.css`, and `app.js` to its root.
2. Open **Settings → Pages**.
3. Choose **Deploy from a branch**, select `main` and `/ (root)`, then Save.

## Deploy free on Vercel
1. Push these files to GitHub.
2. Import the repository in Vercel.
3. No framework or build command is needed; deploy as a static site.

## Data storage note
This starter version saves data in browser localStorage on the current device/browser. It does not sync between different phones or users. Clearing browser data can erase orders. For shared live data, a database such as Supabase can be connected in a next version.
