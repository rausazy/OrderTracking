# Order Tracker — Supabase Cloud Version

Includes mobile-responsive UI, dark/light mode, fixed prices (Single ₱85, Duo ₱160, Quadro ₱300), automatic totals, order CRUD, search/filter, summary, CSV export, Supabase database and realtime subscriptions.

## 1. Create a Supabase project
1. Go to https://supabase.com/ and create a free project.
2. In the project dashboard, open **Project Settings → API** (or **Data API / API Keys**, depending on dashboard version).
3. Copy the **Project URL** and the **anon/public key** (sometimes shown as `anon` or publishable key).
4. Open `supabase-config.js` and replace `YOUR_SUPABASE_PROJECT_URL` and `YOUR_SUPABASE_ANON_PUBLIC_KEY`.
5. Never use or publish the `service_role` / secret key in browser code.

## 2. Create the table and public policies
1. In Supabase, open **SQL Editor → New query**.
2. Copy all contents of `schema.sql`, paste, and click **Run**.
3. This creates the orders table, enables row-level security, and allows anonymous public read/insert/update/delete. Realtime is added to the publication.

## 3. Test
Open the website, add an order, then open the same site in another browser/device. New, edited, and deleted records should sync automatically. Both devices need internet access.

## 4. Upload to GitHub Pages
Upload/replace these files in the root of your existing repository:
- `index.html`
- `style.css`
- `app.js`
- `supabase-config.js`
- `schema.sql` (setup reference; not required by the website)
- `README.md`

Commit changes. GitHub Pages will redeploy the site.

## Public access and security warning
This configuration intentionally has no login. Anyone who can access the site can read, create, edit, and delete every order. Do not store sensitive personal information. If you later want staff-only access, add authentication and replace the public policies with user-based policies.

## Existing local orders
Orders from the earlier localStorage-only version are not automatically imported. Export them as CSV before switching, then re-enter them or ask for a migration/import step.

## Hosting
GitHub Pages can host these static files for free. Supabase has a free tier subject to its current usage limits and project inactivity policies.
