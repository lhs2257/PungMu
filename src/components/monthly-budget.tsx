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
  compact = false,
  onDetails,
}: {
  state: State;
  rows: State["transactions"];
  month: string;
  compact?: boolean;
  onDetails?: () => void;
}) {
  return (
    <section
      className={`panel monthly-budget${compact ? " budget-summary" : ""}`}
    >
      <div className="panel-head">
        <h2>월 예산</h2>
        {onDetails ? (
          <button className="text-button" onClick={onDetails}>
            예산 상세
          </button>
        ) : (
          <small>{month}</small>
        )}
      </div>
      <div className="budget-grid">
        {monthlyBudgets(state, rows).map((group) => (
          <article key={group.label}>
            <h3>{group.label}</h3>
            <p>
              <strong>{won(group.spent)}</strong>
              {` / ${won(group.limit)}`}
            </p>
            <p>
              {balanceText(group.limit, group.spent)} · 인당{" "}
              {won(group.perPerson)}
            </p>
            {!compact && group.items.length > 0 && (
              <ul>
                {group.items.map((item) => (
                  <li key={item.label}>
                    <span>{item.label}</span>
                    <span>
                      {won(item.spent)} / {won(item.limit)}
                    </span>
                  </li>
                ))}
                {(group.reserve > 0 || group.other !== 0) && (
                  <li>
                    <span>{group.reserve > 0 ? "기타 생활비" : "그 외"}</span>
                    <span>
                      {won(group.other)}
                      {group.reserve > 0 && ` / ${won(group.reserve)}`}
                    </span>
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
