import { monthlyBudgets } from "@/lib/monthly-budget";
import type { State } from "@/lib/model";
import { won } from "./ui";

function balanceText(limit: number, spent: number) {
  const remaining = limit - spent;
  return remaining < 0 ? `초과 ${won(-remaining)}` : `남음 ${won(remaining)}`;
}

export function MonthlyBudget({
  state,
  rows,
  month,
}: {
  state: State;
  rows: State["transactions"];
  month: string;
}) {
  return (
    <section className="panel monthly-budget">
      <div className="panel-head">
        <h2>월 예산</h2>
        <small>{month}</small>
      </div>
      <div className="budget-grid">
        {monthlyBudgets(state, rows).map((group) => (
          <article key={group.label}>
            <h3>{group.label}</h3>
            <p>
              <strong>{won(group.spent)}</strong>
              {group.limit !== null && ` / ${won(group.limit)}`}
            </p>
            <p>
              {group.limit !== null
                ? balanceText(group.limit, group.spent)
                : "공동 한도 미확정"}
              {group.perPerson !== null && ` · 인당 ${won(group.perPerson)}`}
            </p>
            {group.items.length > 0 && (
              <ul>
                {group.items.map((item) => (
                  <li key={item.label}>
                    <span>{item.label}</span>
                    <span>
                      {won(item.spent)} / {won(item.limit)}
                    </span>
                  </li>
                ))}
                {group.other !== 0 && (
                  <li>
                    <span>그 외</span>
                    <span>{won(group.other)}</span>
                  </li>
                )}
              </ul>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
