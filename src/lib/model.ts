import { z } from "zod";
z.config(z.locales.ko());

export const PEOPLE = ["이호섭", "박서윤"] as const;
export const OWNERS = [...PEOPLE, "공동", "미정"] as const;
export const KINDS = {
  expense: "지출",
  revenue: "매출",
  capital: "초기 자금",
  deposit: "기타 입금",
  withdrawal: "기타 출금",
  refund: "지출 환불",
  salesRefund: "매출 환불",
} as const;
export const STATUSES = {
  todo: "예정",
  doing: "진행 중",
  blocked: "보류",
  done: "완료",
  cancelled: "취소",
} as const;
export const PERIODS = {
  daily: "일간",
  weekly: "주간",
  monthly: "월간",
} as const;
export const TASK_TYPES = {
  epic: "에픽",
  task: "태스크",
  subtask: "서브태스크",
} as const;
const id = z.string().min(1).max(80);
const text = z.string().trim().min(1).max(120);
const money = z.number().int().min(0).max(1_000_000_000_000);
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (s) =>
      !Number.isNaN(Date.parse(s)) &&
      new Date(s).toISOString().slice(0, 10) === s,
    "날짜를 확인해 주세요.",
  );
export const categorySchema = z.object({
  id,
  name: text,
  parentId: id.nullable(),
  archived: z.boolean(),
});
export const lineSchema = z.object({
  id,
  name: text,
  amount: money,
  categoryId: id.nullable(),
  owner: z.enum(OWNERS),
  scope: z.enum(["household", "business", "pending"]),
  note: z.string().max(500),
  packs: z.number().min(0).max(10000).nullable(),
});
export const transactionSchema = z.object({
  id,
  date: day,
  merchant: text,
  kind: z.enum(
    Object.keys(KINDS) as [keyof typeof KINDS, ...(keyof typeof KINDS)[]],
  ),
  amount: money.refine((n) => n > 0, "금액은 1원 이상이어야 합니다."),
  payer: z.enum(PEOPLE),
  accountId: id,
  verified: z.boolean(),
  relatedId: id.nullable(),
  lines: z.array(lineSchema).min(1).max(100),
  note: z.string().max(1000),
  createdAt: z.string().datetime(),
});
export const taskSchema = z.object({
  id,
  type: z.enum(["epic", "task", "subtask"]).default("task"),
  parentId: id.nullable().default(null),
  title: text,
  assignee: z.enum([...PEOPLE, "공동"]),
  period: z.enum(["daily", "weekly", "monthly"]),
  date: day,
  status: z.enum(
    Object.keys(STATUSES) as [
      keyof typeof STATUSES,
      ...(keyof typeof STATUSES)[],
    ],
  ),
  note: z.string().max(1000),
  completedAt: z.string().datetime().nullable(),
});
export const stateSchema = z
  .object({
    version: z.literal(1),
    categories: z.array(categorySchema).max(300),
    accounts: z
      .array(
        z.object({
          id,
          name: text,
          openingBalance: money.nullable(),
          openingDate: day,
        }),
      )
      .min(1)
      .max(30),
    transactions: z.array(transactionSchema).max(10000),
    tasks: z.array(taskSchema).max(10000),
    settings: z.object({
      reminderEnabled: z.record(z.enum(PEOPLE), z.boolean()),
      projectStart: day.nullable(),
      projectEnd: day.nullable(),
      alcoholRule: z.string().max(1000),
      gansulRule: z.string().max(1000),
    }),
  })
  .superRefine((s, ctx) => {
    const issue = (message: string) =>
      ctx.addIssue({ code: "custom", message });
    if (
      s.transactions.reduce((sum, t) => sum + t.amount, 0) >
      Number.MAX_SAFE_INTEGER - 1_000_000_000_000
    )
      issue("장부의 금액 합계가 계산 가능한 범위를 초과했습니다.");
    for (const [label, items] of [
      ["분류", s.categories],
      ["계좌", s.accounts],
      ["거래", s.transactions],
      ["할 일", s.tasks],
    ] as const) {
      if (new Set(items.map((x) => x.id)).size !== items.length)
        issue(`${label} 식별자가 중복되었습니다.`);
    }
    const cats = new Map(s.categories.map((c) => [c.id, c]));
    const accounts = new Set(s.accounts.map((a) => a.id));
    for (const c of s.categories) {
      if (
        c.parentId &&
        (!cats.has(c.parentId) || cats.get(c.parentId)?.parentId !== null)
      )
        issue("소분류는 대분류에 속해야 합니다.");
    }
    for (const t of s.transactions) {
      if (t.verified && t.date > today())
        issue("미래 날짜의 거래는 금액 미확인 상태로 기록해 주세요.");
      if (!accounts.has(t.accountId)) issue("계좌를 확인해 주세요.");
      if (t.amount !== t.lines.reduce((sum, l) => sum + l.amount, 0))
        issue("품목별 금액 합계가 결제 금액과 일치해야 합니다.");
      if (new Set(t.lines.map((l) => l.id)).size !== t.lines.length)
        issue("품목 식별자가 중복되었습니다.");
      for (const l of t.lines) {
        if (l.categoryId && !cats.has(l.categoryId))
          issue("분류를 확인해 주세요.");
      }
      if (t.kind === "refund" || t.kind === "salesRefund") {
        const original = s.transactions.find((o) => o.id === t.relatedId);
        const expected = t.kind === "refund" ? "expense" : "revenue";
        if (!original || original.kind !== expected || original.id === t.id)
          issue("환불은 원래 거래와 연결해야 합니다.");
        else {
          if (t.date < original.date)
            issue("환불일은 원래 거래일 이후여야 합니다.");
          const total = s.transactions
            .filter((r) => r.relatedId === original.id && r.kind === t.kind)
            .reduce((sum, r) => sum + r.amount, 0);
          if (total > original.amount)
            issue("환불 합계는 원래 거래 금액을 초과할 수 없습니다.");
          if (t.verified && !original.verified)
            issue("원래 거래 금액을 확인한 뒤 환불 금액을 확인해 주세요.");
          const key = (l: (typeof t.lines)[number]) =>
            JSON.stringify([l.categoryId, l.owner, l.scope]);
          const originalGroups = new Map<string, number>();
          for (const l of original.lines)
            originalGroups.set(
              key(l),
              (originalGroups.get(key(l)) ?? 0) + l.amount,
            );
          const refundedGroups = new Map<string, number>();
          for (const r of s.transactions.filter(
            (r) => r.relatedId === original.id && r.kind === t.kind,
          ))
            for (const l of r.lines)
              refundedGroups.set(
                key(l),
                (refundedGroups.get(key(l)) ?? 0) + l.amount,
              );
          for (const [group, amount] of refundedGroups)
            if (amount > (originalGroups.get(group) ?? 0))
              issue(
                "환불 품목의 분류·귀속·용도와 금액은 원래 거래 범위 안이어야 합니다.",
              );
        }
      } else if (t.relatedId !== null)
        issue("환불 이외의 거래에는 원래 거래 연결을 사용할 수 없습니다.");
      const account = s.accounts.find((a) => a.id === t.accountId);
      if (account && t.date < account.openingDate)
        issue("거래일은 계좌의 기초 잔액 기준일 이후여야 합니다.");
    }
    const tasksById = new Map(s.tasks.map((task) => [task.id, task]));
    for (const task of s.tasks) {
      if ((task.status === "done") !== (task.completedAt !== null))
        issue("할 일의 완료 시점을 확인해 주세요.");
      const parent = task.parentId ? tasksById.get(task.parentId) : undefined;
      if (task.type === "epic" && task.parentId !== null)
        issue("에픽에는 상위 업무를 지정할 수 없습니다.");
      if (task.type === "subtask" && !task.parentId)
        issue("서브태스크의 상위 태스크를 지정해 주세요.");
      if (
        task.parentId &&
        (!parent ||
          parent.id === task.id ||
          parent.type !== (task.type === "subtask" ? "task" : "epic"))
      )
        issue(
          "업무 계층은 에픽 > 태스크 > 서브태스크 순서여야 합니다. 하위 업무가 있는 부모는 먼저 연결을 정리해 주세요.",
        );
    }
    const { projectStart: start, projectEnd: end } = s.settings;
    if ((start === null) !== (end === null))
      issue("프로젝트 시작일과 종료일을 함께 입력해 주세요.");
    if (
      start &&
      end &&
      (end < start ||
        Math.round((Date.parse(end) - Date.parse(start)) / 86400000) !== 20 ||
        start < "2026-01-01" ||
        end > "2026-12-31")
    )
      issue("프로젝트 기간은 2026년 안의 연속된 21일이어야 합니다.");
  });
