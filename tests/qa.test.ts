import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { emptyState } from "../src/lib/seed";
import { demoState } from "./sample-state";
import {
  Task,
  stateSchema,
  report,
  taskStats,
  today,
  periodRange,
} from "../src/lib/model";
import { parentCandidates, taskTree, taskPath } from "../src/lib/task-tree";
import { reportCharts } from "../src/lib/chart-data";
function hierarchy() {
  const base = demoState().tasks[0];
  return [
    {
      ...base,
      id: "epic",
      title: "사업 준비",
      type: "epic",
      parentId: null,
      period: "monthly",
    },
    {
      ...base,
      id: "task",
      title: "판매 준비",
      type: "task",
      parentId: "epic",
      period: "weekly",
    },
    {
      ...base,
      id: "subtask",
      title: "사진 촬영",
      type: "subtask",
      parentId: "task",
      period: "daily",
    },
  ] as Task[];
}
test("기존 업무는 ID·상태·기한·주기를 보존하고 태스크 기본값을 받는다", () => {
  const state = demoState();
  const original = structuredClone(state);
  const legacy = {
    ...state,
    tasks: state.tasks.map(({ type, parentId, ...task }) => task),
  };
  const parsed = stateSchema.parse(JSON.parse(JSON.stringify(legacy)));
  assert.deepEqual(parsed, original);
  assert.ok(
    parsed.tasks.every((t) => t.type === "task" && t.parentId === null),
  );
});
test("에픽·태스크·서브태스크는 각각 저장 가능하고 부모 후보는 바로 위 단계만 제공한다", () => {
  const state = emptyState();
  state.tasks = hierarchy();
  assert.equal(stateSchema.safeParse(state).success, true);
  assert.deepEqual(parentCandidates(state.tasks, "epic"), []);
  assert.deepEqual(
    parentCandidates(state.tasks, "task").map((t) => t.id),
    ["epic"],
  );
  assert.deepEqual(
    parentCandidates(state.tasks, "subtask").map((t) => t.id),
    ["task"],
  );
  assert.match(
    taskPath(state.tasks, state.tasks[2]),
    /에픽 · 사업 준비 > 태스크 · 판매 준비 > 서브태스크 · 사진 촬영/,
  );
});
test("잘못된 부모·순환·서브태스크의 부모 미지정·부모 삭제는 거절한다", () => {
  for (const patch of [
    { id: "epic", parentId: "task" },
    { id: "task", parentId: "subtask" },
    { id: "subtask", parentId: null },
    { id: "subtask", parentId: "epic" },
    { id: "task", parentId: "unknown" },
  ]) {
    const state = emptyState();
    state.tasks = hierarchy().map((t) =>
      t.id === patch.id ? { ...t, ...patch } : t,
    );
    assert.equal(stateSchema.safeParse(state).success, false);
  }
  const state = emptyState();
  state.tasks = hierarchy().filter((t) => t.id !== "epic");
  assert.equal(stateSchema.safeParse(state).success, false);
});
test("조회 조건 밖의 상위 업무는 계층 문맥으로 포함하고 통계에는 추가하지 않는다", () => {
  const tasks = hierarchy();
  tasks[0].date = "2026-12-01";
  tasks[1].date = "2026-12-02";
  const visible = [tasks[2]],
    tree = taskTree(tasks, visible);
  assert.deepEqual(
    tree.map((r) => [r.task.id, r.depth, r.context]),
    [
      ["epic", 0, true],
      ["task", 1, true],
      ["subtask", 2, false],
    ],
  );
  assert.equal(taskStats(tasks, today(), "daily").total, 1);
});
test("일주월 통계는 유형과 무관하게 기한·상태·담당자를 유지한다", () => {
  const tasks = hierarchy();
  tasks[2].status = "done";
  tasks[2].completedAt = new Date().toISOString();
  for (const period of ["daily", "weekly", "monthly"] as const) {
    const stats = taskStats(tasks, today(), period);
    assert.equal(stats.total, 3);
    assert.equal(stats.done, 1);
  }
  tasks[0].status = "cancelled";
  assert.equal(taskStats(tasks, today(), "monthly").total, 2);
});
test("차트의 분류·귀속 합계와 사업 수치는 기존 통계와 일치한다", () => {
  const state = demoState(),
    [start, end] = periodRange(today(), "monthly");
  state.transactions[0].lines[0].scope = "business";
  const expected = report(state, start, end),
    charts = reportCharts(state, start, end);
  assert.equal(
    charts.categories.reduce((n, d) => n + d.value, 0),
    expected.expense,
  );
  assert.equal(
    charts.owners.reduce((n, d) => n + d.value, 0),
    expected.expense,
  );
  assert.deepEqual(
    charts.business.map((d) => d.value),
    [expected.businessRevenue, expected.businessCost, expected.profit],
  );
  assert.equal(
    charts.taskStatuses.reduce((n, d) => n + d.value, 0),
    taskStats(state.tasks, start, "monthly").total,
  );
  assert.ok(charts.business.some((d) => d.value < 0));
});
test("금액 미확인 거래가 있으면 차트도 잠정 손익으로 표시한다", () => {
  const state = demoState(),
    [start, end] = periodRange(today(), "monthly");
  state.transactions[0].verified = false;
  const charts = reportCharts(state, start, end);
  assert.equal(charts.provisional, true);
  assert.equal(charts.totals.expense, 78000);
});
test("빈 기간의 차트는 거래·업무가 없는 상태를 반환한다", () => {
  const state = demoState(),
    charts = reportCharts(state, "2026-01-01", "2026-01-31");
  assert.equal(charts.hasExpense, false);
  assert.equal(charts.hasBusiness, false);
  assert.equal(charts.taskTotal, 0);
  assert.deepEqual(charts.categories, []);
});
test("PostgreSQL 마이그레이션은 기존 장부를 백업·보존하고 계층 저장 후 재조회된다", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      `create schema auth;create table auth.users(id uuid primary key);create role anon;create role authenticated;create role service_role bypassrls;create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema public,auth to service_role,authenticated;`,
    );
    await db.exec(
      await readFile(
        new URL("../supabase/schema.sql", import.meta.url),
        "utf8",
      ),
    );
    const user = "00000000-0000-0000-0000-000000000001";
    await db.exec(
      `insert into auth.users values('${user}');insert into public.members values('${user}',1,'이호섭');`,
    );
    const original = demoState(),
      legacy = {
        ...original,
        tasks: original.tasks.map(({ type, parentId, ...task }) => task),
      };
    await db.query("select public.save_ledger($1::jsonb,0,$2::uuid)", [
      JSON.stringify(legacy),
      user,
    ]);
    const migration = await readFile(
      new URL(
        "../supabase/migrations/20261210_task_hierarchy.sql",
        import.meta.url,
      ),
      "utf8",
    );
    await db.exec(migration);
    const { rows } = await db.query<{ data: unknown; revision: number }>(
      "select data,revision from public.ledger_state where id=1",
    );
    assert.equal(rows[0].revision, 2);
    assert.deepEqual(stateSchema.parse(rows[0].data), original);
    const backup = await db.query<{ previous_data: unknown }>(
      "select previous_data from public.migration_backups",
    );
    assert.deepEqual(backup.rows[0].previous_data, legacy);
    await db.exec(migration);
    assert.equal(
      (
        await db.query<{ revision: number }>(
          "select revision from public.ledger_state",
        )
      ).rows[0].revision,
      2,
    );
    const next = stateSchema.parse(rows[0].data);
    next.tasks.push(...hierarchy());
    await db.exec("set role service_role");
    await db.query("select public.save_ledger($1::jsonb,2,$2::uuid)", [
      JSON.stringify(next),
      user,
    ]);
    const reloaded = stateSchema.parse(
      (
        await db.query<{ data: unknown }>(
          "select data from public.ledger_state",
        )
      ).rows[0].data,
    );
    assert.deepEqual(reloaded, next);
    assert.equal(
      taskTree(reloaded.tasks, hierarchy()).filter((r) => r.depth === 2).length,
      1,
    );
    await db.exec("reset role;set role authenticated");
    await assert.rejects(db.query("select * from public.migration_backups"));
  } finally {
    await db.close();
  }
});
