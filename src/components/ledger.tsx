"use client";
import { useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  List,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  KINDS,
  OWNERS,
  PEOPLE,
  categoryPath,
  flow,
  type State,
  type Transaction,
} from "@/lib/model";
import {
  cashTotals,
  emptyFilters,
  ledgerEntries,
  monthWeeks,
  shiftMonth,
  type Entry,
  type Filters,
} from "@/lib/ledger";
import CategoryPicker from "./category-picker";
import { Empty, Modal, won } from "./ui";

const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
const dateLabel = (date: string) =>
  Number(date.slice(5, 7)) +
  "월 " +
  Number(date.slice(8)) +
  "일 " +
  weekdays[new Date(date + "T00:00:00Z").getUTCDay()] +
  "요일";
const amountText = (value: number) => value.toLocaleString("ko-KR");

function CellAmount({
  amount,
  incoming = false,
}: {
  amount: number;
  incoming?: boolean;
}) {
  if (!amount) return null;
  const prefix = incoming ? "+" : "−";
  const full = prefix + amountText(amount);
  return (
    <span className={incoming ? "cash-in" : "cash-out"} title={full + "원"}>
      {full.split(",").map((part, index) => (
        <span key={index}>
          {index > 0 && (
            <>
              ,<wbr />
            </>
          )}
          {part}
        </span>
      ))}
    </span>
  );
}

function Summary({ entries }: { entries: Entry[] }) {
  const { incoming, outgoing, unverified } = cashTotals(entries);
  return (
    <div className="cash-summary">
      <span>
        총 {entries.length}건
        {unverified > 0 && <em>미확인 {unverified}건 제외</em>}
      </span>
      {incoming > 0 && <b className="cash-in">+{won(incoming)}</b>}
      {outgoing > 0 && <b>−{won(outgoing)}</b>}
    </div>
  );
}

function EntryRows({
  state,
  entries,
  onEdit,
}: {
  state: State;
  entries: Entry[];
  onEdit: (t: Transaction) => void;
}) {
  if (!entries.length) return <Empty text="내역 없음" />;
  return (
    <div className="cash-rows">
      {entries.map(({ transaction: t, lines, amount }) => {
        const incoming = flow(t) > 0;
        const Icon = incoming ? ArrowDownLeft : ArrowUpRight;
        const partial = lines.length !== t.lines.length;
        const label =
          lines[0].name +
          (lines.length > 1 ? " 외 " + (lines.length - 1) + "개" : "");
        return (
          <button key={t.id} className="cash-row" onClick={() => onEdit(t)}>
            <span
              className={"transaction-icon" + (incoming ? " incoming" : "")}
            >
              <Icon size={17} />
            </span>
            <span className="entry-body">
              <strong>{label}</strong>
              <small>
                {t.merchant !== lines[0].name && t.merchant + " · "}
                {t.payer} · {KINDS[t.kind]}
              </small>
              <span className="entry-categories">
                {[
                  ...new Set(
                    lines.map((l) =>
                      categoryPath(state.categories, l.categoryId),
                    ),
                  ),
                ].map((name) => (
                  <span key={name}>{name}</span>
                ))}
              </span>
            </span>
            <span className="cash-value">
              <b className={incoming ? "cash-in" : ""}>
                {incoming ? "+" : "−"}
                {won(amount)}
              </b>
              {partial && <small>거래 전체 {won(t.amount)}</small>}
              {!t.verified && <em>금액 미확인</em>}
            </span>
            <ChevronRight size={14} />
          </button>
        );
      })}
    </div>
  );
}

