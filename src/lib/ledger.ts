import {
  type State,
  type Transaction,
  type Line,
  flow,
  periodRange,
  rootCategory,
} from "./model";

export const emptyFilters = {
  query: "",
  category: "",
  owner: "",
  payer: "",
  verification: "",
  kind: "",
};
export type Filters = typeof emptyFilters;
export type Entry = { transaction: Transaction; lines: Line[]; amount: number };

export function ledgerEntries(
  state: State,
  month: string,
  filters: Filters,
): Entry[] {
  const { payer, owner, verification, category, kind } = filters;
  const query = filters.query.trim().toLocaleLowerCase();
  const entries: Entry[] = [];
  for (const t of state.transactions) {
    if (
      !t.date.startsWith(month + "-") ||
      (payer && t.payer !== payer) ||
      (verification && t.verified !== (verification === "verified")) ||
      (kind &&
        (kind === "spending"
          ? !["expense", "refund"].includes(t.kind)
          : kind !== t.kind))
    )
      continue;
    const matches = (text: string) => text.toLocaleLowerCase().includes(query);
    // Blank merchants are stored as the first item name. Keep item searches scoped to that line.
    const whole =
      !query ||
      (t.merchant !== t.lines[0].name && matches(t.merchant)) ||
      matches(t.note);
    const lines = t.lines.filter(
      (l) =>
        (!owner || owner === l.owner) &&
        (!category ||
          (category === "uncategorized"
            ? !l.categoryId
            : category === l.categoryId ||
              category === rootCategory(state.categories, l.categoryId)?.id)) &&
        (whole || matches(l.name) || matches(l.note)),
    );
    if (lines.length)
      entries.push({
        transaction: t,
        lines,
        amount: lines.reduce((n, l) => n + l.amount, 0),
      });
  }
  return entries.sort(
    (a, b) =>
      b.transaction.date.localeCompare(a.transaction.date) ||
      b.transaction.createdAt.localeCompare(a.transaction.createdAt),
  );
}

export function cashTotals(entries: Entry[]) {
  let incoming = 0,
    outgoing = 0,
    unverified = 0,
    expense = 0;
  for (const { transaction: t, amount } of entries) {
    if (!t.verified) {
      unverified++;
      continue;
    }
    if (flow(t) > 0) incoming += amount;
    else outgoing += amount;
    if (t.kind === "expense") expense += amount;
    if (t.kind === "refund") expense -= amount;
  }
  return { incoming, outgoing, unverified, expense };
}

export function shiftMonth(month: string, delta: number) {
  const d = new Date(month + "-01T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + delta);
  return d.toISOString().slice(0, 7);
}

export function monthWeeks(month: string, entries: Entry[]) {
  const [start, end] = periodRange(month + "-01", "monthly");
  const offset = new Date(start + "T00:00:00Z").getUTCDay();
  const last = Number(end.slice(-2));
  const days = new Map<string, Entry[]>();
  for (const entry of entries) {
    const date = entry.transaction.date;
    if (!days.has(date)) days.set(date, []);
    days.get(date)!.push(entry);
  }
  return Array.from({ length: Math.ceil((offset + last) / 7) }, (_, week) => {
    const cells = Array.from({ length: 7 }, (_, weekday) => {
      const day = week * 7 + weekday + 1 - offset;
      if (day < 1 || day > last) return null;
      const date = month + "-" + String(day).padStart(2, "0");
      const rows = days.get(date) ?? [];
      return { date, day, rows, ...cashTotals(rows) };
    });
    return { cells, ...cashTotals(cells.flatMap((cell) => cell?.rows ?? [])) };
  });
}

export function entryDate(month: string, today: string) {
  return today.startsWith(month + "-") ? today : month + "-01";
}
