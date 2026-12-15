import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState } from "../src/lib/seed";
import { report, type Transaction } from "../src/lib/model";
import {
  withBudgetCategories,
  monthlyBudgets,
} from "../src/lib/monthly-budget";
import {
  ledgerEntries,
  cashTotals,
  monthWeeks,
  shiftMonth,
  emptyFilters,
  entryDate,
} from "../src/lib/ledger";

const month = "2026-12";
function example() {
  const state = withBudgetCategories(emptyState());
  const meal = {
    id: "meal",
    categoryId: "c3-2",
    name: "식재료",
    amount: 10000,
    scope: "household",
    owner: "공동",
    note: "채소",
    packs: null,
  } as const;
  const tobacco = {
    ...meal,
    id: "pack",
    categoryId: "c0-0",
    name: "담배",
    amount: 4800,
    owner: "이호섭",
    note: "",
  } as const;
  const t: Transaction = {
    id: "mixed",
    amount: 14800,
    verified: true,
    payer: "이호섭",
    merchant: "마트",
    kind: "expense",
    date: "2026-12-04",
    accountId: "shared",
    relatedId: null,
    note: "",
    createdAt: "2026-12-04T12:00:00Z",
    lines: [meal, tobacco],
  };
  state.transactions = [
    t,
    {
      ...t,
      id: "refund",
      date: "2026-12-07",
      kind: "refund",
      relatedId: t.id,
      lines: [{ ...meal, amount: 2000 }],
      amount: 2000,
    },
    {
      ...t,
      id: "in",
      kind: "deposit",
      amount: 10000,
      lines: [{ ...meal, categoryId: null }],
    },
    { ...t, id: "pending", verified: false },
    { ...t, id: "nov", date: "2026-11-30" },
  ];
  return state;
}

test("일요일 시작 · 윤년 · 6주 달력 · 연도 변경", () => {
  assert.equal(shiftMonth(month, 1), "2027-01");
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  assert.equal(monthWeeks("2026-02", []).length, 4);
  assert.equal(monthWeeks("2026-08", []).length, 6);
  const days = monthWeeks("2028-02", [])
    .flatMap((w) => w.cells)
    .filter(Boolean);
  assert.equal(days.length, 29);
  assert.equal(days.at(-1)?.date, "2028-02-29");
  assert.equal(entryDate("2026-02", "2026-12-15"), "2026-02-01");
  assert.equal(entryDate(month, "2026-12-15"), "2026-12-15");
});

test("달력의 일·주·월 합계와 통계 일치 · 환불은 입금 및 순지출 차감 · 미확인 제외", () => {
  const state = example();
  const entries = ledgerEntries(state, month, emptyFilters);
  const totals = cashTotals(entries);
  assert.deepEqual(totals, {
    incoming: 12000,
    outgoing: 14800,
    expense: 12800,
    unverified: 1,
  });
  const stats = report(state, "2026-12-01", "2026-12-31");
  assert.equal(totals.incoming, stats.inflow);
  assert.equal(totals.outgoing, stats.outflow);
  assert.equal(totals.expense, stats.expense);
  const weeks = monthWeeks(month, entries);
  assert.equal(weeks[0].cells[5]?.rows.length, 3);
  assert.equal(weeks[0].cells[5]?.outgoing, 14800);
  assert.equal(weeks[1].expense, -2000);
  for (const key of ["incoming", "outgoing", "expense", "unverified"] as const)
    assert.equal(
      weeks.reduce((n, w) => n + w[key], 0),
      totals[key],
    );
  const groups = monthlyBudgets(state, stats.rows);
  assert.equal(
    groups.reduce((sum, g) => sum + g.limit, 0),
    1600000,
  );
  assert.equal(
    groups.reduce((sum, g) => sum + g.spent, 0),
    totals.expense,
  );
});

test("혼합 결제에서 분류·귀속·품목 메모를 같은 품목에 적용하고 원거래 유지", () => {
  const state = example();
  const filters = {
    ...emptyFilters,
    category: "c3",
    kind: "spending",
    verification: "verified",
  };
  const rows = ledgerEntries(state, month, filters);
  assert.equal(cashTotals(rows).expense, 8000);
  assert.equal(rows.find((r) => r.transaction.id === "mixed")?.amount, 10000);
  assert.equal(state.transactions[0].amount, 14800);
  assert.equal(
    ledgerEntries(state, month, { ...filters, owner: "이호섭" }).length,
    0,
  );
  assert.equal(
    ledgerEntries(state, month, { ...filters, owner: "공동", query: "채소" })
      .length,
    2,
  );
  assert.equal(
    ledgerEntries(state, month, { ...filters, query: "담배" }).length,
    0,
  );
});

test("미분류 지출 선택 시 입금과 미확인 거래 제외", () => {
  const state = example();
  state.transactions[0].lines[0].categoryId = null;
  const rows = ledgerEntries(state, month, {
    ...emptyFilters,
    category: "uncategorized",
    kind: "spending",
    verification: "verified",
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].amount, 10000);
  assert.equal(
    report(state, "2026-12-01", "2026-12-31").categories["미분류"],
    10000,
  );
});

test("입출금 구분 7종과 순지출 기준 분리", () => {
  const state = example();
  const kinds = [
    "expense",
    "revenue",
    "refund",
    "salesRefund",
    "deposit",
    "withdrawal",
    "capital",
  ] as const;
  state.transactions = kinds.map((kind) => ({
    ...state.transactions[0],
    kind,
    id: kind,
  }));
  const totals = cashTotals(ledgerEntries(state, month, emptyFilters));
  assert.equal(totals.expense, 0);
  assert.equal(totals.incoming, 14800 * 4);
  assert.equal(totals.outgoing, 14800 * 3);
});
