import { State, today, uid, addDays } from "../src/lib/model";
import { emptyState } from "../src/lib/seed";

export function demoState(): State {
  const s = emptyState(),
    date = today();
  s.accounts[0].openingBalance = 200000;
  s.accounts[0].openingDate = date.slice(0, 7) + "-01";
  const entries = [
    ["동네식당", 18000, "c3-1", "박서윤"],
    ["편의점", 4800, "c0-0", "이호섭"],
    ["카페", 6000, "c3-3", "박서윤"],
    ["식재료 마트", 24000, "c3-2", "이호섭"],
    ["공동 세탁", 28800, "c4-0", "박서윤"],
    ["편의점", 14400, "c0-0", "이호섭"],
  ] as const;
  s.transactions = entries.map(([merchant, amount, categoryId, payer], i) => ({
    id: uid(),
    date,
    merchant,
    amount,
    payer,
    kind: "expense",
    accountId: "shared",
    verified: true,
    relatedId: null,
    note: "체험용 가상 거래",
    createdAt: new Date(Date.now() - i * 60000).toISOString(),
    lines: [
      {
        id: uid(),
        name: merchant,
        amount,
        categoryId,
        owner: categoryId === "c0-0" ? "이호섭" : "공동",
        scope: "household",
        note: "",
        packs: categoryId === "c0-0" ? amount / 4800 : null,
      },
    ],
  }));
  s.tasks = [
    {
      id: uid(),
      title: "견적 발송",
      type: "task",
      parentId: null,
      assignee: "이호섭",
      period: "daily",
      date,
      status: "todo",
      note: "체험용 가상 업무",
      completedAt: null,
    },
    {
      id: uid(),
      title: "샘플 사진 촬영",
      type: "task",
      parentId: null,
      assignee: "박서윤",
      period: "daily",
      date,
      status: "doing",
      note: "",
      completedAt: null,
    },
    {
      id: uid(),
      title: "영수증 정리",
      type: "task",
      parentId: null,
      assignee: "공동",
      period: "daily",
      date,
      status: "done",
      note: "",
      completedAt: new Date().toISOString(),
    },
    {
      id: uid(),
      title: "주간 판매 현황 정리",
      type: "task",
      parentId: null,
      assignee: "공동",
      period: "weekly",
      date: addDays(date, 1),
      status: "todo",
      note: "",
      completedAt: null,
    },
    {
      id: uid(),
      title: "월간 사업 결산",
      type: "task",
      parentId: null,
      assignee: "공동",
      period: "monthly",
      date: date.slice(0, 7) + "-28",
      status: "todo",
      note: "",
      completedAt: null,
    },
  ];
  return s;
}
