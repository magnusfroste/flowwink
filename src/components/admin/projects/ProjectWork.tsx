import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useProjectTasks, useCreateProjectTask, useUpdateProjectTask, useDeleteProjectTask } from "@/hooks/useProjects";
import { TaskEditDialog } from "@/components/admin/projects/TaskEditDialog";
import { useProjectDependencyMap } from "@/hooks/useTaskCard";
import { blockedBy, checklistProgress, isLate, sortByPriority } from "@/lib/task-card";
import { groupTasksByArea } from "@/lib/task-area";
import { cn } from "@/lib/utils";
import { CheckCircle2, Clock, Circle, Pencil, Plus, X, Flame, ChevronRight } from "lucide-react";
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { countOf } from '@/lib/count-words';

/*
 * A project's work: the board (three columns by status) and the areas (one
 * level of sections). Moved out of ProjectsPage (2026-12-19) when a project
 * got a page of its own, /admin/projects/:id.
 */

const STATUS_ICONS: Record<string, React.ReactNode> = {
  todo: <Circle className="h-4 w-4 text-muted-foreground" />,
  in_progress: <Clock className="h-4 w-4 text-primary" />,
  done: <CheckCircle2 className="h-4 w-4 text-green-600" />,
};

function TaskRow({
  task,
  projectId,
  depth,
  subtasks,
  onAddSubtask,
  dependsOn,
  statusById,
}: {
  task: import("@/hooks/useProjects").ProjectTask;
  projectId: string;
  depth: number;
  subtasks: import("@/hooks/useProjects").ProjectTask[];
  onAddSubtask: (parentId: string) => void;
  dependsOn?: string[];
  statusById?: Map<string, string>;
}) {
  const { formatDate } = usePlatformFormat();
  const progress = checklistProgress(task.checklist);
  const blocking = statusById ? blockedBy(dependsOn, statusById) : [];
  const updateTask = useUpdateProjectTask();
  const deleteTask = useDeleteProjectTask();
  const doneCount = subtasks.filter((s) => s.status === "done").length;
  // Three signals, three marks: LATE is the red date and the red edge, BLOCKED
  // the red badge, URGENT the amber flame — a card can be any mix of them.
  const late = isLate(task);

  const [editOpen, setEditOpen] = useState(false);
  return (
    <Card
      className={cn("group hover:shadow-sm transition-shadow", late && "border-destructive/70 border-l-4")}
      style={depth > 0 ? { marginLeft: depth * 16 } : undefined}
    >
      <CardContent className="p-3">
        <div className="flex items-start gap-2">
          <button
            onClick={() => {
              const next =
                task.status === "todo"
                  ? "in_progress"
                  : task.status === "in_progress"
                    ? "done"
                    : "todo";
              updateTask.mutate({ id: task.id, project_id: projectId, status: next });
            }}
            aria-label="Toggle status"
          >
            {STATUS_ICONS[task.status] ?? STATUS_ICONS.todo}
          </button>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate">{task.title}</p>
            {task.description && (
              <p className="text-xs text-muted-foreground truncate" title={task.description}>{task.description.split("\n")[0]}</p>
            )}
            <div className="flex items-center gap-2 mt-0.5">
              {task.due_date && (
                <p className={cn("text-xs", late ? "text-destructive font-medium" : "text-muted-foreground")} title={late ? "Past due" : undefined}>
                  {formatDate(task.due_date, { year: undefined, month: 'short', day: 'numeric' })}
                </p>
              )}
              {task.priority === "urgent" && (
                <Badge className="text-[10px] px-1.5 py-0 h-4 gap-0.5 border-transparent bg-warning text-warning-foreground hover:bg-warning" title="Urgent priority">
                  <Flame className="h-2.5 w-2.5" />
                  urgent
                </Badge>
              )}
              {depth === 0 && subtasks.length > 0 && (
                <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4">
                  {doneCount}/{countOf(subtasks.length, 'subtask')}
                </Badge>
              )}
              {progress.total > 0 && (
                <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4" title="Checklist">
                  {progress.done}/{progress.total} done
                </Badge>
              )}
              {blocking.length > 0 && (
                <Badge variant="destructive" className="text-[10px] px-1.5 py-0 h-4" title={`Waiting on ${blocking.length} task(s)`}>
                  blocked
                </Badge>
              )}
            </div>
          </div>
          {depth === 0 && (
            <button
              onClick={() => onAddSubtask(task.id)}
              className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-primary transition-opacity"
              aria-label="Add subtask"
              title="Add subtask"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            onClick={() => setEditOpen(true)}
            className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-primary transition-opacity"
            aria-label="Edit task"
            title="Edit task"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => deleteTask.mutate({ id: task.id, project_id: projectId })}
            className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-opacity"
            aria-label="Delete task"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </CardContent>
      {editOpen && (
        <TaskEditDialog task={task} projectId={projectId} onOpenChange={setEditOpen} />
      )}
    </Card>
  );
}

function AddSubtaskDialog({
  projectId,
  parentTaskId,
  onOpenChange,
}: {
  projectId: string;
  parentTaskId: string;
  onOpenChange: (o: boolean) => void;
}) {
  const create = useCreateProjectTask();
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    create.mutate(
      {
        project_id: projectId,
        parent_task_id: parentTaskId,
        title: title.trim(),
        status: "todo",
        priority: "medium",
        due_date: dueDate || null,
      },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add subtask</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <Label>Title *</Label>
            <Input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div>
            <Label>Due date</Label>
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending || !title.trim()}>
              {create.isPending ? "Adding…" : "Add subtask"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TaskBoard({ projectId }: { projectId: string }) {
  const { data: tasks, isLoading } = useProjectTasks(projectId);
  const createTask = useCreateProjectTask();
  const [newTitle, setNewTitle] = useState("");
  // One read for the whole board: which task waits on which, and every
  // task's status — so a row can say "blocked" without a query of its own.
  const { data: depMap = {} } = useProjectDependencyMap(projectId, (tasks ?? []).map((t) => t.id));
  const statusById = new Map((tasks ?? []).map((t) => [t.id, t.status] as const));
  const [subtaskParent, setSubtaskParent] = useState<string | null>(null);

  const handleAddTask = () => {
    if (!newTitle.trim()) return;
    createTask.mutate({
      project_id: projectId,
      title: newTitle,
      status: "todo",
      priority: "medium",
      sort_order: (tasks?.length || 0) + 1,
    });
    setNewTitle("");
  };

  if (isLoading) return <Skeleton className="h-24 w-full" />;

  const columns = ["todo", "in_progress", "done"];
  const columnLabels: Record<string, string> = {
    todo: "To Do",
    in_progress: "In Progress",
    done: "Done",
  };

  const allTasks = tasks ?? [];
  const subtasksByParent = new Map<string, typeof allTasks>();
  for (const t of allTasks) {
    if (t.parent_task_id) {
      const arr = subtasksByParent.get(t.parent_task_id) ?? [];
      arr.push(t);
      subtasksByParent.set(t.parent_task_id, arr);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Input
          placeholder="Add a task…"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleAddTask()}
        />
        <Button onClick={handleAddTask} disabled={!newTitle.trim()}>
          Add
        </Button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {columns.map((col) => {
          // urgent → high → medium → low inside the column; the manual order
          // holds within one priority.
          const topLevel = sortByPriority(allTasks.filter(
            (t) => t.status === col && !t.parent_task_id,
          ));
          return (
            <div key={col} className="space-y-2">
              <h4 className="text-sm font-medium text-muted-foreground">
                {columnLabels[col]}
              </h4>
              {topLevel.map((task) => {
                const subs = subtasksByParent.get(task.id) ?? [];
                return (
                  <div key={task.id} className="space-y-2">
                    <TaskRow
                      task={task}
                      projectId={projectId}
                      depth={0}
                      subtasks={subs}
                      onAddSubtask={setSubtaskParent}
                      dependsOn={depMap[task.id]}
                      statusById={statusById}
                    />
                    {subs.map((s) => (
                      <TaskRow
                        key={s.id}
                        task={s}
                        projectId={projectId}
                        depth={1}
                        subtasks={[]}
                        onAddSubtask={setSubtaskParent}
                        dependsOn={depMap[s.id]}
                        statusById={statusById}
                      />
                    ))}
                  </div>
                );
              })}
              {!topLevel.length && (
                <p className="text-xs text-muted-foreground text-center py-4">No tasks</p>
              )}
            </div>
          );
        })}
      </div>
      {subtaskParent && (
        <AddSubtaskDialog
          projectId={projectId}
          parentTaskId={subtaskParent}
          onOpenChange={(o) => !o && setSubtaskParent(null)}
        />
      )}
    </div>
  );
}

/**
 * The project by area: one level of sections, derived from the task's `area`
 * or the title's prefix (src/lib/task-area.ts), a count per section, and a
 * stable order inside it — sort_order, never status, so ticking a task does
 * not reshuffle the list (Peter's backlog, optic, 2026-11-05). Which sections
 * are folded is this browser's, like the project order.
 */
const AREAS_COLLAPSED_KEY = "flowwink.projects.areas.collapsed";

function readCollapsed(projectId: string): Set<string> {
  try {
    const raw = localStorage.getItem(`${AREAS_COLLAPSED_KEY}:${projectId}`);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export function TaskAreas({ projectId }: { projectId: string }) {
  const { data: tasks, isLoading } = useProjectTasks(projectId);
  const { data: depMap = {} } = useProjectDependencyMap(projectId, (tasks ?? []).map((t) => t.id));
  const statusById = new Map((tasks ?? []).map((t) => [t.id, t.status] as const));
  const [subtaskParent, setSubtaskParent] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => readCollapsed(projectId));

  useEffect(() => {
    setCollapsed(readCollapsed(projectId));
  }, [projectId]);

  const toggle = (name: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      try {
        localStorage.setItem(`${AREAS_COLLAPSED_KEY}:${projectId}`, JSON.stringify([...next]));
      } catch {
        /* private mode */
      }
      return next;
    });
  };

  if (isLoading) return <Skeleton className="h-24 w-full" />;

  const allTasks = tasks ?? [];
  const subtasksByParent = new Map<string, typeof allTasks>();
  for (const t of allTasks) {
    if (t.parent_task_id) {
      const arr = subtasksByParent.get(t.parent_task_id) ?? [];
      arr.push(t);
      subtasksByParent.set(t.parent_task_id, arr);
    }
  }
  const sections = groupTasksByArea(allTasks);

  if (!sections.length) {
    return <p className="text-sm text-muted-foreground text-center py-8">No tasks yet — add them on the Board.</p>;
  }

  return (
    <div className="space-y-3">
      {sections.map((section) => {
        const open = !collapsed.has(section.name);
        return (
          <section key={section.name} className="rounded-lg border">
            <button
              type="button"
              onClick={() => toggle(section.name)}
              aria-expanded={open}
              className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-muted/50 rounded-t-lg"
            >
              <ChevronRight className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")} />
              <span className={cn("flex-1 min-w-0 truncate text-sm font-medium", section.other && "text-muted-foreground")}>
                {section.name}
              </span>
              <span
                className="shrink-0 text-xs text-muted-foreground tabular-nums"
                title={section.other ? "Tasks without an area" : `${section.done} of ${countOf(section.total, 'task')} done`}
              >
                {section.done}/{section.total} done
              </span>
            </button>
            {open && (
              <div className="space-y-2 border-t p-3">
                {section.tasks.map((task) => {
                  const subs = subtasksByParent.get(task.id) ?? [];
                  return (
                    <div key={task.id} className="space-y-2">
                      <TaskRow
                        task={task}
                        projectId={projectId}
                        depth={0}
                        subtasks={subs}
                        onAddSubtask={setSubtaskParent}
                        dependsOn={depMap[task.id]}
                        statusById={statusById}
                      />
                      {subs.map((s) => (
                        <TaskRow
                          key={s.id}
                          task={s}
                          projectId={projectId}
                          depth={1}
                          subtasks={[]}
                          onAddSubtask={setSubtaskParent}
                          dependsOn={depMap[s.id]}
                          statusById={statusById}
                        />
                      ))}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
      {subtaskParent && (
        <AddSubtaskDialog
          projectId={projectId}
          parentTaskId={subtaskParent}
          onOpenChange={(o) => !o && setSubtaskParent(null)}
        />
      )}
    </div>
  );
}
