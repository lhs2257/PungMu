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

export function BudgetProgress({
  state,
  rows,
  expense,
}: {
  state: State;
  rows: State["transactions"];
  expense: number;
}) {
  const groups = monthlyBudgets(state, rows);
  const limit = groups.reduce((sum, g) => sum + g.limit, 0);
  const extra = expense - groups.reduce((sum, g) => sum + g.spent, 0);
  const percent = (expense / limit) * 100;
  return (
    <div className="spend-total budget-progress" data-over={expense > limit}>
      <div className="budget-caption">
        <span>이달 지출 / 지출 예산</span>
        <span>환불 차감</span>
      </div>
      <div className="budget-value">
        <strong>{won(expense)}</strong>
        <span>/ {won(limit)}</span>
      </div>
      <div className="budget-track">
        <i style={{ width: Math.max(0, Math.min(100, percent)) + "%" }} />
      </div>
      <div className="budget-caption">
        <b>
          {percent < 0
            ? "순환불"
            : Number(percent.toFixed(1)).toLocaleString("ko-KR") + "% 사용"}
        </b>
        <b>{balanceText(limit, expense)}</b>
      </div>
      {extra !== 0 && <small>예산 항목 외 지출·사업비 {won(extra)} 포함</small>}
    </div>
  );
}
