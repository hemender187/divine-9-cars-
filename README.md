# THE DIVINE 9 CARS — divine9cars.com

Luxury car marketplace (buy / sell / new cars) with admin Control Room.

- `website/` — the full website source (React + Vite + Tailwind, Supabase backend). Latest version.
- `*.zip` — older backups from November 2026.

## Run / build on Windows
```
cd website
npm.cmd install
npm.cmd run build
```
Upload everything inside `website/dist` to Hostinger `public_html`.

`.env` (Supabase URL + public anon key) is not stored here — keep your own copy; see `website/.env.example`.
Never put the Android signing key (signing.keystore) in this repository.
