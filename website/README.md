# THE DIVINE 9 CARS

## Admin Control Room — quick start

Your Supabase project **hemender187's Project** (`rftxrwtluczjjubvctrz`) already has everything applied:
migrations `0001`–`0004`, storage buckets, and the `admin-users` + `delete-account` Edge Functions.

1. **Deploy the site** (Vercel: import the repo, framework *Vite*). Add the variables from `.env.example`
   (the URL and anon key in it are already your project's public values) and set `VITE_SITE_URL` to your live URL.
2. **Supabase → Authentication → URL Configuration:** set *Site URL* to your live URL and add
   `https://your-domain/**` to *Redirect URLs* (needed for password-reset and invite links).
3. **Create your account** on the site (Sign Up), confirm the email, then in **Supabase → SQL Editor** run:
   ```sql
   update public.profiles set role = 'super_admin' where email = 'you@example.com';
   ```
4. Go to **`/admin`** and sign in. Add other staff from **Settings → Team and roles**.

### Roles
| Role | Can do |
|---|---|
| Editor | Cars (add/edit/delete, prices, photos, status, sold), approvals, enquiries + notes, website content, parts, reports |
| Admin | Everything an editor can, plus customers (view, suspend, reset password, delete), price categories, site configuration |
| Super admin | Everything, plus staff roles and invitations |

Every rule is enforced in Postgres (RLS policies, triggers and role checks in SQL functions), so a modified browser cannot bypass it.
Suspending, deleting, password-reset emails and invitations run in the `admin-users` Edge Function, where the service key stays on the server.

### Admin sections
- **Dashboard**: total / active / pending / sold cars, customers, new enquiries, 12-month listing chart, recent activity (from the `activity_log` table, written by database triggers).
- **Cars**: search, filter (status, price category, brand, body, fuel, featured), sort, pagination; inline price edit; status change; feature on homepage; mark sold; delete with confirmation.
- **Add / edit car**: brand, model, variant, manufacturing and registration year, price, km, fuel, transmission, body, ownership, colour, location, registration city, description, seller and private details, status.
- **Photos**: preview before publishing, browser compression (max 1920 px), upload progress, main photo, reorder, view labels, delete. Stored in the `car-images` bucket.
- **Approvals**: customer listings arrive as *Pending*; approve to publish or reject with a reason the seller sees. Only *Live* (approved) cars are public.
- **Categories**: Normal ₹2–15 L, Luxury ₹15–50 L, Super Luxury above ₹50 L; editable ranges; shown on the homepage.
- **Customers**: search, filter, profile drawer with their listings and enquiries, suspend/reactivate, reset password, delete.
- **Enquiries**: car, parts and finance enquiries; New / Contacted / In progress / Closed; internal staff notes; call / WhatsApp / email links.
- **Website**: homepage headline, sub-heading, announcement bar, About text, scheduled homepage banners, featured cars, promotional sections, contact details, social links. Changes show on the public site immediately.
- **Settings**: your profile, password change, team and roles, site configuration, notification preferences.

### Not connected yet (labelled in the UI)
- **Notification emails**: preferences are saved in `app_settings`, but nothing is sent until an email service (e.g. Resend) is wired to a Supabase Edge Function or database webhook.
- **Supabase's built-in email** has a low hourly limit; set custom SMTP (Authentication → Emails) before relying on password-reset and invitation emails.
- Optional demo inventory is in `supabase/optional/seed_demo_data.sql`. It was **not** applied to your live database.

---

**Find Your Drive. Make Your Move.** — a used-car marketplace for India: buy, sell (customer self-listing with admin approval), valuation, finance, car parts and an admin console.

Stack: **React 18 + TypeScript + Vite + Tailwind CSS**, backend on **Supabase** (Postgres, Auth, Storage, Row Level Security, one Edge Function).

---

## 1. What works, and what needs configuration

| Area | Status |
|---|---|
| Browse, search, filters (brand, model, body, budget/price, year, km, fuel, transmission, ownership, city), sorting, pagination | Works. Runs on demo data until Supabase is connected. |
| Car detail page, gallery, enquiry form, seller phone reveal after enquiry, report listing | Works with Supabase. |
| Email/password sign-up, login, forgot/reset password | Works with Supabase Auth (email confirmation on by default). |
| Sell your car — 6-step wizard, draft autosave, photo upload with progress / remove / reorder / view labels, 8 MB & JPG/PNG/WebP limits | Works with Supabase. |
| Pending approval → admin approve/reject (with reason) → public | Works; enforced in the database. |
| Dashboard: My Listings (edit, pause, resume, mark sold, delete), Favourites, Enquiries (sent/received + status), Saved searches, Profile, Account settings | Works with Supabase. |
| Admin: stats, approvals, all listings, featured cars, users & roles, enquiries (car/parts/finance), parts CRUD, reports | Works; every action is re-checked by RLS/SQL. |
| Car valuation | **Indicative only** — a depreciation model on the price the car cost new. Labelled as such. No pricing API is connected. |
| EMI calculator + finance enquiry | Works. Loan approval is stated as subject to lender terms. |
| Car parts marketplace (search, filters, detail, enquiry list) | Works. Seeded products are **demo** and cannot be enquired about. No online payment. |
| Phone OTP (sign-in and seller verification) | **Needs an SMS provider** in Supabase (see §4). Until then the UI says so and lets sellers continue. |
| Delete account | Needs the `delete-account` Edge Function deployed (see §4). |
| Contact form | Opens the visitor's email app addressed to `VITE_BUSINESS_EMAIL` (no inbox service connected). |

Nothing pretends to work: without Supabase the site shows a "Preview mode" banner and disables every form that would need the backend.

---

## 2. Run locally

```bash
npm install
cp .env.example .env.local     # fill in after step 3
npm run dev                    # http://localhost:5173
```

Without `.env.local` the site runs in preview mode with 16 demo cars and 12 demo parts.

## 3. Connect Supabase

1. Create a project at [supabase.com](https://supabase.com) (region: Mumbai `ap-south-1` is closest for India).
2. **SQL Editor → New query**: paste and run `supabase/migrations/0001_schema.sql` through `0004_api_grants.sql` in order (optional demo data: `supabase/optional/seed_demo_data.sql`).
   - Creates all tables, enums, triggers, RLS policies, the `car-images` and `part-images` storage buckets and their policies.
   - Or with the CLI: `supabase link --project-ref <ref> && supabase db push`.
3. **Project Settings → API**: copy the Project URL and the **anon public** key into `.env.local`:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   VITE_SITE_URL=http://localhost:5173
   ```
   Never put the `service_role` key in any `VITE_` variable — those are bundled into the browser.
4. **Authentication → URL Configuration**: set *Site URL* to your domain and add `http://localhost:5173/**` and `https://your-domain/**` to *Redirect URLs* (needed for confirmation and password-reset links).
5. Sign up on the site, then make yourself admin in the SQL editor:
   ```sql
   update public.profiles set role = 'super_admin' where email = 'you@example.com';
   ```
   Sign out and back in; the **Admin panel** appears in the account menu.

## 4. Optional services

**Phone OTP (SMS).** Authentication → Providers → Phone → enable and choose an SMS provider (Twilio, MessageBird, Vonage or Textlocal). For India you also need DLT-registered templates with your provider. Once enabled:
- Login page → "Mobile OTP" tab signs users in with `signInWithOtp`.
- Sell step 5 → "Send OTP" verifies the seller's number (`updateUser({phone})` + `verifyOtp(type: 'phone_change')`), then `refresh_phone_verified()` marks the profile verified **only if Supabase Auth confirmed it**.

**Delete account.** `supabase functions deploy delete-account`. The function uses the service-role key that Supabase injects server-side; it removes the user's photos and deletes the auth user (cascading to their data).

**Email.** Supabase sends auth emails with a low default rate limit. For production set custom SMTP under Authentication → Emails.

## 5. Security model

All rules live in Postgres, so a modified client can't bypass them (verified against a local Postgres run of the migration):

- **Roles**: `profiles.role` is `user` or `admin`. A trigger stops non-admins changing their own role, email or `phone_verified`.
- **Listings**: the public sees only `approved` cars. A seller's insert is forced to `seller_id = auth.uid()`, `status = pending`, not featured, not demo. Owners can only move `approved → paused/sold`, `paused → approved/sold`, `rejected/draft → pending`. Editing the content of a live listing automatically sends it back to `pending`. Only admins approve, reject, feature or touch other people's listings.
- **Private details** (`car_private`: registration number, seller phone and email) are readable only by the owner and admins. Buyers get the seller's phone through `get_seller_contact()`, which returns it only if they have sent an enquiry on that car.
- **Photos**: stored at `car-images/<user-id>/<car-id>/…`; storage policies allow writes only inside your own folder. 8 MB max, JPEG/PNG/WebP only (enforced by the bucket too).
- **Enquiries**: anyone can send; visible to the sender, the car's seller and admins.
- **Validation**: the same rules are applied in the browser (`src/lib/validation.ts`, zod) and in the database (CHECK constraints and triggers).
- **Admin pages** are hidden in the UI *and* every admin query/RPC is refused by RLS for non-admins.

## 6. Deploy

Any static host works — the app is a single-page app talking directly to Supabase.

- **Vercel**: import the repo, framework *Vite*, add the `VITE_*` env vars, deploy. `vercel.json` handles SPA routing and security headers.
- **Netlify**: build `npm run build`, publish `dist`, add env vars. `public/_redirects` handles routing.
- After deploying, set `VITE_SITE_URL` to the live URL and add it to Supabase redirect URLs.

## 7. Managing listings day to day

1. Sellers submit → **Admin › Listing approvals** shows each car with photos, registration number and contact details.
2. **Approve** (goes live, appears in search) or write a reason and **Reject** (seller sees the reason and can *Edit & resubmit*).
3. **Admin › All listings**: feature/unfeature, pause, mark sold, edit or delete anything.
4. **Admin › Enquiries** (car, parts, finance) and **Reports** have status dropdowns to track follow-up.
5. **Admin › Car parts**: add real products (upload images to the `part-images` bucket and paste the public URL).

**Before launch, remove demo data:**
```sql
delete from public.cars where is_demo;
delete from public.car_parts where is_demo;
```
Also replace the placeholder testimonials (`src/pages/Home.tsx`), the `[…]` fields in About / legal pages (`src/pages/Static.tsx`, have the legal pages reviewed), social links in the footer, and optionally add a licensed hero photo at `public/images/hero.jpg`.

## 8. Integration points

| Need | Where |
|---|---|
| Live valuation API | Replace `estimate()` in `src/pages/Valuation.tsx`; call it from a Supabase Edge Function so the API key stays server-side. |
| Payments for parts | Add a checkout Edge Function (e.g. Razorpay) that creates orders server-side; the enquiry list in `AppContext` is the cart. |
| Lender integration | `finance_enquiries` table — forward new rows via a database webhook or Edge Function. |
| Enquiry notifications | Database webhook on `enquiries` insert → Edge Function → email/SMS/WhatsApp to the seller. |
| Spam protection | Add hCaptcha/Turnstile (Supabase Auth supports CAPTCHA natively) and rate-limit the enquiry insert via an Edge Function. |

## 9. Project structure

```
src/
  api/            cars.ts, storage.ts (upload with progress), misc.ts (favourites, enquiries, parts, admin)
  components/     ui.tsx (design-system components), Logo, layout/Layout.tsx (header, footer, guards),
                  cars/CarCard.tsx, cars/PhotoUploader.tsx
  context/        AuthContext (session + profile), AppContext (city, favourites, parts list, toasts)
  lib/            supabase.ts, constants.ts (brands, models, cities…), validation.ts, format.ts, types.ts, demoData.ts
  pages/          (admin/ = Control Room) Home, BuyCars, Brands, CarDetail, SellCar, Auth, Dashboard, Valuation, Finance, Parts, Admin, Static
supabase/
  migrations/     0001_schema.sql, 0002_categories.sql, 0003_admin_panel.sql, 0004_api_grants.sql
  functions/      delete-account/
tailwind.config.ts  design tokens (navy #14283F, gold #D5A84B, surfaces, radii, shadows)
```

Routes: `/`, `/cars`, `/cars/:id`, `/brands`, `/brands/:make`, `/body/:body`, `/budget/:budget`, `/sell`, `/sell/edit/:id`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/dashboard/*`, `/valuation`, `/finance`, `/parts`, `/parts/:id`, `/parts/enquiry`, `/admin/*`, `/about`, `/contact`, `/faqs`, `/terms`, `/privacy`, `/refund-policy`.
