"use client";
import { useEffect, useRef, useState } from "react";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import {
  ArrowUpRight,
  ArrowDownLeft,
  ArrowRight,
  Plus,
  LayoutDashboard,
  BookOpen,
  CheckSquare,
  ChartNoAxesCombined,
  Settings,
  LogOut,
  ChevronRight,
  Download,
  RefreshCw,
  Wallet,
  CalendarDays,
  SlidersHorizontal,
  Search,
  Pencil,
  Trash2,
  LockKeyhole,
  Bell,
  Layers,
} from "lucide-react";
import {
  State,
  Transaction,
  Task,
  Category,
  PEOPLE,
  OWNERS,
  KINDS,
  STATUSES,
  PERIODS,
  TASK_TYPES,
  stateSchema,
  uid,
  today,
  periodRange,
  report,
  balance,
  taskStats,
  categoryPath,
  rootCategory,
  flow,
} from "@/lib/model";
import PhoneReminder from "./phone-reminder";
import { emptyState } from "@/lib/seed";
import TransactionForm from "./transaction-form";
import TaskForm from "./task-form";
import TaskTree from "./task-tree";
import ReportCharts from "./report-charts";
import CategoryPicker from "./category-picker";
import { TaskDefaults } from "@/lib/task-tree";
import { Modal, Field, Empty, ErrorText, SaveErrorContext, won } from "./ui";

type Tab = "home" | "ledger" | "tasks" | "reports" | "settings";
type Dialog =
  "transaction" | "task" | "category" | "account" | "login" | "delete" | null;
const NAV = [
  ["home", "한눈에 보기", LayoutDashboard],
  ["ledger", "가계부", BookOpen],
  ["tasks", "사업 할 일", CheckSquare],
  ["reports", "월간 통계", ChartNoAxesCombined],
  ["settings", "장부 설정", Settings],
] as const;
const DEMO_KEY = "pungmu.demo.v2";
let client: SupabaseClient | null = null;
function authClient() {
  if (
    !client &&
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  )
    client = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    );
  return client;
}
const shortDate = (date: string) =>
  `${Number(date.slice(5, 7))}.${Number(date.slice(8, 10))}`;
const TITLES = {
  home: ["생활과 사업의 기록", "우리의 생활과 사업"],
  ledger: ["지출과 입금의 기록", "가계부"],
  tasks: ["담당자와 진행 현황", "사업 할 일"],
  reports: ["기간별 장부 결산", "월간 통계"],
  settings: ["기록과 알림의 기준", "장부 설정"],
};

