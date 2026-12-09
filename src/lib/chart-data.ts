import { State, STATUSES, report, taskStats } from "./model";
export type ChartDatum = { label: string; value: number };
export function reportCharts(state: State, start: string, end: string) {
  const totals = report(state, start, end);
  const tasks = taskStats(state.tasks, start, "monthly");
  return {
    totals,
    provisional:
      totals.pending > 0 ||
      state.transactions.some(
        (t) => !t.verified && t.date >= start && t.date <= end,
      ),
    categories: Object.entries(totals.categories)
      .sort((a, b) => b[1] - a[1])
      .map(([label, value]) => ({ label, value })),
    business: [
      { label: "사업 매출", value: totals.businessRevenue },
      { label: "사업 비용", value: totals.businessCost },
      { label: "사업 손익", value: totals.profit },
    ],
    owners: Object.entries(totals.owners).map(([label, value]) => ({
      label,
      value,
    })),
    taskStatuses: Object.entries(STATUSES)
      .filter(([key]) => key !== "cancelled")
      .map(([key, label]) => ({
        label,
        value: tasks.rows.filter((t) => t.status === key).length,
      })),
    taskTotal: tasks.total,
    hasExpense: totals.rows.some(
      (t) => t.kind === "expense" || t.kind === "refund",
    ),
    hasBusiness: totals.rows.some(
      (t) =>
        ["expense", "refund", "revenue", "salesRefund"].includes(t.kind) &&
        t.lines.some((l) => l.scope === "business"),
    ),
  };
}
