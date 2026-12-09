"use client";
import { Plus, Trash2 } from "lucide-react";
import { Task, TASK_TYPES, STATUSES, PERIODS } from "@/lib/model";
import { taskTree } from "@/lib/task-tree";
import { Empty } from "./ui";
export default function TaskTree({
  tasks,
  visible,
  busy,
  onEdit,
  onToggle,
  onChild,
  onDelete,
}: {
  tasks: Task[];
  visible: Task[];
  busy: boolean;
  onEdit: (task: Task) => void;
  onToggle: (task: Task, done: boolean) => void;
  onChild: (task: Task) => void;
  onDelete: (task: Task) => void;
}) {
  const rows = taskTree(tasks, visible);
  return rows.length ? (
    <div
      className="task-tree"
      role="list"
      aria-label="에픽 태스크 서브태스크 계층"
    >
      {rows.map(({ task, depth, context }) => {
        const children = tasks.filter(
          (t) => t.parentId === task.id && t.status !== "cancelled",
        );
        return (
          <div
            className={
              "tree-row " +
              (context ? "context " : "") +
              (task.status === "done" ? "is-done" : "")
            }
            key={task.id}
            role="listitem"
            data-depth={depth}
            data-task-id={task.id}
            style={{ "--depth": depth } as React.CSSProperties}
          >
            <div className="tree-main">
              <input
                type="checkbox"
                aria-label={`${TASK_TYPES[task.type]} ${task.title} 완료`}
                checked={task.status === "done"}
                disabled={busy || context}
                onChange={(e) => onToggle(task, e.target.checked)}
              />
              <button className="task-title" onClick={() => onEdit(task)}>
                <span className={"task-type " + task.type}>
                  {TASK_TYPES[task.type]}
                </span>
                <strong>{task.title}</strong>
                <small>
                  {task.assignee} · {PERIODS[task.period]} · {task.date}
                  {context ? " · 상위 업무 · 조회 조건 밖" : ""}
                </small>
              </button>
              <span className={"status " + task.status}>
                {STATUSES[task.status]}
              </span>
            </div>
            <div className="tree-actions">
              {children.length > 0 && (
                <small>
                  하위 업무 {children.filter((t) => t.status === "done").length}
                  /{children.length}건 완료
                </small>
              )}
              {task.type !== "subtask" && (
                <button
                  disabled={busy}
                  className="text-button"
                  onClick={() => onChild(task)}
                >
                  <Plus size={13} />
                  {task.type === "epic" ? "태스크 추가" : "서브태스크 추가"}
                </button>
              )}
              <button
                disabled={busy}
                className="icon-button"
                aria-label={`${task.title} 삭제`}
                onClick={() => onDelete(task)}
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  ) : (
    <Empty text="해당 조건의 업무 없음" />
  );
}
