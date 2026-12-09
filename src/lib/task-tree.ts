import { Task, TASK_TYPES } from "./model";
export type TaskDefaults = Pick<Task, "type" | "parentId">;
export function parentCandidates(
  tasks: Task[],
  type: Task["type"],
  self?: string,
) {
  if (type === "epic") return [];
  return tasks.filter(
    (t) => t.id !== self && t.type === (type === "task" ? "epic" : "task"),
  );
}
export function taskPath(tasks: Task[], task: Task) {
  const path: string[] = [];
  let current: Task | undefined = task;
  const seen = new Set<string>();
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    path.unshift(`${TASK_TYPES[current.type]} · ${current.title}`);
    current = tasks.find((t) => t.id === current?.parentId);
  }
  return path.join(" > ");
}
export function taskTree(tasks: Task[], visible: Task[]) {
  const byId = new Map(tasks.map((t) => [t.id, t])),
    included = new Set(visible.map((t) => t.id)),
    selected = new Set(included);
  for (const task of visible) {
    let parent = task.parentId;
    const seen = new Set([task.id]);
    while (parent && !seen.has(parent)) {
      seen.add(parent);
      const row = byId.get(parent);
      if (!row) break;
      included.add(parent);
      parent = row.parentId;
    }
  }
  const result: { task: Task; depth: number; context: boolean }[] = [];
  const walk = (parentId: string | null, depth: number) => {
    for (const task of tasks.filter(
      (t) => t.parentId === parentId && included.has(t.id),
    )) {
      result.push({ task, depth, context: !selected.has(task.id) });
      walk(task.id, depth + 1);
    }
  };
  walk(null, 0);
  return result;
}
