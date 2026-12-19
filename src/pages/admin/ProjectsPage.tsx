import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { useOpenOnQueryParam } from "@/hooks/useOpenOnQueryParam";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { LensToggle } from "@/components/admin/LensToggle";
import { useOwnershipLens } from "@/hooks/useOwnershipLens";
import { applyLens } from "@/lib/ownership";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useProjects, useProjectTaskStats } from "@/hooks/useProjects";
import { ProjectChangesPanel } from "@/components/admin/projects/ProjectChangesPanel";
import { ProjectRail } from "@/components/admin/projects/ProjectRail";
import { NewProjectDialog } from "@/components/admin/projects/ProjectDialogs";
import { EmptyState } from "@/components/ui/empty-state";
import { useTabParam } from "@/hooks/useTabParam";
import { TasksView } from "@/components/admin/projects/TasksView";
import { Plus, FolderKanban, ListTodo, History } from "lucide-react";

/*
 * Projects: the list, the tasks across every project, and what changed. A
 * project itself is a page of its own, /admin/projects/:id (ProjectDetailPage,
 * 2026-12-19) — until then it was drawn here beside the list, selected by
 * state, with no address of its own.
 */

export default function ProjectsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { data: rawProjects, isLoading } = useProjects();
  // ONE lens across the CRM: narrowing contacts and narrowing projects is the
  // same act of focus, so Projects reads the shared preference rather than
  // carrying a toggle of its own (ActivitiesView used to — a third truth).
  const { lens, uid, coveredUids } = useOwnershipLens();
  const projects = applyLens(rawProjects, 'projects', lens, uid, coveredUids);
  const { data: stats } = useProjectTaskStats();
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [rawMode, setMode] = useTabParam("projects", "mode");
  // ?mode=activities levde i två dagar innan vyn döptes om till Tasks. En
  // sparad länk ska visa vyn den pekade på, inte tyst landa på projektlistan.
  const mode = rawMode === "activities" ? "tasks" : rawMode;
  // `?new=1` and `?new=task` both open the project create dialog — there is no
  // standalone "new task" flow at this level (tasks are created inside a project).
  useOpenOnQueryParam('new', '1', () => setNewProjectOpen(true));
  useOpenOnQueryParam('new', 'task', () => setNewProjectOpen(true));
  // ?project=<id> is the address a project had before it had a page: a saved
  // link, a mail or an old report still carries it, so it goes to the page.
  const linked = searchParams.get("project");
  useEffect(() => {
    if (linked) navigate(`/admin/projects/${linked}`, { replace: true });
  }, [linked, navigate]);

  const open = (id: string) => navigate(`/admin/projects/${id}`);

  return (
    <AdminLayout>
      <div className="space-y-6">
        <AdminPageHeader title="Projects" description="Manage projects, tasks, and track progress">
          <div className="flex items-center gap-2">
            <LensToggle />
            <NewProjectDialog open={newProjectOpen} onOpenChange={setNewProjectOpen} onCreated={open} />
          </div>
        </AdminPageHeader>

        {isLoading ? (
          <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20 w-full" />)}</div>
        ) : !projects?.length ? (
          <EmptyState
            icon={FolderKanban}
            title="No projects yet"
            description="Create your first project to track tasks, milestones and capacity."
            action={<Button onClick={() => setNewProjectOpen(true)}><Plus className="h-4 w-4 mr-2" /> New project</Button>}
          />
        ) : (
          <>
          {/* Två INGÅNGAR, inte två flikar i ett projekt: kör man flera projekt
              vill man ibland utgå från projekten, ibland från aktiviteterna
              (Magnus/Peter 2026-08-28). Tasks = tvärprojektlistan. */}
          <div className="flex rounded-md border p-0.5 w-fit">
            <Button size="sm" variant={mode === "projects" ? "secondary" : "ghost"} onClick={() => setMode("projects")}>
              <FolderKanban className="mr-2 h-3.5 w-3.5" /> Projects
            </Button>
            <Button size="sm" variant={mode === "tasks" ? "secondary" : "ghost"} onClick={() => setMode("tasks")}>
              <ListTodo className="mr-2 h-3.5 w-3.5" /> Tasks
            </Button>
            <Button size="sm" variant={mode === "changes" ? "secondary" : "ghost"} onClick={() => setMode("changes")}>
              <History className="mr-2 h-3.5 w-3.5" /> Changes
            </Button>
          </div>

          {mode === "changes" ? (
            // The status meeting's question over the whole portfolio: what changed
            // since last time, project by project in the team order, quiet ones named.
            <ProjectChangesPanel projectId={null} />
          ) : mode === "tasks" ? (
            // Hela listan, inte den linsade: en uppgift tilldelad mig i NÅGON
            // annans projekt är fortfarande min, så vyn gör sin egen
            // sammansatta filtrering i stället för att ärva urvalet.
            <TasksView
              projects={rawProjects ?? []}
              onOpenProject={open}
            />
          ) : (
            // The list itself: search, filters, the team order — each project
            // opens its own page.
            <div className="max-w-2xl">
              <ProjectRail
                projects={projects}
                stats={stats}
                selectedId={null}
                onSelect={open}
                onNewProject={() => setNewProjectOpen(true)}
              />
            </div>
          )}
          </>
        )}
      </div>
    </AdminLayout>
  );
}
