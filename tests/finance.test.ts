import test from "node:test";
import assert from "node:assert/strict";
import { emptyState } from "../src/lib/seed";
import { monthlyBudgets, withBudgetCategories } from "../src/lib/monthly-budget";
import { demoState } from "./sample-state";
import {
  State,
  Transaction,
  report,
  balance,
  stateSchema,
  today,
  addDays,
  periodRange,
  taskStats,
} from "../src/lib/model";
const date = today();
function tx(patch: Partial<Transaction> = {}): Transaction {
  return {
    id: "tx-1",
    date,
    merchant: "검증용 가상 거래",
    kind: "expense",
    amount: 14800,
    payer: "이호섭",
    accountId: "shared",
    verified: true,
    relatedId: null,
    note: "",
    createdAt: new Date().toISOString(),
    lines: [
      {
        id: "line1",
        name: "담배",
        amount: 4800,
        categoryId: "c0-0",
        owner: "이호섭",
        scope: "household",
        note: "",
        packs: 1,
      },
      {
        id: "line2",
        name: "식재료",
        amount: 6000,
        categoryId: "c3-2",
        owner: "공동",
        scope: "household",
        note: "",
        packs: null,
      },
      {
        id: "line3",
        name: "장 본 술",
        amount: 4000,
        categoryId: "c1-2",
        owner: "미정",
        scope: "pending",
        note: "안분 미정",
        packs: null,
      },
    ],
    ...patch,
  };
}
function state(transactions: Transaction[] = [tx()]): State {
  const s = emptyState();
  s.accounts[0].openingDate = date;
  s.transactions = transactions;
  return s;
}
test("혼합 영수증의 지출은 한 번만 반영하고 미정 귀속을 보존한다", () => {
  const s = state();
  assert.equal(stateSchema.safeParse(s).success, true);
  const r = report(s, date, date);
  assert.equal(r.expense, 14800);
  assert.equal(r.categories["담배값"], 4800);
  assert.equal(r.owners["공동"], 6000);
  assert.equal(r.owners["미정"], 4000);
  assert.equal(r.pending, 4000);
  assert.equal(r.profit, 0);
});
test("품목 합계 불일치·음수·잘못된 날짜는 저장할 수 없다", () => {
  const s = state();
  s.transactions[0].amount = 15000;
  assert.equal(stateSchema.safeParse(s).success, false);
  s.transactions[0] = tx({ amount: -1 });
  assert.equal(stateSchema.safeParse(s).success, false);
  s.transactions[0] = tx({ date: "2026-02-30" });
  assert.equal(stateSchema.safeParse(s).success, false);
});
test("금액 미확인 거래는 지출과 잔액에서 제외한다", () => {
  const s = state([tx({ verified: false })]);
  s.accounts[0].openingBalance = 20000;
  assert.equal(report(s, date, date).expense, 0);
  assert.equal(balance(s, "shared", date), 20000);
});
test("기초 잔액 미정은 0원으로 바뀌지 않는다", () => {
  assert.equal(balance(state(), "shared", date), null);
  assert.equal(balance(state(), "missing", date), null);
});
test("초기 자금·기타 입출금은 현금 잔액에만 반영한다", () => {
  const t = tx();
  const s = state([
    t,
    {
      ...t,
      id: "capital",
      kind: "capital",
      amount: 20000,
      lines: [{ ...t.lines[0], amount: 20000 }],
    },
    {
      ...t,
      id: "revenue",
      kind: "revenue",
      amount: 9000,
      lines: [{ ...t.lines[0], amount: 9000, scope: "business" }],
    },
  ]);
  s.accounts[0].openingBalance = 0;
  const r = report(s, date, date);
  assert.equal(r.profit, 9000);
  assert.equal(r.businessCost, 0);
  assert.equal(balance(s, "shared", date), 14200);
});
test("사업 비용만 사업 손익에 반영한다", () => {
  const s = state();
  s.transactions[0].lines[1].scope = "business";
  assert.equal(report(s, date, date).profit, -6000);
});
test("부분 환불은 원래 분류로 차감되며 중복·과다 환불은 거절한다", () => {
  const original = tx(),
    refund = tx({
      id: "refund",
      kind: "refund",
      relatedId: original.id,
      amount: 2400,
      lines: [{ ...original.lines[0], amount: 2400 }],
    });
  const s = state([original, refund]);
  assert.equal(stateSchema.safeParse(s).success, true);
  const r = report(s, date, date);
  assert.equal(r.expense, 12400);
  assert.equal(r.categories["담배값"], 2400);
  s.transactions.push({
    ...refund,
    id: "refund2",
    amount: 2500,
    lines: [{ ...original.lines[0], amount: 2500 }],
  });
  assert.equal(stateSchema.safeParse(s).success, false);
});
test("원래 거래와 다른 귀속의 환불 또는 원래 거래 삭제는 거절한다", () => {
  const original = tx(),
    refund = tx({
      id: "refund",
      kind: "refund",
      relatedId: original.id,
      amount: 4800,
      lines: [{ ...original.lines[0], owner: "박서윤" }],
    });
  assert.equal(stateSchema.safeParse(state([original, refund])).success, false);
  assert.equal(stateSchema.safeParse(state([refund])).success, false);
});
test("다른 계좌·없는 분류·중복 식별자는 거절한다", () => {
  assert.equal(
    stateSchema.safeParse(state([tx({ accountId: "other" })])).success,
    false,
  );
  const s = state();
  s.transactions[0].lines[0].categoryId = "missing";
  assert.equal(stateSchema.safeParse(s).success, false);
  assert.equal(stateSchema.safeParse(state([tx(), tx()])).success, false);
});
test("월말·윤년·주간 월요일 경계를 계산한다", () => {
  assert.deepEqual(periodRange("2024-02-29", "monthly"), [
    "2024-02-01",
    "2024-02-29",
  ]);
  assert.deepEqual(periodRange("2026-12-13", "weekly"), [
    "2026-12-07",
    "2026-12-13",
  ]);
  assert.deepEqual(periodRange("2026-12-31", "weekly"), [
    "2026-12-28",
    "2027-01-03",
  ]);
});
test("취소를 제외하고 공동 할 일은 한 건으로 계산한다", () => {
  const tasks = demoState().tasks;
  const base = { ...tasks[0], date, assignee: "공동" as const };
  const rows = [
    {
      ...base,
      id: "a",
      status: "done" as const,
      completedAt: new Date().toISOString(),
    },
    { ...base, id: "b" },
    { ...base, id: "c", status: "cancelled" as const },
  ];
  const r = taskStats(rows, date, "daily");
  assert.equal(r.total, 2);
  assert.equal(r.done, 1);
  assert.equal(r.percent, 50);
  assert.equal(taskStats([], date, "daily").percent, 0);
});
test("프로젝트는 2026년 안의 21일만 허용한다", () => {
  const s = emptyState();
  s.settings.projectStart = "2026-12-11";
  s.settings.projectEnd = "2026-12-31";
  assert.equal(stateSchema.safeParse(s).success, true);
  s.settings.projectEnd = "2027-01-01";
  assert.equal(stateSchema.safeParse(s).success, false);
  s.settings.projectEnd = "2026-12-30";
  assert.equal(stateSchema.safeParse(s).success, false);
});
test("미래 날짜의 실제 금액 확인은 거절하고 예정 기록만 허용한다", () => {
  const t = tx({ date: addDays(date, 1) });
  assert.equal(stateSchema.safeParse(state([t])).success, false);
  t.verified = false;
  assert.equal(stateSchema.safeParse(state([t])).success, true);
});
test("체험 데이터는 실제 새 장부에 포함되지 않는다", () => {
  assert.ok(demoState().transactions.length > 0);
  assert.equal(emptyState().transactions.length, 0);
  assert.equal(emptyState().tasks.length, 0);
  assert.equal(emptyState().accounts[0].openingBalance, null);
  assert.equal(stateSchema.safeParse(demoState()).success, true);
});

