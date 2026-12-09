-- Supabase SQL Editor에서 실행. 계정은 별도로 생성하고 setup-members.sql.example 참고.
begin;
create table if not exists public.members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  slot smallint not null unique check (slot in (1,2)),
  name text not null unique check ((slot=1 and name='이호섭') or (slot=2 and name='박서윤'))
);
create table if not exists public.ledger_state (
  id smallint primary key check(id=1),
  data jsonb,
  revision integer not null default 0 check(revision>=0),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  check(data is null or (jsonb_typeof(data)='object' and data->>'version'='1'))
);
insert into public.ledger_state(id) values(1) on conflict do nothing;
create table if not exists public.audit_events (
  revision integer primary key,
  actor uuid not null references auth.users(id),
  occurred_at timestamptz not null default now(),
  previous_data jsonb
);
create table if not exists public.reminder_deliveries (
  user_id uuid not null references public.members(user_id) on delete cascade,
  date date not null,
  status text not null check(status in ('sending','sent','failed')),
  updated_at timestamptz not null default now(),
  primary key(user_id,date)
);
alter table public.members enable row level security;
alter table public.ledger_state enable row level security;
alter table public.audit_events enable row level security;
alter table public.reminder_deliveries enable row level security;
drop policy if exists own_membership on public.members;
create policy own_membership on public.members for select to authenticated using (user_id=(select auth.uid()));
drop policy if exists family_read on public.ledger_state;
create policy family_read on public.ledger_state for select to authenticated using (exists(select 1 from public.members where user_id=(select auth.uid())));
drop policy if exists family_audit on public.audit_events;
create policy family_audit on public.audit_events for select to authenticated using (exists(select 1 from public.members where user_id=(select auth.uid())));
drop policy if exists own_deliveries on public.reminder_deliveries;
create policy own_deliveries on public.reminder_deliveries for select to authenticated using (user_id=(select auth.uid()));
revoke all on public.members,public.ledger_state,public.audit_events,public.reminder_deliveries from anon,authenticated;
grant select on public.members,public.ledger_state,public.audit_events,public.reminder_deliveries to authenticated;
grant all on public.members,public.ledger_state,public.audit_events,public.reminder_deliveries to service_role;

create or replace function public.save_ledger(p_data jsonb,p_revision integer,p_actor uuid) returns integer
language plpgsql security invoker set search_path=public,pg_temp as $$
declare current_row public.ledger_state;
begin
  if not exists(select 1 from public.members where user_id=p_actor) then raise exception 'membership_required'; end if;
  select * into current_row from public.ledger_state where id=1 for update;
  if current_row.revision<>p_revision then raise exception 'revision_conflict'; end if;
  if p_data is null or jsonb_typeof(p_data)<>'object' or p_data->>'version' is distinct from '1' then raise exception 'invalid_state'; end if;
  insert into public.audit_events(revision,actor,previous_data) values(p_revision+1,p_actor,current_row.data);
  update public.ledger_state set data=p_data,revision=p_revision+1,updated_at=now(),updated_by=p_actor where id=1;
  return p_revision+1;
end $$;
revoke all on function public.save_ledger(jsonb,integer,uuid) from public,anon,authenticated;
grant execute on function public.save_ledger(jsonb,integer,uuid) to service_role;

create or replace function public.claim_reminder(p_user uuid,p_date date) returns boolean
language plpgsql security invoker set search_path=public,pg_temp as $$
declare affected integer;
begin
  insert into public.reminder_deliveries(user_id,date,status) values(p_user,p_date,'sending')
  on conflict(user_id,date) do update set status='sending',updated_at=now()
  where reminder_deliveries.status='failed' or (reminder_deliveries.status='sending' and reminder_deliveries.updated_at<now()-interval '10 minutes');
  get diagnostics affected=row_count;
  return affected=1;
end $$;
revoke all on function public.claim_reminder(uuid,date) from public,anon,authenticated;
grant execute on function public.claim_reminder(uuid,date) to service_role;
commit;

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