export default function Ledger({
  state,
  month,
  today,
  changeMonth,
  day,
  selectDay,
  onEdit,
  modalOpen,
  filters,
  setFilters,
}: {
  state: State;
  month: string;
  today: string;
  changeMonth: (month: string) => void;
  day: string;
  selectDay: (date: string) => void;
  onEdit: (t?: Transaction) => void;
  modalOpen: boolean;
  filters: Filters;
  setFilters: (filters: Filters) => void;
}) {
  const [list, setList] = useState(false);
  const [showFilters, toggleFilters] = useState(false);
  const [search, setSearch] = useState(false);
  const entries = ledgerEntries(state, month, filters);
  const weeks = monthWeeks(month, entries);
  const totals = cashTotals(entries);
  const count = Object.values(filters).filter(Boolean).length;
  const patch = (values: Partial<Filters>) =>
    setFilters({ ...filters, ...values });
  const selected = entries.filter((e) => e.transaction.date === day);
  const currentMonth = today.slice(0, 7);
  const category =
    filters.category === "uncategorized"
      ? "미분류"
      : filters.category
        ? categoryPath(state.categories, filters.category)
        : "";
  const filterTitles = [
    category,
    filters.owner,
    filters.payer && "결제·입금자 " + filters.payer,
    filters.kind === "spending"
      ? "지출·환불"
      : KINDS[filters.kind as keyof typeof KINDS],
    filters.verification &&
      (filters.verification === "verified" ? "확인 완료" : "미확인"),
    filters.query,
  ].filter(Boolean);
  return (
    <section className="cash-book" aria-label="월별 가계부">
      <div className="cash-header">
        <div className="cash-month">
          <button
            aria-label="이전 달"
            disabled={month === "0001-01"}
            onClick={() => changeMonth(shiftMonth(month, -1))}
          >
            <ChevronLeft size={18} />
          </button>
          <label>
            <span>
              {month.slice(0, 4)}년 {Number(month.slice(5))}월
            </span>
            <input
              type="month"
              aria-label="조회 월"
              min="0001-01"
              max="9999-12"
              value={month}
              onClick={(e) => {
                if (e.currentTarget.showPicker && e.isTrusted) {
                  e.currentTarget.showPicker();
                }
              }}
              onChange={(e) => {
                if (/^\d{4}-\d{2}$/.test(e.target.value))
                  changeMonth(e.target.value);
              }}
            />
          </label>
          <button
            aria-label="다음 달"
            disabled={month === "9999-12"}
            onClick={() => changeMonth(shiftMonth(month, 1))}
          >
            <ChevronRight size={18} />
          </button>
          {month !== currentMonth && (
            <button
              className="text-button"
              onClick={() => changeMonth(currentMonth)}
            >
              이번 달
            </button>
          )}
        </div>
        <div className="cash-numbers" aria-live="polite">
          <div>
            <span>지출 · 환불 차감</span>
            <strong>{won(totals.expense)}</strong>
          </div>
          <div>
            <span>출금</span>
            <strong>{won(totals.outgoing)}</strong>
          </div>
          <div>
            <span>입금</span>
            <strong className="cash-in">{won(totals.incoming)}</strong>
          </div>
        </div>
      </div>
      <div className="cash-tools">
        <div className="view-choice">
          <button aria-pressed={!list} onClick={() => setList(false)}>
            <CalendarDays size={15} />
            달력
          </button>
          <button aria-pressed={list} onClick={() => setList(true)}>
            <List size={16} />
            목록
          </button>
        </div>
        <button
          aria-expanded={showFilters}
          onClick={() => toggleFilters(!showFilters)}
        >
          <SlidersHorizontal size={15} />
          필터{count > 0 ? " " + count : ""}
        </button>
        <button
          aria-expanded={search}
          aria-label="검색"
          onClick={() => setSearch(!search)}
        >
          <Search size={18} />
        </button>
      </div>
      {search && (
        <label className="search-field">
          <Search size={16} />
          <input
            type="search"
            autoFocus
            aria-label="거래 검색"
            value={filters.query}
            onChange={(e) => patch({ query: e.target.value })}
            placeholder="사용처·품목·메모 검색"
          />
        </label>
      )}
      {showFilters && (
        <div className="filters">
          <CategoryPicker
            categories={state.categories}
            value={filters.category || null}
            onChange={(id) => patch({ category: id ?? "" })}
            filter
          />
          <select
            aria-label="귀속 필터"
            value={filters.owner}
            onChange={(e) => patch({ owner: e.target.value })}
          >
            <option value="">전체 귀속</option>
            {OWNERS.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
          <select
            aria-label="결제자 필터"
            value={filters.payer}
            onChange={(e) => patch({ payer: e.target.value })}
          >
            <option value="">결제·입금자 전체</option>
            {PEOPLE.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
          <select
            aria-label="확인 상태 필터"
            value={filters.verification}
            onChange={(e) => patch({ verification: e.target.value })}
          >
            <option value="">전체 확인 상태</option>
            <option value="verified">확인 완료</option>
            <option value="pending">미확인</option>
          </select>
          <select
            aria-label="거래 구분 필터"
            value={filters.kind}
            onChange={(e) => patch({ kind: e.target.value })}
          >
            <option value="">전체 거래</option>
            <option value="spending">지출·환불</option>
            {Object.entries(KINDS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
      )}
      {count > 0 && (
        <div className="filter-status">
          <span>
            {filterTitles.join(" · ")} · {entries.length}건
          </span>
          <button onClick={() => setFilters(emptyFilters)}>
            <X size={14} />
            필터 초기화
          </button>
        </div>
      )}
      <div className="cash-key">
        <span>
          {count ? "해당 품목 기준" : "확인 금액 기준"}
          {totals.unverified > 0 &&
            " · 미확인 " + totals.unverified + "건 제외"}
        </span>
        <span>
          <b className="cash-in">+ 입금</b>　− 출금 (원)
        </span>
      </div>
      {list ? (
        <div className="cash-list">
          {entries.length === 0 && <Empty text="조회 내역 없음" />}
          {weeks
            .flatMap((w) => w.cells)
            .reverse()
            .map((cell) =>
              cell?.rows.length ? (
                <section key={cell.date}>
                  <button
                    className="day-link"
                    onClick={() => selectDay(cell.date)}
                  >
                    {dateLabel(cell.date)}
                    <ChevronRight size={15} />
                  </button>
                  <Summary entries={cell.rows} />
                  <EntryRows
                    state={state}
                    entries={cell.rows}
                    onEdit={onEdit}
                  />
                </section>
              ) : null,
            )}
        </div>
      ) : (
        <div className="panel cash-calendar">
          <div className="cash-grid weekday">
            {weekdays.map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>
          {weeks.map((week, index) => (
            <div key={index}>
              <div className="cash-grid">
                {week.cells.map((cell, i) =>
                  cell ? (
                    <button
                      key={cell.date}
                      className="cash-cell"
                      aria-current={cell.date === today ? "date" : undefined}
                      onClick={() => selectDay(cell.date)}
                      aria-label={
                        dateLabel(cell.date) +
                        ", 입금 " +
                        won(cell.incoming) +
                        ", 출금 " +
                        won(cell.outgoing) +
                        ", 미확인 " +
                        cell.unverified +
                        "건"
                      }
                    >
                      <span className="day-number">
                        {cell.day}
                        {cell.unverified > 0 && <i />}
                      </span>
                      <CellAmount amount={cell.incoming} incoming />
                      <CellAmount amount={cell.outgoing} />
                    </button>
                  ) : (
                    <span key={i} />
                  ),
                )}
              </div>
              <div className="week-total">
                <span>{index + 1}주 합계</span>
                {week.incoming > 0 && (
                  <b className="cash-in">+{amountText(week.incoming)}</b>
                )}
                {week.outgoing > 0 && <b>−{amountText(week.outgoing)}</b>}
                {!week.incoming && !week.outgoing && <b>—</b>}
              </div>
            </div>
          ))}
        </div>
      )}
      {day && !modalOpen && (
        <Modal title={dateLabel(day)} onClose={() => selectDay("")}>
          <div className="day-sheet">
            {count > 0 && (
              <div className="filter-status">
                <span>{filterTitles.join(" · ")} · 해당 품목</span>
                <button onClick={() => setFilters(emptyFilters)}>
                  전체 보기
                </button>
              </div>
            )}
            <Summary entries={selected} />
            <EntryRows state={state} entries={selected} onEdit={onEdit} />
            <button className="primary full" onClick={() => onEdit()}>
              <Plus size={17} />
              내역 추가
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
