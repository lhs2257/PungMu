-- Production setup. Store the Vercel PUSH_SCHEDULER_SECRET in Vault as pungmu_push_scheduler before running.
begin;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
select cron.schedule('pungmu-personal-push', '* * * * *', $job$
  select net.http_get(
    url := 'https://pungmu-sandy.vercel.app/api/push/dispatch',
    headers := jsonb_build_object('Authorization','Bearer ' || (
      select decrypted_secret from vault.decrypted_secrets where name='pungmu_push_scheduler'
    )), timeout_milliseconds := 20000
  ) where exists(select 1 from public.due_push_devices());
$job$);
commit;
