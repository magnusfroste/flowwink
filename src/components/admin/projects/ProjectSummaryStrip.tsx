import { cn } from "@/lib/utils";
import { usePlatformFormat } from "@/hooks/usePlatformFormat";
import { EMPTY_PROJECT_STATS, type Project, type ProjectTaskStats } from "@/hooks/useProjects";
import { countOf } from '@/lib/count-words';

function Metric({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "warning" | "danger" | "success";
}) {
  return (
    <div className="min-w-[7.5rem] flex-1 px-4 py-3">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-0.5 truncate text-xl font-semibold tabular-nums",
          tone === "danger" && "text-destructive",
          tone === "warning" && "text-warning",
          tone === "success" && "text-success",
        )}
      >
        {value}
      </p>
      {hint && <p className="truncate text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

/**
 * The five questions a project owner actually asks: how far along, what is
 * left, what is late, what lands this week, and when is the deadline.
 */
export function ProjectSummaryStrip({
  project,
  stats,
}: {
  project: Project;
  stats?: ProjectTaskStats;
}) {
  const { formatDate } = usePlatformFormat();
  const s = stats ?? EMPTY_PROJECT_STATS;

  let deadlineValue = "—";
  let deadlineHint: string | undefined;
  let deadlineTone: "default" | "warning" | "danger" = "default";
  if (project.deadline) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(project.deadline);
    const days = Math.round((due.getTime() - today.getTime()) / 86400000);
    deadlineValue = days < 0 ? `${Math.abs(days)}d late` : days === 0 ? "Today" : `${days}d left`;
    deadlineHint = formatDate(project.deadline, { month: "short", day: "numeric", year: "numeric" });
    deadlineTone = days < 0 ? "danger" : days <= 7 ? "warning" : "default";
  }

  return (
    <div className="rounded-lg border bg-card">
      {/* The figures only: the project's name, status and client are the
          page's heading and its one line (ProjectDetailPage, 2026-12-19). */}
      <div className="flex flex-wrap divide-x divide-border">
        <Metric
          label="Progress"
          value={`${s.progress}%`}
          hint={s.total ? `${s.done} of ${countOf(s.total, 'task')} done` : "No tasks yet"}
          tone={s.progress === 100 && s.total > 0 ? "success" : "default"}
        />
        <Metric label="Open" value={String(s.open)} hint={`${s.inProgress} in progress`} />
        <Metric
          label="Overdue"
          value={String(s.overdue)}
          hint={s.overdue ? "Needs action" : "On track"}
          tone={s.overdue ? "danger" : "default"}
        />
        <Metric label="Due this week" value={String(s.dueSoon)} hint="Next 7 days" tone={s.dueSoon ? "warning" : "default"} />
        <Metric label="Deadline" value={deadlineValue} hint={deadlineHint} tone={deadlineTone} />
      </div>

      <div className="h-1 w-full overflow-hidden rounded-b-lg bg-muted">
        <div className="h-full bg-primary transition-all" style={{ width: `${s.progress}%` }} />
      </div>
    </div>
  );
}
