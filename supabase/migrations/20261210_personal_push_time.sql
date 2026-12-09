begin;
alter table public.members add column if not exists push_time time not null default '21:00'
  check(push_time < time '24:00' and extract(second from push_time)=0);

create or replace function public.due_push_devices(p_at timestamptz default now())
returns table(endpoint text, keys jsonb, local_date date)
language sql stable set search_path=public as $$
  with clock as (select p_at at time zone 'Asia/Seoul' as local_now)
  select d.endpoint, d.keys, c.local_now::date
  from public.push_devices d join public.members m using(user_id) cross join clock c
  where c.local_now >= c.local_now::date + m.push_time
    and c.local_now < c.local_now::date + m.push_time + interval '10 minutes'
    and (d.delivery_date is distinct from c.local_now::date or
      (not d.delivered and d.claimed_at < p_at - interval '5 minutes'))
    and not exists (
      select 1 from public.ledger_state l where l.id=1 and
        l.data->'transactions' @> jsonb_build_array(jsonb_build_object('date',to_char(c.local_now,'YYYY-MM-DD')))
    )
$$;
revoke all on function public.due_push_devices(timestamptz) from public,anon,authenticated;
grant execute on function public.due_push_devices(timestamptz) to service_role;
commit;