export default function Workspace() {
  const [state, setState] = useState<State | null>(null),
    [mode, setMode] = useState<"demo" | "real">("demo"),
    [member, setMember] = useState("");
  const [tab, setTab] = useState<Tab>("home"),
    [month, setMonth] = useState(""),
    [date, setDate] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState<Dialog>(null),
    [editTransaction, setEditTransaction] = useState<Transaction | undefined>(),
    [editTask, setEditTask] = useState<Task | undefined>();
  const [taskDefaults, setTaskDefaults] = useState<TaskDefaults>({
    type: "task",
    parentId: null,
  });
  const [allTasks, setAllTasks] = useState(false);
  const [categoryParent, setCategoryParent] = useState<string | null>(null),
    [accountEdit, setAccountEdit] = useState<
      State["accounts"][number] | undefined
    >(),
    [deletion, setDeletion] = useState<{
      type: "transaction" | "task";
      id: string;
    } | null>(null);
  const [query, setQuery] = useState(""),
    [categoryFilter, setCategoryFilter] = useState("전체"),
    [ownerFilter, setOwnerFilter] = useState("전체"),
    [payerFilter, setPayerFilter] = useState("전체"),
    [verifiedFilter, setVerifiedFilter] = useState("전체");
  const [taskPeriod, setTaskPeriod] = useState<Task["period"]>("daily"),
    [taskDate, setTaskDate] = useState(""),
    [taskOwner, setTaskOwner] = useState("전체"),
    [taskStatus, setTaskStatus] = useState("전체");
  const revision = useRef(0),
    saving = useRef(false),
    modeRef = useRef<"demo" | "real">("demo"),
    authEpoch = useRef(0);
  const configured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  const live = mode === "real";
  async function api(method = "GET", next?: State) {
    const supa = authClient();
    if (!supa) throw new Error("실제 장부 연결 설정이 필요합니다.");
    const {
      data: { session },
    } = await supa.auth.getSession();
    if (!session) throw new Error("다시 로그인해 주세요.");
    const response = await fetch("/api/state", {
      method,
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
      },
      ...(next
        ? { body: JSON.stringify({ state: next, revision: revision.current }) }
        : {}),
    });
    const data = await response.json();
    if (!response.ok)
      throw Object.assign(
        new Error(data.error ?? "장부 연결을 확인해 주세요."),
        { status: response.status },
      );
    return data;
  }
  async function loadReal() {
    const epoch = authEpoch.current;
    const data = await api();
    if (saving.current || epoch !== authEpoch.current) return;
    if (data.revision >= revision.current || modeRef.current !== "real") {
      const parsed = stateSchema.parse(data.state);
      setState(parsed);
      revision.current = data.revision;
      setMember(data.member);
      setMode("real");
      modeRef.current = "real";
    }
  }
  useEffect(() => {
    const d = today();
    setDate(d);
    setMonth(d.slice(0, 7));
    setTaskDate(d);
    try {
      localStorage.removeItem("pungmu.demo.v1");
      const raw = localStorage.getItem(DEMO_KEY);
      setState(raw ? stateSchema.parse(JSON.parse(raw)) : emptyState());
    } catch {
      setState(emptyState());
    }
    const supa = authClient();
    if (supa) {
      void supa.auth.getSession().then(({ data: { session } }) => {
        if (session) void loadReal().catch((e) => setError(e.message));
      });
    }
    const interval = setInterval(() => {
      setDate(today());
      if (
        modeRef.current === "real" &&
        !saving.current &&
        document.visibilityState === "visible"
      )
        void loadReal().catch((e) => setError(e.message));
    }, 30000);
    const listener = supa?.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        authEpoch.current++;
        if (modeRef.current === "real") {
          setState(emptyState());
          modeRef.current = "demo";
          setMode("demo");
          setMember("");
          setDialog(null);
          setError("로그아웃되었습니다. 체험 장부는 별도 기록입니다.");
        }
      }
    });
    return () => {
      clearInterval(interval);
      listener?.data.subscription.unsubscribe();
    };
    // Initial session and periodic synchronization share one guarded revision reference.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(""), 4500);
    return () => clearTimeout(timeout);
  }, [notice]);
  useEffect(() => {
    if (dialog) setError("");
  }, [dialog]);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [tab]);
  async function save(next: State) {
    if (saving.current || !state) return false;
    const parsed = stateSchema.safeParse(next);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return false;
    }
    saving.current = true;
    setBusy(true);
    setError("");
    const previous = state,
      saveMode = modeRef.current;
    setState(parsed.data);
    try {
      if (modeRef.current === "real") {
        const data = await api("PUT", parsed.data);
        revision.current = data.revision;
      } else {
        localStorage.setItem(DEMO_KEY, JSON.stringify(parsed.data));
      }
      setNotice(live ? "장부 저장 완료" : "체험 기록 저장 완료");
      return true;
    } catch (e) {
      if (modeRef.current === saveMode) setState(previous);
      setError(e instanceof Error ? e.message : "저장 공간을 확인해 주세요.");
      if (
        (e as { status?: number }).status === 409 &&
        modeRef.current === "real"
      ) {
        saving.current = false;
        await loadReal().catch(() => {});
      }
      return false;
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  async function signOut() {
    authEpoch.current++;
    await authClient()?.auth.signOut();
    setState(emptyState());
    setMode("demo");
    modeRef.current = "demo";
    setMember("");
    revision.current = 0;
    setTab("home");
  }
  function transactionDialog(t?: Transaction) {
    setEditTransaction(t);
    setDialog("transaction");
  }
  function taskDialog(t?: Task, defaults?: TaskDefaults) {
    setEditTask(t);
    setTaskDefaults(defaults ?? { type: "task", parentId: null });
    setDialog("task");
  }
  function exportData() {
    if (!state) return;
    const blob = new Blob(
      [
        JSON.stringify(
          { mode, exportedAt: new Date().toISOString(), state },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = `PungMu-${live ? "실제장부" : "체험장부"}-${date}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }
  if (!state || !date)
    return (
      <main className="loading">
        <span className="brand-word">
          PungMu<span>∙</span>
        </span>
        <p>장부 준비 중</p>
      </main>
    );
  const [monthStart, monthEnd] = periodRange(month + "-01", "monthly"),
    monthly = report(state, monthStart, monthEnd),
    daily = taskStats(state.tasks, date, "daily");
  const recent = state.transactions
    .filter((t) => t.date <= date)
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
    )
    .slice(0, 5);
  const todayRows = state.transactions.filter(
      (t) => t.date === date && t.verified,
    ),
    todayExpense = report(state, date, date).expense;
  const unverified = state.transactions.filter(
    (t) => !t.verified && t.date >= monthStart && t.date <= monthEnd,
  );
  const categoryTotals = Object.entries(monthly.categories).sort(
    (a, b) => b[1] - a[1],
  );
  const taskSummary = taskStats(state.tasks, taskDate, taskPeriod, taskOwner),
    [taskStart, taskEnd] = periodRange(taskDate, taskPeriod);
  const visibleTasks = (
    allTasks
      ? state.tasks.filter(
          (t) =>
            t.status !== "cancelled" &&
            (taskOwner === "전체" || t.assignee === taskOwner),
        )
      : taskSummary.rows
  ).filter((t) => taskStatus === "전체" || t.status === taskStatus);
  const filtered = state.transactions
    .filter(
      (t) =>
        t.date >= monthStart &&
        t.date <= monthEnd &&
        (query === "" ||
          [t.merchant, t.note, ...t.lines.map((l) => l.name)]
            .join(" ")
            .includes(query)) &&
        (payerFilter === "전체" || t.payer === payerFilter) &&
        (ownerFilter === "전체" ||
          t.lines.some((l) => l.owner === ownerFilter)) &&
        (categoryFilter === "전체" ||
          t.lines.some(
            (l) =>
              l.categoryId === categoryFilter ||
              rootCategory(state.categories, l.categoryId)?.id ===
                categoryFilter,
          )) &&
        (verifiedFilter === "전체" ||
          t.verified === (verifiedFilter === "확인 완료")),
    )
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
    );
  const spendLink = (name?: string) => {
    setQuery("");
    setOwnerFilter("전체");
    setPayerFilter("전체");
    setVerifiedFilter("전체");
    setCategoryFilter(
      name
        ? (state.categories.find((c) => c.name === name && !c.parentId)?.id ??
            "전체")
        : "전체",
    );
    setTab("ledger");
  };
  const project =
    state.settings.projectStart && state.settings.projectEnd
      ? report(state, state.settings.projectStart, state.settings.projectEnd)
      : null;
  const projectUnverified = Boolean(
    project &&
    state.transactions.some(
      (t) =>
        !t.verified &&
        t.date >= state.settings.projectStart! &&
        t.date <= state.settings.projectEnd!,
    ),
  );
  const capitalLabel = (person: (typeof PEOPLE)[number]) => {
    const rows =
      project?.rows.filter((t) => t.kind === "capital" && t.payer === person) ??
      [];
    return rows.length
      ? won(rows.reduce((n, t) => n + t.amount, 0))
      : "기록 없음";
  };

  function transactionRows(rows: Transaction[]) {
    return rows.length ? (
      <div className="ledger-list">
        {rows.map((t) => (
          <details className="ledger-entry" key={t.id}>
            <summary>
              <span
                className={
                  "transaction-icon " + (flow(t) > 0 ? "incoming" : "")
                }
              >
                {flow(t) > 0 ? (
                  <ArrowDownLeft size={18} />
                ) : (
                  <ArrowUpRight size={18} />
                )}
              </span>
              <span className="entry-body">
                <strong>{t.merchant}</strong>
                <span className="entry-categories" aria-label="거래 분류">
                  {[
                    ...new Set(
                      t.lines.map((l) =>
                        categoryPath(state!.categories, l.categoryId),
                      ),
                    ),
                  ].map((name) => (
                    <span key={name}>{name}</span>
                  ))}
                </span>
                <small>
                  {shortDate(t.date)} · {t.payer} · {KINDS[t.kind]}
                  {!t.verified ? " · 금액 미확인" : ""}
                </small>
              </span>
              <span className="entry-amount">
                {flow(t) > 0 ? "+" : "−"}
                {won(t.amount)}
                <ChevronRight size={15} />
              </span>
            </summary>
            <div className="entry-details">
              <p>
                거래일 {t.date} ·{" "}
                {state!.accounts.find((a) => a.id === t.accountId)?.name}
              </p>
              {t.lines.map((l) => (
                <div className="detail-line" key={l.id}>
                  <span>
                    <b>{l.name}</b>
                    <small>
                      {categoryPath(state!.categories, l.categoryId)} ·{" "}
                      {l.owner} ·{" "}
                      {l.scope === "business"
                        ? "사업"
                        : l.scope === "household"
                          ? "가계"
                          : "용도 미정"}
                      {l.packs !== null
                        ? ` · ${l.packs}갑 / ${l.packs * 20}개비`
                        : ""}
                    </small>
                    {l.note && <small>{l.note}</small>}
                  </span>
                  <strong>{won(l.amount)}</strong>
                </div>
              ))}
              {t.note && <p>{t.note}</p>}
              <div className="entry-actions">
                <button onClick={() => transactionDialog(t)}>
                  <Pencil size={14} />
                  거래 수정
                </button>
                <button
                  disabled={busy}
                  onClick={() => {
                    setDeletion({ type: "transaction", id: t.id });
                    setDialog("delete");
                  }}
                >
                  <Trash2 size={14} />
                  거래 삭제
                </button>
              </div>
            </div>
          </details>
        ))}
      </div>
    ) : (
      <Empty text="선택한 기간의 거래 없음" />
    );
  }
  function taskRows(rows: Task[]) {
    return rows.length ? (
      <div className="task-list">
        {rows.map((t) => (
          <div
            className={"task-entry " + (t.status === "done" ? "is-done" : "")}
            key={t.id}
          >
            <input
              type="checkbox"
              aria-label={`${t.title} 완료`}
              checked={t.status === "done"}
              disabled={busy}
              onChange={(e) => {
                void save({
                  ...state!,
                  tasks: state!.tasks.map((x) =>
                    x.id === t.id
                      ? {
                          ...x,
                          status: e.target.checked ? "done" : "todo",
                          completedAt: e.target.checked
                            ? new Date().toISOString()
                            : null,
                        }
                      : x,
                  ),
                });
              }}
            />
            <button className="task-title" onClick={() => taskDialog(t)}>
              <span className={"task-type " + t.type}>
                {TASK_TYPES[t.type]}
              </span>
              <strong>{t.title}</strong>
              <small>
                {t.assignee} · {PERIODS[t.period]} · {t.date}
              </small>
            </button>
            <span className={"status " + t.status}>{STATUSES[t.status]}</span>
            {tab === "tasks" && (
              <button
                className="icon-button"
                aria-label={`${t.title} 삭제`}
                disabled={busy}
                onClick={() => {
                  setDeletion({ type: "task", id: t.id });
                  setDialog("delete");
                }}
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        ))}
      </div>
    ) : (
      <Empty text="해당 기간의 할 일 없음" />
    );
  }

  return (
    <SaveErrorContext.Provider value={error}>
      <div className="app-shell">
        <aside className="sidebar">
          <a
            className="brand"
            href="#"
            onClick={(e) => {
              e.preventDefault();
              setTab("home");
            }}
            aria-label="PungMu 첫 화면"
          >
            <span className="brand-word">
              PungMu<span>∙</span>
            </span>
            <span className="brand-sub">함께 쓰는 가계부</span>
          </a>
          <p className="sidebar-caption">함께 쓰는 공간</p>
          <nav aria-label="주 메뉴">
            {NAV.map(([key, label, Icon]) => (
              <button
                key={key}
                className={tab === key ? "nav-item active" : "nav-item"}
                onClick={() => setTab(key)}
                aria-current={tab === key ? "page" : undefined}
              >
                <Icon size={19} />
                <span>{label}</span>
                {key === "tasks" && daily.total - daily.done > 0 && (
                  <b>{daily.total - daily.done}</b>
                )}
              </button>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <div className="members">
              <span className="avatar">호</span>
              <span className="avatar second">서</span>
              <div>
                <strong>이호섭 · 박서윤</strong>
                <small>생활도, 사업도 함께</small>
              </div>
            </div>
            <div className="private-note">
              <LockKeyhole size={13} />
              {live ? "두 사람의 비공개 장부" : "실제 기록과 분리된 체험"}
            </div>
          </div>
        </aside>
        <div className="main-area">
          <header className="topbar">
            <span className="breadcrumb">
              우리의 공간 <ChevronRight size={13} />
              <strong>{NAV.find((n) => n[0] === tab)?.[1]}</strong>
            </span>
            <a
              href="#"
              className="mobile-brand brand-word"
              aria-label="PungMu 첫 화면"
              onClick={(e) => {
                e.preventDefault();
                setTab("home");
              }}
            >
              PungMu<span>∙</span>
            </a>
            <div className="topbar-right">
              <span className={"mode-badge " + (live ? "real" : "")}>
                {live ? "실제 장부" : "체험 장부"}
              </span>
              {live ? (
                <button
                  className="text-button"
                  disabled={busy}
                  onClick={() => void signOut()}
                >
                  <LogOut size={15} />
                  <span>{member} · 로그아웃</span>
                </button>
              ) : (
                <button
                  className="text-button"
                  disabled={busy}
                  onClick={() => setDialog("login")}
                >
                  <LockKeyhole size={15} />
                  <span>실제 장부</span>
                </button>
              )}
            </div>
          </header>
          <main>
            <div className="page-heading">
              <div>
                <span className="eyebrow">{TITLES[tab][0]}</span>
                <h1>{TITLES[tab][1]}</h1>
                <p>
                  {tab === "home"
                    ? "지출과 업무, 오늘의 기록을 한곳에서 확인합니다."
                    : tab === "ledger"
                      ? "결제 금액과 품목별 내역을 함께 기록합니다."
                      : tab === "tasks"
                        ? "기한과 담당자에 따라 업무 진행을 확인합니다."
                        : tab === "reports"
                          ? "기간별 합계와 항목별 상세 내역을 확인합니다."
                          : "분류와 계좌, 알림 기준을 관리합니다."}
                </p>
              </div>
              <div className="heading-actions">
                {(tab === "home" || tab === "ledger") && (
                  <button
                    className="primary"
                    onClick={() => transactionDialog()}
                  >
                    <Plus size={17} />
                    지출 기록
                  </button>
                )}
                {tab === "tasks" && (
                  <button className="primary" onClick={() => taskDialog()}>
                    <Plus size={17} />
                    업무 추가
                  </button>
                )}
                {(tab === "home" || tab === "reports" || tab === "ledger") && (
                  <label className="month-picker">
                    <CalendarDays size={16} />
                    <input
                      aria-label="조회 월"
                      type="month"
                      required
                      value={month}
                      onChange={(e) => {
                        if (e.target.value) setMonth(e.target.value);
                      }}
                    />
                  </label>
                )}
              </div>
            </div>
            {!live && (
              <div className="demo-banner">
                <span>
                  <b>체험 장부</b> 이 기기에서만 사용하는 연습용 장부입니다.
                </span>
                <button onClick={() => setDialog("login")}>
                  실제 장부 연결 <ArrowRight size={14} />
                </button>
              </div>
            )}
            {error && (
              <div className="message error" role="alert">
                <span>{error}</span>
                <button aria-label="안내 닫기" onClick={() => setError("")}>
                  ×
                </button>
              </div>
            )}
            <div className="save-notice" aria-live="polite">
              {busy ? "장부 저장 중" : notice}
            </div>

            {tab === "home" && (
              <>
                <nav className="metrics" aria-label="요약과 상세 바로가기">
                  <button onClick={() => spendLink()}>
                    <span className="metric-label">
                      <Wallet size={17} />
                      이달 지출
                    </span>
                    <strong>
                      {new Intl.NumberFormat("ko-KR").format(monthly.expense)}
                      <em>원</em>
                    </strong>
                    <small>
                      {monthStart} ~ {monthEnd}
                    </small>
                    <span className="metric-foot">
                      확인한 지출 · 환불 차감 <ArrowUpRight size={16} />
                    </span>
                  </button>
                  <button
                    onClick={() => {
                      setTab("tasks");
                      setTaskPeriod("daily");
                      setTaskDate(date);
                    }}
                  >
                    <span className="metric-label">
                      <CheckSquare size={17} />
                      오늘 할 일
                    </span>
                    <strong>
                      {daily.done}
                      <em>/ {daily.total}건</em>
                    </strong>
                    <small>
                      {date} · {daily.total - daily.done}건 남음
                    </small>
                    <span className="metric-foot">
                      <span className="mini-track">
                        <i style={{ width: `${daily.percent}%` }} />
                      </span>
                      <span>완료 {daily.percent}%</span>
                    </span>
                  </button>
                  <button
                    onClick={() => {
                      setTab("ledger");
                      setMonth(date.slice(0, 7));
                      setCategoryFilter("전체");
                    }}
                  >
                    <span className="metric-label">
                      <BookOpen size={17} />
                      최근 장부
                    </span>
                    <strong>
                      {todayRows.length}
                      <em>건</em>
                    </strong>
                    <small>{date} · 오늘 확인한 거래</small>
                    <span className="metric-foot">
                      오늘 지출 {won(todayExpense)} <ArrowUpRight size={16} />
                    </span>
                  </button>
                </nav>
                <div className="overview-panels">
                  <section className="panel">
                    <div className="panel-head">
                      <div>
                        <h2>분류별 지출</h2>
                        <small>
                          {monthStart} ~ {monthEnd}
                        </small>
                      </div>
                      <button
                        className="icon-button"
                        aria-label="월간 지출 통계"
                        onClick={() => setTab("reports")}
                      >
                        <ArrowUpRight size={18} />
                      </button>
                    </div>
                    <div className="spend-total">
                      <small>이달 누적 지출</small>
                      <strong>{won(monthly.expense)}</strong>
                    </div>
                    <div className="category-bars">
                      {categoryTotals.length ? (
                        categoryTotals.slice(0, 6).map(([name, amount], i) => (
                          <button key={name} onClick={() => spendLink(name)}>
                            <span className="category-row">
                              <span>
                                <i
                                  className="category-dot"
                                  style={{ opacity: 1 - i * 0.1 }}
                                />
                                {name}
                              </span>
                              <b>{won(amount)}</b>
                            </span>
                            <span className="bar-track">
                              <i
                                style={{
                                  width: `${monthly.expense > 0 ? Math.max(0, (amount / monthly.expense) * 100) : 0}%`,
                                }}
                              />
                            </span>
                          </button>
                        ))
                      ) : (
                        <Empty text="이달의 확인한 지출 없음" />
                      )}
                    </div>
                    <div className="panel-foot">
                      <span>
                        {unverified.length
                          ? `금액 미확인 ${unverified.length}건`
                          : "확인한 거래 기준"}
                      </span>
                      <button
                        className="text-button"
                        onClick={() => setTab("reports")}
                      >
                        전체 통계 <ChevronRight size={14} />
                      </button>
                    </div>
                  </section>
                  <section className="panel">
                    <div className="panel-head">
                      <div>
                        <h2>오늘 할 일</h2>
                        <small>{date} · 담당자별 업무</small>
                      </div>
                      <button
                        className="icon-button"
                        aria-label="할 일 추가"
                        onClick={() => taskDialog()}
                      >
                        <Plus size={18} />
                      </button>
                    </div>
                    <div className="task-progress">
                      <span>
                        <b>{daily.done}</b> / {daily.total}건 완료
                      </span>
                      <strong>{daily.percent}%</strong>
                    </div>
                    <div className="bar-track large">
                      <i style={{ width: `${daily.percent}%` }} />
                    </div>
                    {taskRows(daily.rows)}
                    <div className="period-summaries">
                      {(["weekly", "monthly"] as const).map((p) => {
                        const stats = taskStats(state.tasks, date, p);
                        return (
                          <button
                            key={p}
                            onClick={() => {
                              setTaskPeriod(p);
                              setTaskDate(date);
                              setTab("tasks");
                            }}
                          >
                            <span>{PERIODS[p]} 진행</span>
                            <b>
                              {stats.done} / {stats.total}건{" "}
                              <ChevronRight size={13} />
                            </b>
                          </button>
                        );
                      })}
                    </div>
                    <div className="panel-foot">
                      <span>기한 기준 · 취소 제외</span>
                      <button
                        className="text-button"
                        onClick={() => setTab("tasks")}
                      >
                        전체 업무 <ChevronRight size={14} />
                      </button>
                    </div>
                  </section>
                  <section className="panel">
                    <div className="panel-head">
                      <div>
                        <h2>최근 장부</h2>
                        <small>거래일 최신순 · 최대 5건</small>
                      </div>
                      <button
                        className="icon-button"
                        aria-label="전체 장부"
                        onClick={() => setTab("ledger")}
                      >
                        <ArrowUpRight size={18} />
                      </button>
                    </div>
                    {transactionRows(recent)}
                    <div className="panel-foot">
                      <span>품목별 상세 내역</span>
                      <button
                        className="text-button"
                        onClick={() => setTab("ledger")}
                      >
                        전체 장부 <ChevronRight size={14} />
                      </button>
                    </div>
                  </section>
                </div>
                <section className="bottom-note">
                  <span className="note-icon">
                    <Layers size={20} />
                  </span>
                  <div>
                    <h3>두 사람의 기록, 하나의 흐름</h3>
                    <p>
                      결제자와 비용 귀속은 따로 기록합니다. 미정 금액은 자동으로
                      나누지 않습니다.
                    </p>
                  </div>
                  <button
                    className="text-button"
                    onClick={() => setTab("settings")}
                  >
                    장부 설정 <ArrowRight size={15} />
                  </button>
                </section>
              </>
            )}

            {tab === "ledger" && (
              <>
                <div className="summary-strip">
                  <div>
                    <small>확인한 지출</small>
                    <strong>{won(monthly.expense)}</strong>
                  </div>
                  <div>
                    <small>확인한 매출</small>
                    <strong>{won(monthly.revenue)}</strong>
                  </div>
                  <div>
                    <small>금액 미확인</small>
                    <strong>{unverified.length}건</strong>
                  </div>
                  <div>
                    <small>사업·가계 용도 미정</small>
                    <strong>{won(monthly.pending)}</strong>
                  </div>
                </div>
                <div className="filters">
                  <label className="search-field">
                    <Search size={16} />
                    <input
                      aria-label="거래 검색"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="사용처·품목·메모 검색"
                    />
                  </label>
                  <CategoryPicker
                    categories={state.categories}
                    value={categoryFilter === "전체" ? null : categoryFilter}
                    onChange={(id) => setCategoryFilter(id ?? "전체")}
                    filter
                  />
                  <select
                    aria-label="귀속 필터"
                    value={ownerFilter}
                    onChange={(e) => setOwnerFilter(e.target.value)}
                  >
                    <option value="전체">전체 귀속</option>
                    {OWNERS.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                  <select
                    aria-label="결제자 필터"
                    value={payerFilter}
                    onChange={(e) => setPayerFilter(e.target.value)}
                  >
                    <option value="전체">전체 결제자</option>
                    {PEOPLE.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                  <select
                    aria-label="확인 상태 필터"
                    value={verifiedFilter}
                    onChange={(e) => setVerifiedFilter(e.target.value)}
                  >
                    {["전체", "확인 완료", "미확인"].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                  <button
                    className="text-button"
                    onClick={() => {
                      setQuery("");
                      setCategoryFilter("전체");
                      setOwnerFilter("전체");
                      setPayerFilter("전체");
                      setVerifiedFilter("전체");
                    }}
                  >
                    <RefreshCw size={14} />
                    필터 초기화
                  </button>
                </div>
                <section className="panel full-panel">
                  <div className="panel-head">
                    <div>
                      <h2>
                        거래 내역{" "}
                        <span className="count">{filtered.length}건</span>
                      </h2>
                      <small>
                        {monthStart} ~ {monthEnd} · 금액 단위 원
                      </small>
                    </div>
                    <button className="text-button" onClick={exportData}>
                      <Download size={15} />
                      장부 내보내기
                    </button>
                  </div>
                  {transactionRows(filtered)}
                  <p className="hint panel-hint">
                    필터는 해당 품목이 포함된 거래를 표시합니다. 거래 총액은
                    영수증 전체 금액입니다. 품목별 합계는 월간 통계에서
                    확인합니다.
                  </p>
                </section>
              </>
            )}

            {tab === "tasks" && (
              <>
                <div className="filters">
                  <select
                    aria-label="업무 조회 범위"
                    value={allTasks ? "all" : "period"}
                    onChange={(e) => setAllTasks(e.target.value === "all")}
                  >
                    <option value="period">선택 기간의 업무</option>
                    <option value="all">전체 업무 계층</option>
                  </select>
                  <div className="segmented" aria-label="업무 통계 기간">
                    {Object.entries(PERIODS).map(([k, v]) => (
                      <button
                        key={k}
                        aria-pressed={taskPeriod === k}
                        className={taskPeriod === k ? "selected" : ""}
                        onClick={() => setTaskPeriod(k as Task["period"])}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                  <input
                    aria-label="업무 기준일"
                    type="date"
                    value={taskDate}
                    onChange={(e) => {
                      if (e.target.value) setTaskDate(e.target.value);
                    }}
                  />
                  <select
                    aria-label="담당자 필터"
                    value={taskOwner}
                    onChange={(e) => setTaskOwner(e.target.value)}
                  >
                    <option value="전체">전체 담당자</option>
                    {[...PEOPLE, "공동"].map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                  <select
                    aria-label="업무 상태 필터"
                    value={taskStatus}
                    onChange={(e) => setTaskStatus(e.target.value)}
                  >
                    <option value="전체">전체 진행 상태</option>
                    {Object.entries(STATUSES)
                      .filter(([k]) => k !== "cancelled")
                      .map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                  </select>
                </div>
                <div className="summary-strip">
                  <div>
                    <small>대상 업무</small>
                    <strong>{taskSummary.total}건</strong>
                  </div>
                  <div>
                    <small>완료 업무</small>
                    <strong>{taskSummary.done}건</strong>
                  </div>
                  <div>
                    <small>남은 업무</small>
                    <strong>{taskSummary.total - taskSummary.done}건</strong>
                  </div>
                  <div>
                    <small>완료율</small>
                    <strong>{taskSummary.percent}%</strong>
                  </div>
                </div>
                <section className="panel full-panel">
                  <div className="panel-head">
                    <div>
                      <h2>
                        {allTasks
                          ? "전체 업무 계층"
                          : PERIODS[taskPeriod] + " 업무 계층"}
                      </h2>
                      <small>
                        {allTasks
                          ? "전체 기간 · 통계는 선택한 기간 기준"
                          : taskStart +
                            " ~ " +
                            taskEnd +
                            " · 기한 기준 · 취소 제외"}
                      </small>
                    </div>
                  </div>
                  <TaskTree
                    tasks={state.tasks}
                    visible={visibleTasks}
                    busy={busy}
                    onEdit={(t) => taskDialog(t)}
                    onToggle={(task, done) => {
                      void save({
                        ...state,
                        tasks: state.tasks.map((t) =>
                          t.id === task.id
                            ? {
                                ...t,
                                status: done ? "done" : "todo",
                                completedAt: done
                                  ? new Date().toISOString()
                                  : null,
                              }
                            : t,
                        ),
                      });
                    }}
                    onChild={(parent) =>
                      taskDialog(undefined, {
                        type: parent.type === "epic" ? "task" : "subtask",
                        parentId: parent.id,
                      })
                    }
                    onDelete={(task) => {
                      setDeletion({ type: "task", id: task.id });
                      setDialog("delete");
                    }}
                  />
                  <p className="hint panel-hint">
                    에픽 → 태스크 → 서브태스크 순서입니다. 각 단계는 한 건으로
                    집계합니다. 흐리게 표시한 상위 업무는 조회 조건 밖이며,
                    통계에서 제외합니다.
                  </p>
                  <details className="cancelled">
                    <summary>취소한 업무</summary>
                    {state.tasks
                      .filter(
                        (t) =>
                          t.status === "cancelled" &&
                          t.date >= taskStart &&
                          t.date <= taskEnd &&
                          (taskOwner === "전체" || t.assignee === taskOwner),
                      )
                      .map((t) => (
                        <button
                          key={t.id}
                          className="cancelled-task"
                          onClick={() => taskDialog(t)}
                        >
                          {t.title} · {t.assignee} · {t.date}
                        </button>
                      ))}
                  </details>
                </section>
              </>
            )}

            {tab === "reports" && (
              <>
                <div className="summary-strip">
                  <div>
                    <small>지출 합계 · 환불 차감</small>
                    <strong>{won(monthly.expense)}</strong>
                  </div>
                  <div>
                    <small>사업 매출</small>
                    <strong>{won(monthly.businessRevenue)}</strong>
                  </div>
                  <div>
                    <small>사업 비용</small>
                    <strong>{won(monthly.businessCost)}</strong>
                  </div>
                  <div>
                    <small>
                      {monthly.pending || unverified.length
                        ? "잠정 사업 손익"
                        : "확정 사업 손익"}
                    </small>
                    <strong>{won(monthly.profit)}</strong>
                  </div>
                </div>
                <p className="hint">
                  {monthStart} ~ {monthEnd} · 확인된 거래의 사업 귀속 금액
                  기준입니다. 초기 자금과 기타 입출금은 사업 손익에서
                  제외합니다.
                  {monthly.pending > 0 &&
                    ` 용도 미정 ${won(monthly.pending)}은 사업 손익에서 제외되어 있습니다.`}
                </p>
                <ReportCharts state={state} start={monthStart} end={monthEnd} />
                <div className="report-grid">
                  <section className="panel">
                    <div className="panel-head">
                      <h2>분류별 합계와 상세</h2>
                      <small>단위 원</small>
                    </div>
                    {state.categories
                      .filter((c) => !c.parentId)
                      .map((c) => {
                        const lines = monthly.rows
                          .filter(
                            (t) => t.kind === "expense" || t.kind === "refund",
                          )
                          .flatMap((t) =>
                            t.lines
                              .filter(
                                (l) =>
                                  rootCategory(state.categories, l.categoryId)
                                    ?.id === c.id,
                              )
                              .map((l) => ({
                                ...l,
                                amount:
                                  (t.kind === "refund" ? -1 : 1) * l.amount,
                                merchant: t.merchant,
                                date: t.date,
                              })),
                          );
                        const sum = lines.reduce((n, l) => n + l.amount, 0);
                        return (
                          <details className="report-category" key={c.id}>
                            <summary>
                              <span>{c.name}</span>
                              <b>{won(sum)}</b>
                            </summary>
                            {state.categories
                              .filter((x) => x.parentId === c.id)
                              .map((sub) => (
                                <div className="sub-total" key={sub.id}>
                                  <span>{sub.name}</span>
                                  <b>
                                    {won(
                                      lines
                                        .filter((l) => l.categoryId === sub.id)
                                        .reduce((n, l) => n + l.amount, 0),
                                    )}
                                  </b>
                                </div>
                              ))}
                            {lines.map((l, i) => (
                              <div className="report-line" key={i}>
                                <span>
                                  {l.date} · {l.merchant}
                                  <small>
                                    {l.name} · {l.owner}
                                  </small>
                                </span>
                                <b>{won(l.amount)}</b>
                              </div>
                            ))}
                            {!lines.length && <Empty />}
                          </details>
                        );
                      })}
                    <div className="sub-total">
                      <span>미분류 지출</span>
                      <b>{won(monthly.categories["미분류"] ?? 0)}</b>
                    </div>
                  </section>
                  <div className="report-stack">
                    <section className="panel">
                      <div className="panel-head">
                        <h2>귀속별 지출</h2>
                        <small>공동 금액 별도 집계</small>
                      </div>
                      {Object.entries(monthly.owners).map(([name, amount]) => (
                        <div className="sub-total" key={name}>
                          <span>{name}</span>
                          <b>{won(amount)}</b>
                        </div>
                      ))}
                      <h3 className="inner-heading">쇼핑 지출</h3>
                      {OWNERS.map((o) => (
                        <div className="sub-total" key={o}>
                          <span>{o}</span>
                          <b>
                            {won(
                              monthly.rows
                                .filter(
                                  (t) =>
                                    t.kind === "expense" || t.kind === "refund",
                                )
                                .flatMap((t) =>
                                  t.lines.map((l) => ({
                                    ...l,
                                    amount:
                                      (t.kind === "refund" ? -1 : 1) * l.amount,
                                  })),
                                )
                                .filter(
                                  (l) =>
                                    l.owner === o &&
                                    rootCategory(state.categories, l.categoryId)
                                      ?.name === "쇼핑",
                                )
                                .reduce((n, l) => n + l.amount, 0),
                            )}
                          </b>
                        </div>
                      ))}
                    </section>
                    <section className="panel">
                      <div className="panel-head">
                        <h2>계좌 잔액과 입출금</h2>
                        <small>{monthEnd} 기준</small>
                      </div>
                      {state.accounts.map((a) => (
                        <div className="sub-total" key={a.id}>
                          <span>
                            {a.name}
                            <small>기초 기준일 {a.openingDate}</small>
                          </span>
                          <b>
                            {balance(state, a.id, monthEnd) === null
                              ? "기초 잔액 미확인"
                              : won(balance(state, a.id, monthEnd)!)}
                          </b>
                        </div>
                      ))}
                      <div className="sub-total">
                        <span>기간 입금</span>
                        <b>{won(monthly.inflow)}</b>
                      </div>
                      <div className="sub-total">
                        <span>기간 출금</span>
                        <b>{won(monthly.outflow)}</b>
                      </div>
                      <p className="hint panel-hint">
                        잔액은 기초 잔액부터 기준일까지의 확인된 입출금을
                        반영합니다.
                      </p>
                    </section>
                  </div>
                </div>
                <section className="panel project-panel">
                  <div className="panel-head">
                    <div>
                      <h2>3주 프로젝트</h2>
                      <small>
                        {project
                          ? `${state.settings.projectStart} ~ ${state.settings.projectEnd} · 21일`
                          : "프로젝트 기간 미정"}
                      </small>
                    </div>
                    <button
                      className="text-button"
                      onClick={() => setTab("settings")}
                    >
                      기간 설정 <ChevronRight size={14} />
                    </button>
                  </div>
                  {project ? (
                    <div className="summary-strip">
                      <div>
                        <small>이호섭 · 확인한 투입 자금</small>
                        <strong>{capitalLabel("이호섭")}</strong>
                      </div>
                      <div>
                        <small>박서윤 · 확인한 투입 자금</small>
                        <strong>{capitalLabel("박서윤")}</strong>
                      </div>
                      <div>
                        <small>사업 매출 / 비용</small>
                        <strong className="compact-value">
                          {won(project.businessRevenue)} /{" "}
                          {won(project.businessCost)}
                        </strong>
                      </div>
                      <div>
                        <small>
                          {project.pending || projectUnverified
                            ? "잠정 순이익"
                            : "확인한 사업 순이익"}
                        </small>
                        <strong>{won(project.profit)}</strong>
                      </div>
                    </div>
                  ) : (
                    <p className="hint panel-hint">
                      두 사람의 초기 자금은 아직 확인되지 않았습니다. 실제 입금
                      확인 후 ‘초기 자금’으로 기록합니다.
                    </p>
                  )}
                </section>
              </>
            )}

            {tab === "settings" && (
              <div className="settings-grid">
                <section className="panel">
                  <div className="panel-head">
                    <h2>지출 분류</h2>
                    <button
                      className="text-button"
                      onClick={() => {
                        setCategoryParent(null);
                        setDialog("category");
                      }}
                    >
                      <Plus size={15} />
                      대분류 추가
                    </button>
                  </div>
                  {state.categories
                    .filter((c) => !c.parentId)
                    .map((c) => (
                      <div className="category-setting" key={c.id}>
                        <div className="row">
                          <h3>{c.name}</h3>
                          <button
                            className="text-button"
                            onClick={() => {
                              setCategoryParent(c.id);
                              setDialog("category");
                            }}
                          >
                            <Plus size={13} />
                            소분류 추가
                          </button>
                        </div>
                        <div className="category-tags">
                          {state.categories
                            .filter((x) => x.parentId === c.id)
                            .map((x) => (
                              <span key={x.id}>{x.name}</span>
                            ))}
                        </div>
                        {c.name === "담배값" && (
                          <p className="hint">기준 단가 1갑 4,800원 · 20개비</p>
                        )}
                      </div>
                    ))}
                </section>
                <div className="report-stack">
                  <section className="panel">
                    <div className="panel-head">
                      <h2>장부 계좌</h2>
                      <button
                        className="text-button"
                        onClick={() => {
                          setAccountEdit(undefined);
                          setDialog("account");
                        }}
                      >
                        <Plus size={15} />
                        계좌 추가
                      </button>
                    </div>
                    {state.accounts.map((a) => (
                      <button
                        className="account-row"
                        key={a.id}
                        onClick={() => {
                          setAccountEdit(a);
                          setDialog("account");
                        }}
                      >
                        <span>
                          <strong>{a.name}</strong>
                          <small>
                            {a.openingDate} · 기초 잔액{" "}
                            {a.openingBalance === null
                              ? "미확인"
                              : won(a.openingBalance)}
                          </small>
                        </span>
                        <Pencil size={16} />
                      </button>
                    ))}
                    <p className="hint panel-hint">
                      기초 잔액은 최초 거래 직전의 확인된 금액입니다. 초기
                      자금을 기초 잔액과 거래에 중복 기록하지 않습니다.
                    </p>
                  </section>
                  {live && <PhoneReminder key={member} client={authClient()!} />}
                  <SettingsForm
                    state={state}
                    busy={busy}
                    member={member}
                    live={live}
                    onSave={save}
                  />
                  <section className="panel">
                    <div className="panel-head">
                      <h2>장부 보관</h2>
                      <LockKeyhole size={17} />
                    </div>
                    <p className="hint panel-hint">
                      {live
                        ? "이호섭과 박서윤의 허용된 계정만 실제 장부에 접근합니다."
                        : "체험 기록은 이 브라우저에만 보관합니다. 실제 장부는 로그인 후 별도로 보관합니다."}
                    </p>
                    <div className="settings-actions">
                      <button onClick={exportData}>
                        <Download size={15} />
                        장부 내보내기
                      </button>
                      {live ? (
                        <button
                          disabled={busy}
                          onClick={() =>
                            void loadReal()
                              .then(() => setNotice("최신 장부 확인 완료"))
                              .catch((e) => setError(e.message))
                          }
                        >
                          <RefreshCw size={15} />
                          최신 장부
                        </button>
                      ) : (
                        <button
                          disabled={busy}
                          onClick={() => void save(emptyState())}
                        >
                          <RefreshCw size={15} />
                          체험 데이터 초기화
                        </button>
                      )}
                    </div>
                  </section>
                </div>
              </div>
            )}
            <footer className="page-footer">
              <span>
                PungMu <span>·</span> 이호섭과 박서윤의 공간
              </span>
              <span>한국 시간 · 금액 단위 원</span>
            </footer>
          </main>
        </div>
        {dialog === "transaction" && (
          <TransactionForm
            state={state}
            initial={editTransaction}
            busy={busy}
            onClose={() => setDialog(null)}
            onSave={(t) =>
              save({
                ...state,
                transactions: [
                  ...state.transactions.filter((x) => x.id !== t.id),
                  t,
                ],
              })
            }
          />
        )}
        {dialog === "task" && (
          <TaskForm
            initial={editTask}
            tasks={state.tasks}
            defaults={taskDefaults}
            busy={busy}
            onClose={() => setDialog(null)}
            onSave={(t) =>
              save({
                ...state,
                tasks: [...state.tasks.filter((x) => x.id !== t.id), t],
              })
            }
          />
        )}
        {dialog === "category" && (
          <CategoryForm
            state={state}
            parent={categoryParent}
            busy={busy}
            onClose={() => setDialog(null)}
            onSave={(c) =>
              save({ ...state, categories: [...state.categories, c] })
            }
          />
        )}
        {dialog === "account" && (
          <AccountForm
            initial={accountEdit}
            busy={busy}
            onClose={() => setDialog(null)}
            onSave={(a) =>
              save({
                ...state,
                accounts: [...state.accounts.filter((x) => x.id !== a.id), a],
              })
            }
          />
        )}
        {dialog === "login" && (
          <LoginForm
            configured={configured}
            onClose={() => setDialog(null)}
            onLogin={async (email, password) => {
              const supa = authClient();
              if (!supa) throw new Error("실제 장부 연결 설정이 필요합니다.");
              const { error } = await supa.auth.signInWithPassword({
                email,
                password,
              });
              if (error) throw new Error("이메일과 비밀번호를 확인해 주세요.");
              try {
                await loadReal();
                setTab("home");
              } catch (e) {
                await supa.auth.signOut();
                throw e;
              }
              setDialog(null);
            }}
          />
        )}
        {dialog === "delete" && deletion && (
          <Modal title="기록 삭제" onClose={() => setDialog(null)}>
            <p>
              선택한 {deletion.type === "transaction" ? "거래" : "할 일"}의 삭제
              확인
            </p>
            <p className="hint">
              삭제한 기록은 현재 장부와 통계에서 제외됩니다.
            </p>
            <button
              className="primary full"
              disabled={busy}
              onClick={async () => {
                const next =
                  deletion.type === "transaction"
                    ? {
                        ...state,
                        transactions: state.transactions.filter(
                          (t) => t.id !== deletion.id,
                        ),
                      }
                    : {
                        ...state,
                        tasks: state.tasks.filter((t) => t.id !== deletion.id),
                      };
                if (await save(next)) setDialog(null);
              }}
            >
              삭제 확인
            </button>
          </Modal>
        )}
      </div>
    </SaveErrorContext.Provider>
  );
}

function LoginForm({
  configured,
  onLogin,
  onClose,
}: {
  configured: boolean;
  onLogin: (email: string, password: string) => Promise<void>;
  onClose: () => void;
}) {
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <Modal title="실제 장부 로그인" onClose={onClose}>
      {configured ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              await onLogin(email, password);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <p className="hint">
            이호섭과 박서윤의 허용된 계정만 접근할 수 있습니다.
          </p>
          <Field label="이메일">
            <input
              required
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label="비밀번호">
            <input
              required
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <ErrorText message={error} />
          <button disabled={busy} className="primary full">
            {busy ? "로그인 중" : "로그인"}
          </button>
        </form>
      ) : (
        <>
          <div className="connection-note">
            <LockKeyhole size={26} />
            <h3>실제 장부 연결 전</h3>
            <p>현재는 체험 장부만 사용할 수 있습니다.</p>
            <p>
              두 사람의 계정과 저장소 연결 후 실제 기록을 시작할 수 있습니다.
            </p>
          </div>
          <button className="primary full" onClick={onClose}>
            체험 장부
          </button>
        </>
      )}
    </Modal>
  );
}
function CategoryForm({
  state,
  parent,
  busy,
  onClose,
  onSave,
}: {
  state: State;
  parent: string | null;
  busy: boolean;
  onClose: () => void;
  onSave: (c: Category) => Promise<boolean>;
}) {
  const [name, setName] = useState(""),
    [error, setError] = useState("");
  return (
    <Modal title={parent ? "소분류 추가" : "대분류 추가"} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            state.categories.some(
              (c) => c.parentId === parent && c.name === name.trim(),
            )
          ) {
            setError("같은 위치에 동일한 분류가 있습니다.");
            return;
          }
          if (
            await onSave({
              id: uid(),
              name: name.trim(),
              parentId: parent,
              archived: false,
            })
          )
            onClose();
        }}
      >
        {parent && (
          <p className="hint">
            대분류: {state.categories.find((c) => c.id === parent)?.name}
          </p>
        )}
        <Field label="분류명">
          <input
            required
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <ErrorText message={error} />
        <button disabled={busy} className="primary full">
          분류 저장
        </button>
      </form>
    </Modal>
  );
}
function AccountForm({
  initial,
  busy,
  onClose,
  onSave,
}: {
  initial?: State["accounts"][number];
  busy: boolean;
  onClose: () => void;
  onSave: (a: State["accounts"][number]) => Promise<boolean>;
}) {
  const [a, setA] = useState(
    initial ?? {
      id: uid(),
      name: "",
      openingBalance: null,
      openingDate: today(),
    },
  );
  return (
    <Modal title={initial ? "계좌 수정" : "계좌 추가"} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await onSave(a)) onClose();
        }}
      >
        <Field label="계좌명">
          <input
            required
            maxLength={120}
            value={a.name}
            onChange={(e) => setA({ ...a, name: e.target.value })}
          />
        </Field>
        <Field label="기초 잔액 기준일">
          <input
            required
            type="date"
            value={a.openingDate}
            onChange={(e) => setA({ ...a, openingDate: e.target.value })}
          />
        </Field>
        <Field label="기초 잔액 (원)">
          <input
            type="number"
            min={0}
            step={1}
            max={1000000000000}
            value={a.openingBalance ?? ""}
            onChange={(e) =>
              setA({
                ...a,
                openingBalance:
                  e.target.value === "" ? null : Number(e.target.value),
              })
            }
            placeholder="미확인 금액은 빈칸"
          />
        </Field>
        <p className="hint">
          기준일의 첫 거래 직전 잔액입니다. 빈칸은 미확인 상태로 유지합니다.
        </p>
        <button disabled={busy} className="primary full">
          계좌 저장
        </button>
      </form>
    </Modal>
  );
}
function SettingsForm({
  state,
  busy,
  onSave,
  member,
  live,
}: {
  state: State;
  busy: boolean;
  onSave: (s: State) => Promise<boolean>;
  member: string;
  live: boolean;
}) {
  const [settings, setSettings] = useState(state.settings);
  useEffect(() => setSettings(state.settings), [state.settings]);
  return (
    <form
      className="panel"
      onSubmit={async (e) => {
        e.preventDefault();
        await onSave({ ...state, settings });
      }}
    >
      <fieldset disabled={busy}>
        <div className="panel-head">
          <h2>프로젝트와 분류 기준</h2>
          <SlidersHorizontal size={17} />
        </div>
        <div className="settings-form">
          <div className="form-grid">
            <Field label="프로젝트 시작일">
              <input
                type="date"
                value={settings.projectStart ?? ""}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    projectStart: e.target.value || null,
                  })
                }
              />
            </Field>
            <Field label="프로젝트 종료일">
              <input
                type="date"
                value={settings.projectEnd ?? ""}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    projectEnd: e.target.value || null,
                  })
                }
              />
            </Field>
          </div>
          <p className="hint">시작일과 종료일을 포함한 21일 · 2026년 기준</p>
          <Field label="장 본 술 안분 기준">
            <textarea
              maxLength={1000}
              value={settings.alcoholRule}
              onChange={(e) =>
                setSettings({ ...settings, alcoholRule: e.target.value })
              }
              placeholder="미정 · 사용자 지정 후 적용"
            />
          </Field>
          <Field label="간술 상세 기준">
            <textarea
              maxLength={1000}
              value={settings.gansulRule}
              onChange={(e) =>
                setSettings({ ...settings, gansulRule: e.target.value })
              }
              placeholder="식사만 하기로 했으나 불가피하게 술을 먹은 상황 · 상세 기준 미정"
            />
          </Field>
          <p className="hint">
            기준을 저장해도 기존 거래 금액과 귀속은 자동으로 변경되지 않습니다.
          </p>
          <h3 className="inner-heading">
            <Bell size={15} />
            매일 가계부 입력 알림
          </h3>
          <p className="hint">
            매일 한국 시간 오후 9시대 이메일 알림입니다. 두 사람은 각자 알림을
            선택합니다.
            {!live && " 체험 장부에서는 실제 이메일을 발송하지 않습니다."}
          </p>
          {PEOPLE.map((p) => (
            <label className="check-field" key={p}>
              <input
                type="checkbox"
                disabled={live && member !== p}
                checked={settings.reminderEnabled[p]}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    reminderEnabled: {
                      ...settings.reminderEnabled,
                      [p]: e.target.checked,
                    },
                  })
                }
              />
              <span>{p} · 매일 입력 알림</span>
            </label>
          ))}
          <p className="hint">
            실제 이메일 발송은 알림 서비스 연결 후 가능합니다.
          </p>
          <button className="primary full">설정 저장</button>
        </div>
      </fieldset>
    </form>
  );
}
