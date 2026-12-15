"use client";
import { Category } from "@/lib/model";
import { Field } from "./ui";
export default function CategoryPicker({
  categories,
  value,
  onChange,
  filter = false,
}: {
  categories: Category[];
  value: string | null;
  onChange: (id: string | null) => void;
  filter?: boolean;
}) {
  const selected = categories.find((c) => c.id === value),
    root = selected?.parentId
      ? categories.find((c) => c.id === selected.parentId)
      : selected;
  const fields = (
    <>
      <Field label={filter ? "대분류 필터" : "대분류"}>
        <select
          aria-label={filter ? "대분류 필터" : "대분류"}
          value={filter && value === "uncategorized" ? value : (root?.id ?? "")}
          onChange={(e) => onChange(e.target.value || null)}
        >
          <option value="">{filter ? "전체 대분류" : "미분류"}</option>
          {filter && <option value="uncategorized">미분류</option>}
          {categories
            .filter((c) => !c.parentId && (!c.archived || c.id === root?.id))
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </select>
      </Field>
      <Field label={filter ? "소분류 필터" : "소분류"}>
        <select
          aria-label={filter ? "소분류 필터" : "소분류"}
          disabled={!root}
          value={selected?.parentId ? selected.id : ""}
          onChange={(e) => onChange(e.target.value || root?.id || null)}
        >
          <option value="">
            {root
              ? filter
                ? "전체 소분류"
                : "소분류 미정"
              : "대분류 먼저 선택"}
          </option>
          {categories
            .filter(
              (c) =>
                c.parentId === root?.id &&
                (!c.archived || c.id === selected?.id),
            )
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </select>
      </Field>
    </>
  );
  return filter ? (
    <div className="category-picker" role="group" aria-label="분류 필터">
      {fields}
    </div>
  ) : (
    fields
  );
}
