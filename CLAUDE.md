# hicksnewmedia.com: rules for Claude

Read README.md for how the site is built and deployed. These are the standing rules.

## Secrets

- Secrets never go inline in a scheduled job. A pg_cron job, trigger or database
  function that needs a key reads it from the Supabase vault at run time:
  `select decrypted_secret from vault.decrypted_secrets where name = '<entry>'`.
  `supabase/migrations/20260511000002_schedule_update_videos.sql` is the pattern
  to copy (`hnm-update-videos-daily` reads `hnm_cron_secret` this way).
- The service-role key is stored in the vault as `hnm_service_role_key`. It never
  appears in a migration, script, doc, env example or commit message.
- The only key allowed in this repo is the Supabase anon key, which is public by
  design and is used by `index.html` and `hnm-live-banner.js`.
- Never ask James for a password or key, and never print one.

## Database (Supabase project `hicksnewmedia`)

- The `cc_*` tables, their functions and the `cc-*` scheduled jobs belong to
  Command Center. Do not change them from this repo.
- Do not move, export or email rows in `newsletter_subscribers` without James's
  explicit go-ahead.

## Working here

- Pull `main` before any edit.
- Claude writes every file, opens the pull request and merges it once James
  approves in chat. Say whether he should look at the deploy preview or the live site.
- `_redirects` takes precedence over `netlify.toml`.
- Do not change DNS.
