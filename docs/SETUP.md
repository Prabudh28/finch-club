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
| Variable | `PAGES_ENABLED`     | Set to `true` once GitHub Pages is on                                               | No                               |

## 3. Create the database

Actions > Deploy database > Run workflow, tick "Load the demo pub". This applies every migration and the fictional pub.
Later migrations deploy automatically when merged to main.

## 4. Turn on 6-digit email codes

Supabase > Authentication > Emails > "Magic Link" template: include `{{ .Token }}` so guests receive a code
rather than only a link. Under URL Configuration, add the site address. Phone codes need an SMS provider
(Twilio) in Supabase Auth; then set the variable `VITE_PHONE_SIGNIN=true` in the deploy workflow.

## 5. Make yourself the manager

Open the console and sign in once with your email, then run `supabase/bootstrap-manager.sql` in the
Supabase SQL editor with your email filled in.

## 6. Publish the site

GitHub Pages on a free plan needs a public repository. Settings > Pages > Source: GitHub Actions, then set
`PAGES_ENABLED=true`. The guest app is at `/guest/`, the console at `/admin/`. Print QR cards from
Tables and QR in the console.
