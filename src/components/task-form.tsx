"use client";
import { useState } from "react";
import { Task, PEOPLE, PERIODS, STATUSES, today, uid } from "@/lib/model";
import { Modal, Field } from "./ui";
export default function TaskForm({
  initial,
  onSave,
  onClose,
  busy,
}: {
  initial?: Task;
  onSave: (t: Task) => Promise<boolean>;
  onClose: () => void;
  busy: boolean;
}) {
  const [task, setTask] = useState<Task>(
    initial ?? {
      id: uid(),
      title: "",
      assignee: "이호섭",
      period: "daily",
      date: today(),
      status: "todo",
      note: "",
      completedAt: null,
    },
  );
  const change = (patch: Partial<Task>) => setTask((v) => ({ ...v, ...patch }));
  return (
    <Modal title={initial ? "할 일 수정" : "할 일 기록"} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await onSave(task)) onClose();
        }}
      >
        <fieldset disabled={busy}>
          <div className="form-grid">
            <Field label="할 일" wide>
              <input
                required
                maxLength={120}
                value={task.title}
                onChange={(e) => change({ title: e.target.value })}
                placeholder="예: 주간 매출 정리"
              />
            </Field>
            <Field label="계획 단위">
              <select
                value={task.period}
                onChange={(e) =>
                  change({ period: e.target.value as Task["period"] })
                }
              >
                {Object.entries(PERIODS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="기한">
              <input
                required
                type="date"
                value={task.date}
                onChange={(e) => change({ date: e.target.value })}
              />
            </Field>
            <Field label="담당자">
              <select
                value={task.assignee}
                onChange={(e) =>
                  change({ assignee: e.target.value as Task["assignee"] })
                }
              >
                {[...PEOPLE, "공동"].map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </Field>
            <Field label="진행 상태">
              <select
                value={task.status}
                onChange={(e) =>
                  change({
                    status: e.target.value as Task["status"],
                    completedAt:
                      e.target.value === "done"
                        ? new Date().toISOString()
                        : null,
                  })
                }
              >
                {Object.entries(STATUSES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="업무 메모" wide>
              <textarea
                value={task.note}
                maxLength={1000}
                onChange={(e) => change({ note: e.target.value })}
              />
            </Field>
          </div>
          <p className="hint">
            주간 통계는 월요일~일요일 기준입니다. 공동 업무는 한 건으로
            집계합니다.
          </p>
          <button type="submit" className="primary full">
            {busy ? "저장 중" : "할 일 저장"}
          </button>
        </fieldset>
      </form>
    </Modal>
  );
}
