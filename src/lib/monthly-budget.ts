import { type Category, type State, rootCategory } from "./model";

const livingItems = [
  { label: "월세", limit: 250_000, names: ["월세", "임대료"] },
  { label: "수도", limit: 30_000, names: ["수도", "수도비", "수도요금"] },
  {
    label: "인터넷",
    limit: 40_000,
    names: ["인터넷", "인터넷 요금", "인터넷비"],
  },
  { label: "관리비", limit: 10_000, names: ["관리", "관리비"] },
  { label: "전기", limit: 30_000, names: ["전기", "전기세", "전기요금"] },
  { label: "가스", limit: 30_000, names: ["가스", "가스비", "가스요금"] },
];

const budgetGroups = [
  {
    label: "생활비",
    roots: ["생활비"],
    limit: 400_000,
    perPerson: 200_000,
    items: livingItems,
  },
  {
    label: "식비",
    roots: ["오직 밥", "식비"],
    limit: 1_000_000,
    perPerson: 500_000,
    items: [
      {
        label: "식비",
        limit: 600_000,
        names: ["식재료 장보기", "식재료", "장보기", "커피", "군것질"],
      },
      { label: "외식비", limit: 300_000, names: ["외식", "외식비"] },
      { label: "배달", limit: 100_000, names: ["배달", "배달비"] },
    ],
  },
  {
    label: "담배",
    roots: ["담배", "담배값"],
    limit: 200_000,
    perPerson: 100_000,
    items: [],
  },
];

export function monthlyBudgets(state: State, rows: State["transactions"]) {
  return budgetGroups.map((group) => {
    const items = group.items.map((item) => ({ ...item, spent: 0 }));
    let spent = 0;
    let other = 0;
    for (const tx of rows) {
      if (tx.kind !== "expense" && tx.kind !== "refund") continue;
      const sign = tx.kind === "expense" ? 1 : -1;
      for (const line of tx.lines) {
        const root = rootCategory(state.categories, line.categoryId);
        if (
          !root ||
          !group.roots.includes(root.name) ||
          line.scope === "business"
        )
          continue;
        const amount = sign * line.amount;
        spent += amount;
        const category = state.categories.find((c) => c.id === line.categoryId);
        const item = items.find(
          (entry) => category && entry.names.includes(category.name),
        );
        if (item) item.spent += amount;
        else other += amount;
      }
    }
    const reserve = items.length
      ? group.limit - items.reduce((sum, item) => sum + item.limit, 0)
      : 0;
    return { ...group, items, spent, other, reserve };
  });
}

export function withBudgetCategories(state: State): State {
  const living = state.categories.find(
    (c) => c.name === "생활비" && !c.parentId,
  );
  if (!living || state.categories.length >= 300) return state;
  const defaults: Category[] = [];
  for (const [index, item] of livingItems.entries()) {
    if (
      state.categories.some(
        (c) => c.parentId === living.id && item.names.includes(c.name),
      )
    )
      continue;
    const id = `living-budget-${index}`;
    if (state.categories.some((c) => c.id === id)) continue;
    defaults.push({
      id,
      name: item.label,
      parentId: living.id,
      archived: false,
    });
  }
  return defaults.length
    ? {
        ...state,
        categories: [
          ...state.categories,
          ...defaults.slice(0, 300 - state.categories.length),
        ],
      }
    : state;
}
