import { State, today, uid, addDays } from "./model";
const seeds: Record<string, string[]> = {
  담배값: ["담배"],
  음주: ["정기적 음주", "비정기적 음주 약속", "장 본 술"],
  간술: ["기준 미정"],
  "오직 밥": ["배달", "외식", "식재료 장보기", "커피", "군것질"],
  생활비: ["세탁", "관리비", "수도비", "전기세", "가스비", "필수 생활용품"],
  쇼핑: ["의류", "기타 쇼핑"],
  유흥: ["노래방", "떡/안마", "기타 유흥"],
  경비: ["버스비", "택시비", "기타 사업비"],
  자기관리비: ["눈썹문신", "헤어", "미용", "헬스장", "기타 운동"],
};
export function emptyState(): State {
  const categories = Object.entries(seeds).flatMap(([name, children], i) => [
    { id: `c${i}`, name, parentId: null, archived: false },
    ...children.map((name, j) => ({
      id: `c${i}-${j}`,
      name,
      parentId: `c${i}`,
      archived: false,
    })),
  ]);
  return {
    version: 1,
    categories,
    accounts: [
      {
        id: "shared",
        name: "공동 장부",
        openingBalance: null,
        openingDate: "2026-01-01",
      },
    ],
    transactions: [],
    tasks: [],
    settings: {
      reminderEnabled: { 이호섭: false, 박서윤: false },
      projectStart: null,
      projectEnd: null,
      alcoholRule: "",
      gansulRule: "",
    },
  };
}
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
