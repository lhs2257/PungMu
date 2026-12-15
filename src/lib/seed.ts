import type { State } from "./model";

export function archiveDiscontinuedCategories(state: State): State {
  const retired = new Set(
    state.categories
      .filter((category) => !category.parentId && category.name === "유흥")
      .map((category) => category.id),
  );
  if (!retired.size) return state;
  return {
    ...state,
    categories: state.categories.map((category) =>
      retired.has(category.id) ||
      (category.parentId && retired.has(category.parentId))
        ? { ...category, archived: true }
        : category,
    ),
  };
}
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
  return archiveDiscontinuedCategories({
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
  });
}
