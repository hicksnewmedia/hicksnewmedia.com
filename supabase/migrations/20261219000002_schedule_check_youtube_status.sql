-- ═══════════════════════════════════════════════════════════════════════
-- 20261219000002_schedule_check_youtube_status.sql
-- ═══════════════════════════════════════════════════════════════════════
--
-- PURPOSE
-- Record the scheduled job 'check-youtube-status' in version control.
-- Every 5 minutes it POSTs to the check-youtube-status Edge Function, which
-- refreshes the live_status table. The site's live banner
-- (hnm-live-banner.js) reads that table.
--
-- HISTORY
-- The job was first created by hand in the database in May 2026, with the
-- service-role key written inline. That key was never committed to this
-- repo. On December 18, 2026 the job was changed, from the Command Center
-- chat, to read the key from Supabase Vault. This file matches the job as
-- it runs today; schedule, address and headers are unchanged.
--
-- THIS FILE HAS NOT BEEN RUN AGAINST PRODUCTION. The live job already has
-- this exact definition. Running it is safe (see IDEMPOTENCY) but is not
-- needed.
--
-- SECRETS
-- Reads the service-role key from Supabase Vault at run time. The vault
-- entry must exist BEFORE this migration runs:
--   • hnm_service_role_key → the project's service-role key
-- Never paste the key into this file, a script, a doc or a commit message.
-- See CLAUDE.md.
--
-- IDEMPOTENCY
-- Uses a named cron job ('check-youtube-status'), so re-running this
-- migration replaces the existing schedule rather than creating duplicates.
--
-- NOT IN THIS REPO
-- The check-youtube-status Edge Function's source is deployed in Supabase
-- but is not under supabase/functions here.
-- ═══════════════════════════════════════════════════════════════════════

-- Ensure required extensions
create extension if not exists pg_cron;
create extension if not exists pg_net;


-- Check YouTube live status every 5 minutes
select cron.schedule(
  'check-youtube-status',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := 'https://knttdoasnhqwkfzdgorm.supabase.co/functions/v1/check-youtube-status',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (
        select decrypted_secret
        from vault.decrypted_secrets
        where name = 'hnm_service_role_key'
      )
    )
  ) as request_id;
  $$
);
