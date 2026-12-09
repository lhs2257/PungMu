begin;
create table if not exists public.push_devices (
  endpoint text primary key,
  user_id uuid not null references public.members(user_id) on delete cascade,
  keys jsonb not null,
  delivery_date date,
  claimed_at timestamptz,
  delivered boolean not null default false
);
alter table public.push_devices enable row level security;
revoke all on public.push_devices from public, anon, authenticated;
grant select, insert, update, delete on public.push_devices to service_role;

create or replace function public.claim_push(p_endpoint text, p_date date)
returns boolean language sql set search_path = public as $$
  with claimed as (
    update public.push_devices set delivery_date=p_date, claimed_at=now(), delivered=false
    where endpoint=p_endpoint and (
      delivery_date is distinct from p_date
      or (not delivered and claimed_at < now() - interval '5 minutes')
    ) returning 1
  ) select exists(select 1 from claimed);
$$;
revoke all on function public.claim_push(text,date) from public, anon, authenticated;
grant execute on function public.claim_push(text,date) to service_role;
commit;
