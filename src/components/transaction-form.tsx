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
} from "@/lib/model";
import { Modal, Field, ErrorText, won } from "./ui";
export default function TransactionForm({
  state,
  initial,
  onSave,
  onClose,
  busy,
}: {
  state: State;
  initial?: Transaction;
  onSave: (t: Transaction) => Promise<boolean>;
  onClose: () => void;
  busy: boolean;
}) {
  const [t, setT] = useState<Transaction>(
    initial ?? {
      id: uid(),
      date: today(),
      merchant: "",
      kind: "expense",
      amount: 0,
      payer: "이호섭",
      accountId: state.accounts[0].id,
      verified: false,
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
    setError("");
    const result = stateSchema.safeParse({
      ...state,
      transactions: [...state.transactions.filter((x) => x.id !== t.id), t],
    });
    if (!result.success) {
      setError(result.error.issues[0].message);
      return;
    }
    if (await onSave(t)) onClose();
  }
  return (
    <Modal title={initial ? "거래 수정" : "지출·입금 기록"} onClose={onClose}>
      <form onSubmit={submit}>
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
                onChange={(e) => change({ date: e.target.value })}
              />
            </Field>
            <Field label="사용처·입금처">
              <input
                required
                maxLength={120}
                placeholder="예: 동네식당"
                value={t.merchant}
                onChange={(e) => change({ merchant: e.target.value })}
              />
            </Field>
            <Field label="총액 (원)">
              <input
                type="number"
                required
                min={1}
                step={1}
                max={1000000000000}
                value={t.amount || ""}
                onChange={(e) => {
                  const amount = Number(e.target.value);
                  change({
                    amount,
                    ...(t.lines.length === 1
                      ? { lines: [{ ...t.lines[0], amount }] }
                      : {}),
                  });
                }}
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
                            amount: original.amount,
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
          <div className="section-label">
            <h3>영수증 품목</h3>
            <button
              type="button"
              className="text-button"
              onClick={() =>
                change({
                  lines: [
                    ...t.lines,
                    {
                      id: uid(),
                      name: "",
                      amount: Math.max(0, t.amount - total),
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
          </div>
          <p className="hint">
            혼합 영수증은 품목별로 구분합니다. 안분이 미정인 금액은 귀속 또는
            용도를 ‘미정’으로 유지합니다.
          </p>
          <div className="receipt-lines">
            {t.lines.map((l, i) => {
              const root = state.categories.find(
                (c) =>
                  c.id ===
                  (state.categories.find((c) => c.id === l.categoryId)
                    ?.parentId ?? l.categoryId),
              );
              return (
                <div className="receipt-line" key={l.id}>
                  <div className="section-label">
                    <h4>품목 {i + 1}</h4>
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
                        step={1}
                        value={l.amount || ""}
                        onChange={(e) =>
                          line(l.id, { amount: Number(e.target.value) })
                        }
                      />
                    </Field>
                    <Field label="대분류">
                      <select
                        value={root?.id ?? ""}
                        onChange={(e) =>
                          line(l.id, { categoryId: e.target.value || null })
                        }
                      >
                        <option value="">미분류</option>
                        {state.categories
                          .filter((c) => !c.parentId && !c.archived)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                      </select>
                    </Field>
                    <Field label="소분류">
                      <select
                        value={
                          l.categoryId !== root?.id ? (l.categoryId ?? "") : ""
                        }
                        onChange={(e) =>
                          line(l.id, {
                            categoryId: e.target.value || root?.id || null,
                          })
                        }
                      >
                        <option value="">소분류 미정</option>
                        {state.categories
                          .filter((c) => c.parentId === root?.id && !c.archived)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                      </select>
                    </Field>
                    <Field label="비용 귀속">
                      <select
                        value={l.owner}
                        onChange={(e) =>
                          line(l.id, { owner: e.target.value as Line["owner"] })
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
                          line(l.id, { scope: e.target.value as Line["scope"] })
                        }
                      >
                        <option value="pending">미정</option>
                        <option value="household">가계</option>
                        <option value="business">사업</option>
                      </select>
                    </Field>
                    {root?.name === "담배값" && (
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
                </div>
              );
            })}
          </div>
          <p className={"line-total" + (t.amount !== total ? " mismatch" : "")}>
            품목 합계 {won(total)}{" "}
            <span>총액과 차이 {won(t.amount - total)}</span>
          </p>
          <Field label="거래 메모">
            <textarea
              maxLength={1000}
              value={t.note}
              onChange={(e) => change({ note: e.target.value })}
            />
          </Field>
          <label className="check-field">
            <input
              type="checkbox"
              checked={t.verified}
              onChange={(e) => change({ verified: e.target.checked })}
            />
            <span>실제 결제·입금 금액 확인</span>
          </label>
          <p className="hint">확인한 거래만 지출·입출금·잔액에 반영합니다.</p>
          <ErrorText message={error} />
          <button className="primary full" type="submit">
            {busy ? "저장 중" : "거래 저장"}
          </button>
        </fieldset>
      </form>
    </Modal>
  );
}
