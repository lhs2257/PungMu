"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import {
  Plus,
  LayoutDashboard,
  BookOpen,
  ChartNoAxesCombined,
  Settings,
  LogOut,
  ChevronRight,
  Download,
  RefreshCw,
  CalendarDays,
  SlidersHorizontal,
  Pencil,
  LockKeyhole,
  Bell,
} from "lucide-react";
import {
  State,
  Transaction,
  Category,
  PEOPLE,
  OWNERS,
  stateSchema,
  uid,
  today,
  periodRange,
  report,
  balance,
  rootCategory,
} from "@/lib/model";
import PasswordSettings from "./password-settings";
import { MonthlyBudget } from "./monthly-budget";
import { withBudgetCategories } from "@/lib/monthly-budget";
import { SpendingPie } from "./spending-pie";
import PhoneReminder from "./phone-reminder";
import TransactionForm from "./transaction-form";
import ReportCharts from "./report-charts";
import Ledger from "./ledger";
import { emptyFilters, entryDate, ledgerEntries } from "@/lib/ledger";
import { BudgetProgress } from "./monthly-budget";
import { Modal, Field, Empty, ErrorText, SaveErrorContext, won } from "./ui";

type Tab = "home" | "ledger" | "reports" | "settings";
type Dialog = "transaction" | "category" | "account" | null;
const NAV = [
  ["home", "대시보드", LayoutDashboard],
  ["ledger", "가계부", BookOpen],
  ["reports", "월간 통계", ChartNoAxesCombined],
  ["settings", "장부 설정", Settings],
] as const;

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
const TITLES = {
  home: ["", "대시보드"],
  ledger: ["지출과 입금의 기록", "가계부"],
  reports: ["기간별 장부 결산", "월간 통계"],
  settings: ["기록과 알림의 기준", "장부 설정"],
};

export default function Workspace() {
  const [recoveryId, setRecoveryId] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  useEffect(() => {
    const sub = authClient()?.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" && session)
        setRecoveryId(session.user.id);
      else if (!session || event === "SIGNED_IN") setRecoveryId(null);
      setUserId(session?.user.id ?? null);
    });
    return () => sub?.data.subscription.unsubscribe();
  }, []);
  if (!userId) return <LoginForm />;
  if (recoveryId === userId)
    return (
      <main className="login-page">
        <div className="login-card">
          <div className="brand-word">
            PungMu<span>∙</span>
          </div>
          <PasswordSettings
            client={authClient()!}
            recovery={{ userId, done: () => setRecoveryId(null) }}
          />
        </div>
      </main>
    );
  return <PrivateLedger key={userId} userId={userId} />;
}

