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
        label: "식비·장보기",
        limit: 600_000,
        names: ["식비", "식재료 장보기", "식재료", "장보기", "커피", "군것질"],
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
          (entry) =>
            category &&
            (entry.label === category.name ||
              entry.names.includes(category.name)),
        );
        const bucket = item ?? (group.label === "식비" ? items[0] : undefined);
        if (bucket) bucket.spent += amount;
        else other += amount;
      }
    }
    const reserve = items.length
      ? group.limit - items.reduce((sum, item) => sum + item.limit, 0)
      : 0;
    return { ...group, items, spent, other, reserve };
  });
}

const otherLiving = {
  label: "기타 생활비",
  names: ["세탁", "필수 생활용품", "예비비", "기타 지출"],
};

export function withBudgetCategories(state: State): State {
  const categories = new Map(
    state.categories.map((category) => [category.id, category]),
  );
  const redirects = new Map<string, string>();
  let changed = false;

  function align(matches: Category[], name: string, parentId: string | null) {
    const chosen =
      matches.find(
        (category) => category.name === name && !category.archived,
      ) ??
      matches.find((category) => !category.archived) ??
      matches[0];
    if (
      chosen.name !== name ||
      chosen.parentId !== parentId ||
      chosen.archived
    ) {
      categories.set(chosen.id, { ...chosen, name, parentId, archived: false });
      changed = true;
    }
    for (const category of matches) {
      if (category.id === chosen.id) continue;
      redirects.set(category.id, chosen.id);
      categories.delete(category.id);
      changed = true;
    }
    return chosen.id;
  }

  for (const [groupIndex, group] of budgetGroups.entries()) {
    const roots = [...categories.values()].filter(
      (category) => !category.parentId && group.roots.includes(category.name),
    );
    if (!roots.length) continue;
    const rootId = align(roots, group.label, null);
    const rootIds = new Set(roots.map((category) => category.id));
    for (const category of categories.values()) {
      if (
        category.parentId &&
        category.parentId !== rootId &&
        rootIds.has(category.parentId)
      ) {
        categories.set(category.id, { ...category, parentId: rootId });
        changed = true;
      }
    }
    const items =
      group.label === "생활비" ? [...group.items, otherLiving] : group.items;
    for (const [itemIndex, item] of items.entries()) {
      const matches = [...categories.values()].filter(
        (category) =>
          category.parentId === rootId &&
          (category.name === item.label || item.names.includes(category.name)),
      );
      if (matches.length) {
        align(matches, item.label, rootId);
      } else if (categories.size < 300) {
        const baseId = `budget-${groupIndex}-${itemIndex}`;
        let id = baseId;
        while (categories.has(id) || redirects.has(id)) id += "-";
        categories.set(id, {
          id,
          name: item.label,
          parentId: rootId,
          archived: false,
        });
        changed = true;
      }
    }
  }

  if (!changed) return state;
  return {
    ...state,
    categories: [...categories.values()],
    transactions:
      redirects.size === 0
        ? state.transactions
        : state.transactions.map((transaction) => ({
            ...transaction,
            lines: transaction.lines.map((line) => {
              const categoryId =
                line.categoryId && redirects.get(line.categoryId);
              return categoryId ? { ...line, categoryId } : line;
            }),
          })),
  };
}
