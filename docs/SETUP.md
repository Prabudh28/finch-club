# Going live with Supabase

Without these steps everything runs in offline demo mode. Each step is done once.

## 1. Create the Supabase project

Supabase dashboard > New project. Region: London (eu-west-2). Keep the database password in a password manager.

## 2. Add repository settings on GitHub

Settings > Secrets and variables > Actions.

| Kind     | Name                | Where to find it                                                                    | Secret?                          |
| -------- | ------------------- | ----------------------------------------------------------------------------------- | -------------------------------- |
| Secret   | `SUPABASE_DB_URL`   | Supabase > Connect > Session pooler connection string, with your password filled in | Yes, never share                 |
| Variable | `SUPABASE_URL`      | Optional: already defaulted in `deploy-site.yml`                                    | No, public                       |
| Variable | `SUPABASE_ANON_KEY` | Optional: the publishable key is already defaulted in `deploy-site.yml`             | No, public (safe because of RLS) |

## 3. Create the database

Actions > Deploy database > Run workflow, tick "Load the demo pub". This applies every migration and the fictional pub.
Later migrations deploy automatically when merged to main.

## 4. Email sign-in

Supabase > Authentication > URL Configuration: set Site URL to `https://prabudh28.github.io/finch-club/` and add
`https://prabudh28.github.io/finch-club/**` under Redirect URLs. Supabase's built-in email sends a sign-in link,
which brings the guest back to the same table page. The built-in sender is rate-limited (a few emails an hour), so for
real use add custom SMTP (for example Resend's free tier); its template can then include `{{ .Token }}` to send a
6-digit code as well. Phone codes need an SMS provider (Twilio) in Supabase Auth; then set `VITE_PHONE_SIGNIN=true`.

## 5. Make yourself the manager

Open the console and sign in once with your email, then run `supabase/bootstrap-manager.sql` in the
Supabase SQL editor with your email filled in.

## 6. Publish the site

GitHub Pages on a free plan needs a public repository. Settings > Pages > Source: GitHub Actions, then run
Actions > Deploy site once (every push to main redeploys after that). The site is at
https://prabudh28.github.io/finch-club/. The guest app is at `/guest/`, the console at `/admin/`. Print QR cards from
Tables and QR in the console.