test("월 예산은 품목 단위로 지출과 환불을 합산하고 사업비를 제외한다", () => {
  const state = withBudgetCategories(emptyState());
  assert.equal(withBudgetCategories(state), state);
  const rent = state.categories.find(category => category.name === "월세");
  assert.ok(rent);
  const expense = tx();
  const [tobacco, food] = expense.lines;
  expense.lines = [
    tobacco,
    food,
    { ...food, categoryId: rent.id, amount: 250_000 },
    { ...food, categoryId: rent.id, amount: 30_000, scope: "business" },
  ];
  const refund = tx({ kind: "refund", lines: [{ ...food, amount: 500 }] });
  const [living, meals, cigarettes] = monthlyBudgets(state, [expense, refund]);
  assert.equal(living.limit, 400_000);
  assert.equal(living.perPerson, 200_000);
  assert.equal(living.items.find(item => item.label === "가스")?.limit, 30_000);
  assert.equal(living.reserve, 10_000);
  assert.equal(living.spent, 250_000);
  assert.equal(living.items[0].spent, 250_000);
  assert.equal(meals.limit, 1_000_000);
  assert.equal(meals.items[0].spent, 5_500);
  assert.equal(cigarettes.spent, 4_800);
});

test("기존 장보기·커피·외식·배달 품목을 예산과 같은 분류에 연결한다", () => {
  const state = emptyState();
  const original = tx({ id: "grocery", amount: 18_000 });
  const line = original.lines[1];
  original.lines = [
    { ...line, amount: 8_000, categoryId: "c3-2" },
    { ...line, id: "coffee", amount: 2_000, categoryId: "c3-3" },
    { ...line, id: "restaurant", amount: 5_000, categoryId: "c3-1" },
    { ...line, id: "delivery", amount: 3_000, categoryId: "c3-0" },
  ];
  const refund = tx({
    id: "coffee-refund",
    relatedId: original.id,
    kind: "refund",
    amount: 500,
    lines: [{ ...original.lines[1], amount: 500 }],
  });
  state.transactions = [original, refund];
  const aligned = withBudgetCategories(state);
  assert.equal(withBudgetCategories(aligned), aligned);
  assert.ok(stateSchema.safeParse(aligned).success);
  const food = aligned.categories.find(category => category.name === "식비" && !category.parentId);
  assert.ok(food);
  assert.deepEqual(
    aligned.categories.filter(category => category.parentId === food.id).map(category => category.name).sort(),
    ["식비·장보기", "외식비", "배달"].sort(),
  );
  const meals = monthlyBudgets(aligned, aligned.transactions)[1];
  assert.deepEqual(meals.items.map(item => [item.label, item.limit, item.spent]), [
    ["식비·장보기", 600_000, 9_500],
    ["외식비", 300_000, 5_000],
    ["배달", 100_000, 3_000],
  ]);
  assert.equal(meals.spent, 17_500);
});
