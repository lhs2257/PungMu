"use client";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  State,
  Transaction,
  Line,
  PEOPLE,
  OWNERS,
  KINDS,
  uid,
  today,
  stateSchema,
  rootCategory,
} from "@/lib/model";
import { Modal, Field, ErrorText, won } from "./ui";
import CategoryPicker from "./category-picker";
export default function TransactionForm({
  state,
  initial,
  defaultDate,
  onDelete,
  member,
  onSave,
  onClose,
  busy,
}: {
  state: State;
  initial?: Transaction;
  defaultDate: string;
  onDelete?: () => Promise<boolean>;
  member: string;
  onSave: (t: Transaction) => Promise<boolean>;
  onClose: () => void;
  busy: boolean;
}) {
  const [t, setT] = useState<Transaction>(
    initial ?? {
      id: uid(),
      date: defaultDate,
      merchant: "",
      kind: "expense",
      amount: 0,
      payer: PEOPLE.find((person) => person === member) ?? PEOPLE[0],
      accountId: state.accounts[0].id,
      verified: defaultDate <= today(),
      relatedId: null,
      lines: [
        {
          id: uid(),
          name: "",
          amount: 0,
          categoryId: null,
          owner: "미정",
          scope: "pending",
          note: "",
          packs: null,
        },
      ],
      note: "",
      createdAt: new Date().toISOString(),
    },
  );
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const change = (patch: Partial<Transaction>) =>
    setT((v) => ({ ...v, ...patch }));
  const line = (id: string, patch: Partial<Line>) =>
    change({
      lines: t.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    });
  const total = t.lines.reduce((sum, l) => sum + l.amount, 0),
    refund = t.kind === "refund" || t.kind === "salesRefund";
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (deleting) return;
    setError("");
    const transaction = {
      ...t,
      amount: total,
      merchant: t.merchant.trim() || t.lines[0].name.trim(),
    };
    const result = stateSchema.safeParse({
      ...state,
      transactions: [
        ...state.transactions.filter((x) => x.id !== t.id),
        transaction,
      ],
    });
    if (!result.success) {
      setError(result.error.issues[0].message);
      return;
    }
    if (await onSave(transaction)) onClose();
  }
  return (
    <Modal title={initial ? "거래 수정" : "지출·입금 기록"} onClose={onClose}>
      <form className="entry-form" onSubmit={submit}>
        <fieldset disabled={busy}>
          <div className="form-grid">
            <Field label="거래 구분">
              <select
                value={t.kind}
                onChange={(e) =>
                  change({
                    kind: e.target.value as Transaction["kind"],
                    relatedId: null,
                  })
                }
              >
                {Object.entries(KINDS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="거래 날짜">
              <input
                type="date"
                required
                value={t.date}
                onChange={(e) => {
                  const date = e.target.value;
                  change({
                    date,
                    verified: date > today() ? false : t.verified,
                  });
                }}
              />
            </Field>
            {refund && (
              <Field label="원래 거래" wide>
                <select
                  required
                  value={t.relatedId ?? ""}
                  onChange={(e) => {
                    const original = state.transactions.find(
                      (o) => o.id === e.target.value,
                    );
                    change({
                      relatedId: e.target.value || null,
                      ...(original
                        ? {
                            merchant: original.merchant,
                            payer: original.payer,
                            accountId: original.accountId,
                            lines: original.lines.map((l) => ({
                              ...l,
                              id: uid(),
                            })),
                          }
                        : {}),
                    });
                  }}
                >
                  <option value="">원래 거래 선택</option>
                  {state.transactions
                    .filter(
                      (o) =>
                        o.kind ===
                        (t.kind === "refund" ? "expense" : "revenue"),
                    )
                    .map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.date} · {o.merchant} · {won(o.amount)}
                      </option>
                    ))}
                </select>
              </Field>
            )}
          </div>
          <div className="receipt-lines">
            {t.lines.map((l, i) => {
              const root = rootCategory(state.categories, l.categoryId);
              const defaultBudget =
                root?.name === "식비"
                  ? "식비·장보기"
                  : root?.name === "생활비"
                    ? "기타 생활비"
                    : null;
              return (
                <div className="receipt-line" key={l.id}>
                  <div className="section-label">
                    <h4>{t.lines.length > 1 ? `품목 ${i + 1}` : "품목"}</h4>
                    {t.lines.length > 1 && (
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`품목 ${i + 1} 삭제`}
                        onClick={() =>
                          change({
                            lines: t.lines.filter((x) => x.id !== l.id),
                          })
                        }
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                  <div className="form-grid">
                    <Field label="품목명">
                      <input
                        required
                        maxLength={120}
                        value={l.name}
                        placeholder="예: 식재료, 장 본 술"
                        onChange={(e) => line(l.id, { name: e.target.value })}
                      />
                    </Field>
                    <Field label="품목 금액 (원)">
                      <input
                        type="number"
                        required
                        min={0}
                        max={1000000000000}
                        step={1}
                        value={l.amount || ""}
                        onChange={(e) =>
                          line(l.id, { amount: Number(e.target.value) })
                        }
                      />
                    </Field>
                    <CategoryPicker
                      categories={state.categories}
                      value={l.categoryId}
                      onChange={(categoryId) =>
                        line(l.id, {
                          categoryId,
                          ...(root?.name === "담배" &&
                          rootCategory(state.categories, categoryId)?.id !==
                            root.id
                            ? { packs: null }
                            : {}),
                        })
                      }
                    />
                  </div>
                  {defaultBudget &&
                    l.categoryId === root?.id &&
                    l.scope !== "business" &&
                    (t.kind === "expense" || t.kind === "refund") && (
                      <p className="hint">
                        소분류 미선택 시 {defaultBudget} 예산 반영
                      </p>
                    )}
                  <details className="transaction-details">
                    <summary>
                      품목 세부 정보{" "}
                      <small>
                        {l.owner} ·{" "}
                        {l.scope === "business"
                          ? "사업"
                          : l.scope === "household"
                            ? "가계"
                            : "용도 미정"}
                      </small>
                    </summary>
                    <div className="form-grid">
                      <Field label="비용 귀속">
                        <select
                          value={l.owner}
                          onChange={(e) =>
                            line(l.id, {
                              owner: e.target.value as Line["owner"],
                            })
                          }
                        >
                          {OWNERS.map((o) => (
                            <option key={o}>{o}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="금액 용도">
                        <select
                          value={l.scope}
                          onChange={(e) =>
                            line(l.id, {
                              scope: e.target.value as Line["scope"],
                            })
                          }
                        >
                          <option value="pending">미정</option>
                          <option value="household">가계</option>
                          <option value="business">사업</option>
                        </select>
                      </Field>
                      {root?.name === "담배" && (
                        <Field label="담배 수량 (갑)">
                          <input
                            type="number"
                            min={0}
                            step={0.05}
                            value={l.packs ?? ""}
                            onChange={(e) =>
                              line(l.id, {
                                packs:
                                  e.target.value === ""
                                    ? null
                                    : Number(e.target.value),
                              })
                            }
                          />
                          <small>
                            1갑 4,800원 · 20개비 기준. 실제 금액은 별도
                            기록합니다.
                          </small>
                        </Field>
                      )}
                      <Field label="품목 메모" wide>
                        <input
                          maxLength={500}
                          value={l.note}
                          onChange={(e) => line(l.id, { note: e.target.value })}
                          placeholder="안분 기준·확인 사항"
                        />
                      </Field>
                    </div>
                  </details>
                </div>
              );
            })}
          </div>
          <button
            type="button"
            className="text-button transaction-add-line"
            disabled={t.lines.length >= 100}
            onClick={() =>
              change({
                lines: [
                  ...t.lines,
                  {
                    id: uid(),
                    name: "",
                    amount: 0,
                    categoryId: null,
                    owner: "미정",
                    scope: "pending",
                    note: "",
                    packs: null,
                  },
                ],
              })
            }
          >
            <Plus size={15} />
            품목 추가
          </button>
          <p className="line-total">
            총액 <strong>{won(total)}</strong>
          </p>
          <details className="transaction-details" open={!!initial}>
            <summary>
              거래 세부 정보{" "}
              <small>
                {t.payer} ·{" "}
                {state.accounts.find((a) => a.id === t.accountId)?.name}
              </small>
            </summary>
            <div className="form-grid">
              <Field label="사용처·입금처">
                <input
                  maxLength={120}
                  placeholder="비워 두면 첫 품목명 사용"
                  value={t.merchant}
                  onChange={(e) => change({ merchant: e.target.value })}
                />
              </Field>
              <Field
                label={
                  ["revenue", "capital", "deposit", "refund"].includes(t.kind)
                    ? "입금자"
                    : "결제자"
                }
              >
                <select
                  value={t.payer}
                  onChange={(e) =>
                    change({ payer: e.target.value as Transaction["payer"] })
                  }
                >
                  {PEOPLE.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </Field>
              <Field label="장부 계좌">
                <select
                  value={t.accountId}
                  onChange={(e) => change({ accountId: e.target.value })}
                >
                  {state.accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="거래 메모">
              <textarea
                maxLength={1000}
                value={t.note}
                onChange={(e) => change({ note: e.target.value })}
              />
            </Field>
          </details>
          <label className="check-field">
            <input
              type="checkbox"
              disabled={t.date > today()}
              checked={t.verified}
              onChange={(e) => change({ verified: e.target.checked })}
            />
            <span>실제 결제·입금 금액 확인</span>
          </label>
          <p className="hint">
            {t.date > today()
              ? "미래 거래 · 미확인 상태로 저장"
              : t.verified
                ? "지출·입출금·잔액 반영"
                : "미확인 · 합계와 잔액에서 제외"}
          </p>
          <ErrorText message={error} />
          {deleting && initial && onDelete ? (
            <div className="delete-check">
              <p>
                {initial.date} · {initial.merchant} · {won(initial.amount)} 삭제
              </p>
              <div className="entry-buttons">
                <button type="button" onClick={() => setDeleting(false)}>
                  취소
                </button>
                <button
                  className="danger"
                  type="button"
                  onClick={async () => {
                    if (await onDelete()) onClose();
                  }}
                >
                  삭제 확인
                </button>
              </div>
            </div>
          ) : (
            <div className="entry-buttons">
              {onDelete && (
                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    setDeleting(true);
                  }}
                >
                  <Trash2 size={15} />
                  삭제
                </button>
              )}
              <button className="primary" type="submit">
                {busy ? "저장 중" : "거래 저장"}
              </button>
            </div>
          )}
        </fieldset>
      </form>
    </Modal>
  );
}
