import { Empty, won } from "./ui";

const colors = [
  "#315d9f",
  "#137c80",
  "#a35d2c",
  "#77509f",
  "#b04269",
  "#596d32",
  "#41788c",
  "#746055",
  "#595984",
];

export function SpendingPie({
  totals,
  onSelect,
}: {
  totals: [string, number][];
  onSelect: (name: string) => void;
}) {
  if (!totals.length) return <Empty text="이달의 확인한 지출 없음" />;

  const total = totals.reduce(
    (sum, [, amount]) => sum + Math.max(0, amount),
    0,
  );
  let start = 0;
  const slices = totals.map(([name, amount], index) => {
    const color = colors[index % colors.length];
    const portion = total ? Math.max(0, amount) / total : 0;
    const stop = start + portion * 100;
    const slice = { name, amount, color, portion, start, stop };
    start = stop;
    return slice;
  });
  const gradient = slices
    .filter((slice) => slice.portion > 0)
    .map(({ color, start, stop }) => `${color} ${start}% ${stop}%`)
    .join(", ");

  return (
    <div className="spending-pie">
      {gradient && (
        <div
          className="spending-pie-circle"
          aria-hidden="true"
          style={{ backgroundImage: `conic-gradient(${gradient})` }}
        />
      )}
      <ul aria-label="분류별 지출 금액과 비중">
        {slices.map(({ name, amount, color, portion }) => (
          <li key={name}>
            <button type="button" onClick={() => onSelect(name)}>
              <i
                className="category-dot"
                aria-hidden="true"
                style={{ background: portion ? color : "transparent" }}
              />
              <span>{name}</span>
              <b>{won(amount)}</b>
              <small>
                {portion > 0
                  ? new Intl.NumberFormat("ko-KR", {
                      style: "percent",
                      maximumFractionDigits: 1,
                    }).format(portion)
                  : "—"}
              </small>
            </button>
          </li>
        ))}
      </ul>
      {slices.some((slice) => slice.amount < 0) && (
        <small>환불 초과 항목은 금액만 표시</small>
      )}
    </div>
  );
}