export type State = z.infer<typeof stateSchema>;
export type Transaction = z.infer<typeof transactionSchema>;
export type Line = z.infer<typeof lineSchema>;
export type Task = z.infer<typeof taskSchema>;
export type Category = z.infer<typeof categorySchema>;
export type Person = (typeof PEOPLE)[number];
export function uid() {
  return crypto.randomUUID();
}
export function today(now = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
export function addDays(date: string, n: number) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function periodRange(
  date: string,
  period: Task["period"],
): [string, string] {
  if (period === "monthly")
    return [
      date.slice(0, 7) + "-01",
      addDays(
        date.slice(0, 7) + "-01",
        new Date(
          Number(date.slice(0, 4)),
          Number(date.slice(5, 7)),
          0,
        ).getDate() - 1,
      ),
    ];
  if (period === "weekly") {
    const start = addDays(
      date,
      -((new Date(date + "T00:00:00Z").getUTCDay() + 6) % 7),
    );
    return [start, addDays(start, 6)];
  }
  return [date, date];
}
export function categoryPath(categories: Category[], id: string | null) {
  const c = categories.find((x) => x.id === id);
  if (!c) return "미분류";
  const p = categories.find((x) => x.id === c.parentId);
  return p && p.name !== c.name && !c.name.startsWith(p.name + "·")
    ? `${p.name} · ${c.name}`
    : c.name;
}
export function rootCategory(categories: Category[], id: string | null) {
  const c = categories.find((x) => x.id === id);
  return c?.parentId ? categories.find((x) => x.id === c.parentId) : c;
}
export function flow(t: Transaction) {
  return ["expense", "withdrawal", "salesRefund"].includes(t.kind)
    ? -t.amount
    : t.amount;
}
export function report(s: State, start: string, end: string) {
  const rows = s.transactions.filter(
    (t) => t.verified && t.date >= start && t.date <= end,
  );
  let expense = 0,
    revenue = 0,
    businessCost = 0,
    businessRevenue = 0,
    pending = 0;
  const categories: Record<string, number> = Object.create(null);
  const owners: Record<string, number> = {
    이호섭: 0,
    박서윤: 0,
    공동: 0,
    미정: 0,
  };
  for (const t of rows) {
    if (t.kind === "expense" || t.kind === "refund") {
      const sign = t.kind === "expense" ? 1 : -1;
      expense += sign * t.amount;
      for (const l of t.lines) {
        const key = rootCategory(s.categories, l.categoryId)?.name ?? "미분류";
        categories[key] = (categories[key] ?? 0) + sign * l.amount;
        owners[l.owner] += sign * l.amount;
      }
    }
    if (t.kind === "revenue" || t.kind === "salesRefund")
      revenue += (t.kind === "revenue" ? 1 : -1) * t.amount;
    for (const l of t.lines) {
      if (
        l.scope === "pending" &&
        ["expense", "revenue", "refund", "salesRefund"].includes(t.kind)
      )
        pending += l.amount;
      if (l.scope === "business") {
        if (t.kind === "expense") businessCost += l.amount;
        if (t.kind === "refund") businessCost -= l.amount;
        if (t.kind === "revenue") businessRevenue += l.amount;
        if (t.kind === "salesRefund") businessRevenue -= l.amount;
      }
    }
  }
  return {
    rows,
    expense,
    revenue,
    businessCost,
    businessRevenue,
    profit: businessRevenue - businessCost,
    pending,
    categories,
    owners,
    inflow: rows.filter((t) => flow(t) > 0).reduce((n, t) => n + t.amount, 0),
    outflow: rows.filter((t) => flow(t) < 0).reduce((n, t) => n + t.amount, 0),
  };
}
export function balance(s: State, accountId: string, date: string) {
  const a = s.accounts.find((a) => a.id === accountId);
  return !a || a.openingBalance === null || date < a.openingDate
    ? null
    : a.openingBalance +
        s.transactions
          .filter(
            (t) =>
              t.verified &&
              t.accountId === accountId &&
              t.date >= a.openingDate &&
              t.date <= date,
          )
          .reduce((n, t) => n + flow(t), 0);
}
export function taskStats(
  tasks: Task[],
  date: string,
  period: Task["period"],
  assignee = "전체",
) {
  const [start, end] = periodRange(date, period);
  const rows = tasks.filter(
    (t) =>
      t.date >= start &&
      t.date <= end &&
      t.status !== "cancelled" &&
      (assignee === "전체" || t.assignee === assignee),
  );
  const done = rows.filter((t) => t.status === "done").length;
  return {
    rows,
    done,
    total: rows.length,
    percent: rows.length ? Math.round((done / rows.length) * 100) : 0,
  };
}
