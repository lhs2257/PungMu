-- 기존 업무의 ID·기한·담당자·상태·메모를 보존하는 추가 필드 마이그레이션.
-- Supabase SQL Editor의 관리자 권한으로 실행. 반복 실행 시 추가 변경 없음.
begin;
create table if not exists public.migration_backups (
  name text primary key,
  previous_data jsonb not null,
  previous_revision integer not null,
  created_at timestamptz not null default now()
);
alter table public.migration_backups enable row level security;
revoke all on public.migration_backups from public,anon,authenticated;
grant all on public.migration_backups to service_role;
do $$
declare saved public.ledger_state;
normalized_tasks jsonb;
begin
  select * into saved from public.ledger_state where id=1 for update;
  if saved.data is null then return; end if;
  if jsonb_typeof(saved.data->'tasks') is distinct from 'array' then raise exception 'invalid_tasks'; end if;
  if not exists(select 1 from jsonb_array_elements(saved.data->'tasks') item where not (item ? 'type') or not (item ? 'parentId')) then return; end if;
  insert into public.migration_backups(name,previous_data,previous_revision)
  values('20261210_task_hierarchy',saved.data,saved.revision) on conflict do nothing;
  select coalesce(jsonb_agg(jsonb_build_object('type','task','parentId',null)||item order by ordinal),'[]'::jsonb)
    into normalized_tasks from jsonb_array_elements(saved.data->'tasks') with ordinality as tasks(item,ordinal);
  update public.ledger_state set data=jsonb_set(saved.data,'{tasks}',normalized_tasks),revision=revision+1,updated_at=now() where id=1;
end $$;
commit;
