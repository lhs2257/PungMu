"use client";
import { useState } from "react";
import {
  Task,
  PEOPLE,
  PERIODS,
  STATUSES,
  TASK_TYPES,
  today,
  uid,
} from "@/lib/model";
import { parentCandidates, taskPath, TaskDefaults } from "@/lib/task-tree";
import { Modal, Field } from "./ui";
export default function TaskForm({
  initial,
  onSave,
  onClose,
  busy,
  tasks,
  defaults,
}: {
  initial?: Task;
  onSave: (t: Task) => Promise<boolean>;
  onClose: () => void;
  busy: boolean;
  tasks: Task[];
  defaults?: TaskDefaults;
}) {
  const [task, setTask] = useState<Task>(
    initial ?? {
      id: uid(),
      type: defaults?.type ?? "task",
      parentId: defaults?.parentId ?? null,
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
            <Field label="업무 유형">
              <select
                value={task.type}
                onChange={(e) =>
                  change({
                    type: e.target.value as Task["type"],
                    parentId: null,
                  })
                }
              >
                {Object.entries(TASK_TYPES).map(([key, name]) => (
                  <option key={key} value={key}>
                    {name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="상위 업무">
              <select
                disabled={task.type === "epic"}
                required={task.type === "subtask"}
                value={task.parentId ?? ""}
                onChange={(e) => change({ parentId: e.target.value || null })}
              >
                <option value="">
                  {task.type === "epic"
                    ? "최상위 에픽"
                    : task.type === "task"
                      ? "상위 에픽 미지정"
                      : "상위 태스크 선택"}
                </option>
                {parentCandidates(tasks, task.type, task.id).map((parent) => (
                  <option key={parent.id} value={parent.id}>
                    {taskPath(tasks, parent)}
                  </option>
                ))}
              </select>
            </Field>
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
            에픽·태스크·서브태스크의 상태와 기한은 각각 관리합니다. 기존 업무는
            상위 에픽 미지정 태스크로 유지합니다.
          </p>
          <button type="submit" className="primary full">
            {busy ? "저장 중" : "할 일 저장"}
          </button>
        </fieldset>
      </form>
    </Modal>
  );
}
