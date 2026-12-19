-- ════════════════════════════════════════════════════════════════════════
-- Migration: the newsletter hand-off is Digital Collective, not Substack
-- ════════════════════════════════════════════════════════════════════════
-- Since Dec 6, 2026 the newsletter is written and sent from
-- digitalcollective.media. Sign-ups on hicksnewmedia.com still land in
-- newsletter_subscribers first (Command Center counts them), then the site
-- forwards them to Digital Collective, which owns the list and emails the
-- confirm link.
--
-- This migration only corrects wording. It does not touch any row.
--   1. The "New Newsletter Subscriber" alert email said the reader would
--      get Substack's confirmation email.
--   2. The table comment said rows were forwarded to Substack.
--
-- The alert function is patched in place (one sentence swapped) rather than
-- re-created from the May migration file, so anything changed in the
-- database since then is kept exactly as it is.
--
-- The comments in 20260521000003 and 20260521000004 still describe the
-- Substack era. They are left as written: applied migrations are history.
-- ════════════════════════════════════════════════════════════════════════

do $migration$
declare
  def     text;
  old_txt constant text := 'They''ll receive Substack''s confirmation email separately.';
  new_txt constant text := 'Digital Collective emails them a confirm link from digitalcollective.media.';
begin
  select pg_get_functiondef('public.notify_new_subscriber()'::regprocedure) into def;

  if position(new_txt in def) > 0 then
    raise notice 'notify_new_subscriber already updated. Nothing to do.';
  elsif position(old_txt in def) = 0 then
    raise exception 'notify_new_subscriber does not contain the sentence this migration expects. Stopping without changes.';
  else
    execute replace(def, old_txt, new_txt);
  end if;
end
$migration$;

comment on table public.newsletter_subscribers is
  'Newsletter sign-ups captured on hicksnewmedia.com. Each one is then forwarded to Digital Collective (digitalcollective.media), which owns the list and sends the confirmation. Counted by Command Center.';
