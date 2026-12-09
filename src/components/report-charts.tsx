import { useId } from "react";
import { State } from "@/lib/model";
import { ChartDatum, reportCharts } from "@/lib/chart-data";
import { Empty, won } from "./ui";
function ValueChart({
  title,
  data,
  start,
  end,
  unit = "원",
  hasData,
}: {
  title: string;
  data: ChartDatum[];
  start: string;
  end: string;
  unit?: "원" | "건";
  hasData: boolean;
}) {
  const id = useId(),
    min = Math.min(0, ...data.map((d) => d.value)),
    max = Math.max(0, ...data.map((d) => d.value));
  const span = max - min || 1,
    zero = (-min / span) * 100,
    format = (n: number) => (unit === "원" ? won(n) : `${n}건`);
  return (
    <figure className="panel chart-panel" aria-labelledby={id}>
      <figcaption className="panel-head">
        <div>
          <h2 id={id}>{title}</h2>
          <small>
            {start} ~ {end} · 단위 {unit}
          </small>
        </div>
      </figcaption>
      {hasData ? (
        <div className="chart-body">
          <div className="chart-axis" aria-hidden="true">
            <span>{format(min)}</span>
            <span>{format(max)}</span>
          </div>
          <ul className="value-chart">
            {data.map((d) => (
              <li key={d.label} data-label={d.label} data-value={d.value}>
                <div className="chart-label">
                  <span>{d.label}</span>
                  <strong>{format(d.value)}</strong>
                </div>
                <div className="chart-track" aria-hidden="true">
                  <span className="chart-zero" style={{ left: `${zero}%` }} />
                  <span
                    className={"chart-bar" + (d.value < 0 ? " negative" : "")}
                    style={{
                      left: `${d.value < 0 ? ((d.value - min) / span) * 100 : zero}%`,
                      width: `${(Math.abs(d.value) / span) * 100}%`,
                    }}
                  />
                  {d.value === 0 && (
                    <span
                      className="chart-zero-dot"
                      style={{ left: `${zero}%` }}
                    />
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <Empty text="해당 기간의 기록 없음" />
      )}
    </figure>
  );
}
export default function ReportCharts({
  state,
  start,
  end,
}: {
  state: State;
  start: string;
  end: string;
}) {
  const data = reportCharts(state, start, end);
  return (
    <div className="charts-grid" aria-label="월간 통계 차트">
      <ValueChart
        title="분류별 지출 차트"
        data={data.categories}
        start={start}
        end={end}
        hasData={data.hasExpense}
      />
      <ValueChart
        title={data.provisional ? "잠정 사업 손익 차트" : "사업 손익 차트"}
        data={data.business}
        start={start}
        end={end}
        hasData={data.hasBusiness}
      />
      <ValueChart
        title="귀속별 지출 차트"
        data={data.owners}
        start={start}
        end={end}
        hasData={data.hasExpense}
      />
      <ValueChart
        title="업무 진행 차트"
        data={data.taskStatuses}
        start={start}
        end={end}
        unit="건"
        hasData={data.taskTotal > 0}
      />
      <p className="hint chart-note">
        업무 진행은 기한 기준입니다. 에픽·태스크·서브태스크는 각각 한 건으로
        집계하며, 취소한 업무는 제외합니다.
      </p>
    </div>
  );
}