function PrivateLedger({ userId }: { userId: string }) {
  const [state, setState] = useState<State | null>(null),
    [member, setMember] = useState("");
  const [tab, setTab] = useState<Tab>("home"),
    [month, setMonth] = useState(""),
    [date, setDate] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState<Dialog>(null),
    [editTransaction, setEditTransaction] = useState<Transaction | undefined>();
  const [categoryParent, setCategoryParent] = useState<string | null>(null),
    [accountEdit, setAccountEdit] = useState<
      State["accounts"][number] | undefined
    >(),
    [day, setDay] = useState("");
  const [filters, setFilters] = useState(emptyFilters);
  const revision = useRef(0),
    saving = useRef(false),
    authEpoch = useRef(0);
  async function api(method = "GET", next?: State) {
    const supa = authClient();
    if (!supa) throw new Error("실제 장부 연결 설정이 필요합니다.");
    const {
      data: { session },
    } = await supa.auth.getSession();
    if (session?.user.id !== userId) throw new Error("다시 로그인해 주세요.");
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
    if (response.status === 401 || response.status === 403) {
      setState(null);
      throw Object.assign(new Error("장부 접근 권한을 확인해 주세요."), {
        status: response.status,
      });
    }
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
    if (data.revision >= revision.current) {
      const parsed = stateSchema.parse(data.state);
      setState(parsed);
      revision.current = data.revision;
      setMember(data.member);
    }
  }
  useEffect(() => {
    const d = today();
    setDate(d);
    setMonth(d.slice(0, 7));
    void loadReal().catch((e) => setError(e.message));
    const interval = setInterval(() => {
      setDate(today());
      if (!saving.current && document.visibilityState === "visible")
        void loadReal().catch((e) => setError(e.message));
    }, 30000);
    return () => {
      authEpoch.current++;
      clearInterval(interval);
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
    setError("");
  }, [dialog]);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [tab]);
  async function save(next: State) {
    if (saving.current || !state) return false;
    const parsed = stateSchema.safeParse(withBudgetCategories(next));
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return false;
    }
    saving.current = true;
    setBusy(true);
    setError("");
    const previous = state;
    setState(parsed.data);
    try {
      const data = await api("PUT", parsed.data);
      revision.current = data.revision;
      setNotice("장부 저장 완료");
      return true;
    } catch (e) {
      if (![401, 403].includes((e as { status?: number }).status ?? 0))
        setState(previous);
      setError(e instanceof Error ? e.message : "저장 공간을 확인해 주세요.");
      if ((e as { status?: number }).status === 409) {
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
    const result = await authClient()?.auth.signOut({ scope: "local" });
    if (result?.error) setError("로그아웃 실패. 다시 시도해 주세요.");
  }
  function unchanged(original: Transaction) {
    const current = state?.transactions.find((t) => t.id === original.id);
    if (JSON.stringify(current) === JSON.stringify(original)) return true;
    setError(
      "다른 기기에서 변경된 거래입니다. 창을 닫고 최신 내역을 확인해 주세요.",
    );
    return false;
  }
  function transactionDialog(t?: Transaction) {
    setEditTransaction(t);
    setDialog("transaction");
  }
  function exportData() {
    if (!state) return;
    const blob = new Blob(
      [
        JSON.stringify(
          { mode: "real", exportedAt: new Date().toISOString(), state },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = `PungMu-실제장부-${date}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }
  if (!state || !date)
    return (
      <main className="loading">
        <span className="brand-word">
          PungMu<span>∙</span>
        </span>
        <p>{error || "장부 확인 중"}</p>
        {error && (
          <div>
            <button
              className="text-button"
              onClick={() => {
                setError("");
                void loadReal().catch((e) => setError(e.message));
              }}
            >
              다시 시도
            </button>
            <button className="text-button" onClick={() => void signOut()}>
              로그아웃
            </button>
          </div>
        )}
      </main>
    );
  const [monthStart, monthEnd] = periodRange(month + "-01", "monthly"),
    monthly = report(state, monthStart, monthEnd);
  const categoryTotals = Object.entries(monthly.categories).sort(
    (a, b) => b[1] - a[1],
  );
  const spendLink = (name: string) => {
    const category =
      state.categories.find((c) => !c.parentId && c.name === name)?.id ??
      "uncategorized";
    setFilters({
      ...emptyFilters,
      category,
      kind: "spending",
      verification: "verified",
    });
    setTab("ledger");
  };
  function changeTab(key: Tab) {
    setDay("");
    if (key !== "ledger") setFilters(emptyFilters);
    setTab(key);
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
              changeTab("home");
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
                onClick={() => changeTab(key)}
                aria-current={tab === key ? "page" : undefined}
              >
                <Icon size={19} />
                <span>{label}</span>
              </button>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <div className="members">
              <span className="avatar">호</span>
              <span className="avatar second">서</span>
              <div>
                <strong>이호섭 · 박서윤</strong>
              </div>
            </div>
            <div className="private-note">
              <LockKeyhole size={13} />두 사람의 비공개 장부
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
                changeTab("home");
              }}
            >
              PungMu<span>∙</span>
            </a>
            <div className="topbar-right">
              <span className="mode-badge real">실제 장부</span>
              <button
                className="text-button"
                disabled={busy}
                onClick={() => void signOut()}
              >
                <LogOut size={15} />
                <span>{member} · 로그아웃</span>
              </button>
            </div>
          </header>
          <main>
            <div className={"page-heading " + tab + "-heading"}>
              <div>
                {tab !== "home" && tab !== "ledger" && (
                  <span className="eyebrow">{TITLES[tab][0]}</span>
                )}
                <h1>{TITLES[tab][1]}</h1>
              </div>
              <div className="heading-actions">
                {(tab === "home" || tab === "ledger") && (
                  <button
                    className="primary"
                    onClick={() => transactionDialog()}
                  >
                    <Plus size={17} />
                    내역 추가
                  </button>
                )}
                {(tab === "home" || tab === "reports") && (
                  <label className="month-picker">
                    <CalendarDays size={16} />
                    <input
                      aria-label="조회 월"
                      type="month"
                      required
                      value={month}
                      onChange={(e) => {
                        if (/^\d{4}-\d{2}$/.test(e.target.value))
                          setMonth(e.target.value);
                      }}
                    />
                  </label>
                )}
              </div>
            </div>
            {error && !dialog && (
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
              <div className="dashboard-grid">
                <section className="panel dashboard-spending">
                  <div className="panel-head">
                    <h2>분류별 지출</h2>
                    <button
                      className="text-button"
                      onClick={() => setTab("reports")}
                    >
                      월간 통계 <ChevronRight size={14} />
                    </button>
                  </div>
                  <BudgetProgress
                    state={state}
                    rows={monthly.rows}
                    expense={monthly.expense}
                  />
                  <SpendingPie totals={categoryTotals} onSelect={spendLink} />
                </section>
                <MonthlyBudget
                  state={state}
                  rows={monthly.rows}
                  month={month}
                  compact
                  onDetails={() => setTab("reports")}
                />
              </div>
            )}

            {tab === "ledger" && (
              <Ledger
                state={state}
                today={date}
                month={month}
                changeMonth={setMonth}
                filters={filters}
                setFilters={setFilters}
                day={day}
                selectDay={setDay}
                modalOpen={!!dialog}
                onEdit={transactionDialog}
              />
            )}

            {tab === "reports" && (
              <>
                <MonthlyBudget
                  state={state}
                  rows={monthly.rows}
                  month={month}
                />
                <ReportCharts state={state} start={monthStart} end={monthEnd} />
                <div className="report-grid">
                  <section className="panel">
                    <div className="panel-head">
                      <h2>분류별 합계와 상세</h2>
                      <small>단위 원</small>
                    </div>
                    {state.categories
                      .filter(
                        (c) =>
                          !c.parentId &&
                          (!c.archived || c.name in monthly.categories),
                      )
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
                              .filter(
                                (x) =>
                                  x.parentId === c.id &&
                                  (!x.archived ||
                                    lines.some((l) => l.categoryId === x.id)),
                              )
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
                    .filter((c) => !c.parentId && !c.archived)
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
                            .filter((x) => x.parentId === c.id && !x.archived)
                            .map((x) => (
                              <span key={x.id}>{x.name}</span>
                            ))}
                        </div>
                        {c.name === "담배" && (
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
                  <PasswordSettings client={authClient()!} />
                  <PhoneReminder key={member} client={authClient()!} />
                  <SettingsForm
                    state={state}
                    busy={busy}
                    member={member}
                    onSave={save}
                  />
                  <section className="panel">
                    <div className="panel-head">
                      <h2>장부 보관</h2>
                      <LockKeyhole size={17} />
                    </div>
                    <p className="hint panel-hint">
                      이호섭과 박서윤의 허용된 계정만 실제 장부에 접근합니다.
                    </p>
                    <div className="settings-actions">
                      <button onClick={exportData}>
                        <Download size={15} />
                        장부 내보내기
                      </button>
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
            member={member}
            initial={editTransaction}
            defaultDate={day || entryDate(month, date)}
            busy={busy}
            onClose={() => {
              if (!saving.current) setDialog(null);
            }}
            onDelete={
              editTransaction
                ? () => {
                    if (!unchanged(editTransaction))
                      return Promise.resolve(false);
                    if (
                      state.transactions.some(
                        (t) => t.relatedId === editTransaction.id,
                      )
                    ) {
                      setError("환불이 연결된 원거래는 삭제할 수 없습니다.");
                      return Promise.resolve(false);
                    }
                    return save({
                      ...state,
                      transactions: state.transactions.filter(
                        (x) => x.id !== editTransaction.id,
                      ),
                    });
                  }
                : undefined
            }
            onSave={async (t) => {
              if (editTransaction && !unchanged(editTransaction)) return false;
              const next = {
                ...state,
                transactions: [
                  ...state.transactions.filter((x) => x.id !== t.id),
                  t,
                ],
              };
              if (!(await save(next))) return false;
              const targetMonth = t.date.slice(0, 7);
              setMonth(targetMonth);
              if (day) setDay(t.date);
              if (
                !ledgerEntries(
                  { ...state, transactions: [t] },
                  targetMonth,
                  filters,
                ).length
              )
                setFilters(emptyFilters);
              return true;
            }}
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
      </div>
    </SaveErrorContext.Provider>
  );
}

function LoginForm() {
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <main className="login-page">
      <section className="login-card">
        <div className="login-brand">
          <Image
            src="/push-icon.png"
            alt=""
            width={80}
            height={80}
            unoptimized
          />
          <div className="brand-word">
            PungMu<span>∙</span>
          </div>
        </div>
        <h1>장부 로그인</h1>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              const client = authClient();
              if (!client) throw new Error("로그인 연결 설정이 필요합니다.");
              const { error } = await client.auth.signInWithPassword({
                email: email.trim(),
                password,
              });
              if (error) throw new Error("이메일과 비밀번호를 확인해 주세요.");
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <p className="hint">등록된 두 계정 전용</p>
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
      </section>
    </main>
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
          if (!parent && name.trim() === "미분류") {
            setError("미분류는 분류가 없는 품목에 사용하는 이름입니다.");
            return;
          }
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
}: {
  state: State;
  busy: boolean;
  onSave: (s: State) => Promise<boolean>;
  member: string;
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
          <h2>분류와 알림 기준</h2>
          <SlidersHorizontal size={17} />
        </div>
        <div className="settings-form">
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
          </p>
          {PEOPLE.map((p) => (
            <label className="check-field" key={p}>
              <input
                type="checkbox"
                disabled={member !== p}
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
