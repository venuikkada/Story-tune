-- =====================================================================
-- StoryTune – daily privacy clean-up job
-- Run this ONCE in the Supabase SQL editor AFTER deploying the functions.
-- 1. Database -> Extensions: turn on "pg_cron" and "pg_net".
-- 2. Replace YOUR-PROJECT-REF and YOUR-CRON-SECRET below
--    (CRON_SECRET must match the secret you set for the functions).
-- Runs every day at 3:00 AM India time (21:30 UTC).
-- =====================================================================

select cron.schedule(
  'storytune-daily-cleanup',
  '30 21 * * *',
  $$
  select net.http_post(
    url := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/cleanup',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', 'YOUR-CRON-SECRET'
    ),
    body := '{}'::jsonb
  );
  $$
);

-- To stop it later:  select cron.unschedule('storytune-daily-cleanup');
