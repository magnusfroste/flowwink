import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Activity, FolderKanban, Lock, PanelLeft, PanelRight, Pencil, Share } from 'lucide-react';
import { toast } from 'sonner';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { SidePanel, type SidePanelSection } from '@/components/admin/side-panel/SidePanel';
import { RecordTitleMenu } from '@/components/admin/side-panel/RecordTitleMenu';
import { ReadingColumn } from '@/components/admin/side-panel/ReadingColumn';
import { AskTab } from '@/components/admin/side-panel/AskTab';
import { AgentWorkList } from '@/components/admin/crm/RecordAgentWork';
import { SubjectReports } from '@/components/admin/reports/SubjectReports';
import { ProjectRail } from '@/components/admin/projects/ProjectRail';
import { ProjectSummaryStrip } from '@/components/admin/projects/ProjectSummaryStrip';
import { ProjectMilestonesPanel } from '@/components/admin/projects/ProjectMilestonesPanel';
import { ProjectGantt } from '@/components/admin/projects/ProjectGantt';
import { ProjectCapacity } from '@/components/admin/projects/ProjectCapacity';
import { ProjectChangesPanel } from '@/components/admin/projects/ProjectChangesPanel';
import { TaskAreas, TaskBoard } from '@/components/admin/projects/ProjectWork';
import { EditProjectDialog, NewProjectDialog } from '@/components/admin/projects/ProjectDialogs';
import { useDeleteProject, useProjects, useProjectTaskStats } from '@/hooks/useProjects';
import { useOwnershipLens } from '@/hooks/useOwnershipLens';
import { applyLens } from '@/lib/ownership';
import { useSidePanelState } from '@/hooks/useSidePanelState';
import { useTabParam } from '@/hooks/useTabParam';
import { TechnicalDetails } from '@/components/admin/side-panel/TechnicalDetails';
import { useAuth } from '@/hooks/useAuth';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { cn } from '@/lib/utils';

/*
 * A project is a record, like a contact (docs/contributing/admin-surfaces.md):
 * the middle is the work — where it stands and the board, areas, timeline,
 * milestones and capacity; Activity — what changed, the reports written about
 * it, what the agents did — closed until asked for, because the board needs
 * the width; the side panel — client, deadline, budget, visibility — with Ask
 * in its head. The project list stays on the left, to be put away, because a
 * team runs many projects and moves between them (Peter, optic). Until
 * 2026-12-19 a project was drawn beside the list on /admin/projects, chosen
 * by state, with no address of its own (`?project=` now leads here).
 */
const BOTH_FIT = 1600;
const sectionLabel = 'font-sans text-xs font-medium text-muted-foreground';

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { formatCurrency, formatDate, formatDateTime } = usePlatformFormat();
  const { isWriter } = useAuth();
  const { data: rawProjects, isLoading } = useProjects();
  // The list on the left is the same lensed list as /admin/projects.
  const { lens, uid, coveredUids } = useOwnershipLens();
  const projects = applyLens(rawProjects, 'projects', lens, uid, coveredUids);
  const { data: stats } = useProjectTaskStats();
  const del = useDeleteProject();
  const [tab, setTab] = useTabParam('board', 'view');
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const list = useSidePanelState('project-list', 'list', true);
  const panel = useSidePanelState('project', 'project');
  const activity = useSidePanelState('project-activity', 'changes');

  useEffect(() => {
    if (panel.open && activity.open && window.innerWidth < BOTH_FIT) panel.setOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const togglePanel = (which: 'activity' | 'details') => {
    const [mine, other] = which === 'activity' ? [activity, panel] : [panel, activity];
    if (!mine.open && other.open && window.innerWidth < BOTH_FIT) other.setOpen(false);
    mine.toggle();
  };
  const showPanel = (which: 'activity' | 'details', section: string) => {
    const [mine, other] = which === 'activity' ? [activity, panel] : [panel, activity];
    if (other.open && window.innerWidth < BOTH_FIT) other.setOpen(false);
    mine.show(section);
  };

  // Every project the reader may see, not the lensed list: a link to a
  // colleague's project opens it whatever the lens says.
  const project = rawProjects?.find((p) => p.id === id) ?? null;

  if (isLoading) {
    return (
      <AdminLayout>
        <div className="space-y-6">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-64 w-full" />
        </div>
      </AdminLayout>
    );
  }

  if (!project) {
    return (
      <AdminLayout>
        <div className="py-12 text-center">
          <FolderKanban className="mx-auto mb-4 h-12 w-12 text-muted-foreground opacity-50" />
          <p className="text-muted-foreground">Project not found</p>
          <Button variant="outline" className="mt-4" asChild>
            <Link to="/admin/projects">Back to projects</Link>
          </Button>
        </div>
      </AdminLayout>
    );
  }

  const active = project.is_active !== false;
  const iconBtn = 'h-8 w-8 p-0 text-muted-foreground hover:text-foreground';
  const day = (d: string) => formatDate(d, { month: 'short', day: 'numeric', year: 'numeric' });
  const copyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    toast.success('Link copied — colleagues with access open this project');
  };

  /* The Activity panel: what happens in the project. */
  const activitySections: SidePanelSection[] = [
    { id: 'changes', label: 'Changes', content: <ProjectChangesPanel projectId={project.id} /> },
    { id: 'reports', label: 'Reports', content: <SubjectReports subjectType="project" subjectId={project.id} /> },
    {
      id: 'agents',
      label: 'Agents',
      content: <AgentWorkList scope={{ projectId: project.id }} empty="No agent has changed anything in this project yet." />,
    },
  ];

  /* The side panel: what we know about the project, closed until asked for. */
  const sections: SidePanelSection[] = [
    {
      id: 'project',
      label: 'Project',
      content: (
        <div className="space-y-6 text-[13px]">
          {project.client_name && (
            <section className="space-y-1.5">
              <p className={sectionLabel}>Client</p>
              <p>{project.client_name}</p>
            </section>
          )}
          {project.description && (
            <section className="space-y-1.5">
              <p className={sectionLabel}>Description</p>
              <p className="whitespace-pre-wrap leading-relaxed">{project.description}</p>
            </section>
          )}
          <section className="space-y-1.5">
            <p className={sectionLabel}>Deadline</p>
            <p>{project.deadline ? day(project.deadline) : 'None set'}</p>
          </section>
          {(project.budget_hours != null || project.hourly_rate_cents != null) && (
            <section className="space-y-1.5">
              <p className={sectionLabel}>Budget</p>
              {project.budget_hours != null && <p>{project.budget_hours} hours</p>}
              {project.hourly_rate_cents != null && (
                <p className="text-muted-foreground">
                  {formatCurrency(project.hourly_rate_cents, project.currency ?? undefined)} per hour
                  {project.is_billable === false ? ' · not billable' : ''}
                </p>
              )}
            </section>
          )}
          <section className="space-y-1.5">
            <p className={sectionLabel}>Visibility</p>
            <p>{project.visibility === 'private' ? 'Private — only the owner and admins' : 'Shared with the team'}</p>
          </section>
          <section className="space-y-1 text-xs text-muted-foreground">
            <p>Created {formatDateTime(project.created_at)}</p>
            <p>Updated {formatDateTime(project.updated_at)}</p>
          </section>
          <TechnicalDetails items={[['Project id', project.id]]} />
          {isWriter && (
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
              <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit project
            </Button>
          )}
        </div>
      ),
    },
  ];
  const ask = isWriter ? (
    <AskTab
      subject={`the project "${project.name}" (project id ${project.id})${project.client_name ? ` for ${project.client_name}` : ''}`}
      intro="Ask FlowPilot about this project. Your question opens in FlowChat, where it reads the project, its tasks and milestones."
      suggestions={[
        'What is late or blocked in this project?',
        'Summarise what changed this week',
        'Will we make the deadline?',
      ]}
    />
  ) : undefined;

  return (
    <AdminLayout>
      {/* The top bar: where you are on the left, what you can do on the right. */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            className={cn(iconBtn, 'hidden lg:inline-flex', list.open && 'bg-muted text-foreground')}
            onClick={list.toggle}
            aria-label={list.open ? 'Hide project list' : 'Show project list'}
            aria-pressed={list.open}
            title="Project list"
          >
            <PanelLeft className="h-4 w-4" />
          </Button>
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
            <Link to="/admin/projects" className="shrink-0 hover:text-foreground">Projects</Link>
            <span aria-hidden="true">/</span>
            {/* The project's name is its menu (RecordTitleMenu), as a contact's is. */}
            <RecordTitleMenu name={project.name} label={`${project.name} — actions`}>
              <DropdownMenuItem onSelect={copyLink}>Copy link</DropdownMenuItem>
              {isWriter && <DropdownMenuItem onSelect={() => setEditOpen(true)}>Edit project</DropdownMenuItem>}
              <DropdownMenuItem onSelect={() => showPanel('activity', 'changes')}>What changed</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => showPanel('activity', 'agents')}>What the agents did</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => navigate('/admin/projects?mode=tasks')}>Tasks across projects</DropdownMenuItem>
              {isWriter && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => setDeleteOpen(true)}>
                    Delete project
                  </DropdownMenuItem>
                </>
              )}
            </RecordTitleMenu>
          </nav>
        </div>
        <div className="flex items-center gap-1">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 rounded-full px-3">
                <Share className="mr-1.5 h-3.5 w-3.5" /> Share
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={copyLink}>Copy link</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
          <Button
            variant="ghost"
            size="sm"
            className={cn(iconBtn, activity.open && 'bg-muted text-foreground')}
            onClick={() => togglePanel('activity')}
            aria-label={activity.open ? 'Hide activity' : 'Show activity'}
            aria-pressed={activity.open}
            title="Activity — changes, reports, agents"
          >
            <Activity className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className={cn(iconBtn, panel.open && 'bg-muted text-foreground')}
            onClick={() => togglePanel('details')}
            aria-label={panel.open ? 'Hide project details' : 'Show project details'}
            aria-pressed={panel.open}
            title="Details — client, deadline, budget, Ask"
          >
            <PanelRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="flex items-start gap-6">
        {/* A flex column with a bound height, or the rail's ScrollArea never
            scrolls: `h-full` against a parent that only has max-height is auto,
            so the list grew to its content and the sticky aside clipped the
            bottom — 12 projects reachable only by zooming out (Peter, optic,
            2026-11-04). */}
        {list.open && (
          <aside aria-label="Projects" className="hidden lg:flex lg:sticky lg:top-20 w-64 shrink-0 flex-col lg:max-h-[calc(100vh-7rem)]">
            <ProjectRail
              projects={projects}
              stats={stats}
              selectedId={project.id}
              onSelect={(pid) => navigate(`/admin/projects/${pid}`)}
              onNewProject={() => setNewOpen(true)}
            />
          </aside>
        )}

        <main className="min-w-0 flex-1">
          <ReadingColumn width="full" className="space-y-6 pb-24">
            <header>
              <h1 className="flex items-center gap-2 text-3xl font-semibold leading-tight tracking-tight">
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: project.color || 'hsl(var(--primary))' }} aria-hidden="true" />
                <span className="min-w-0 break-words">{project.name}</span>
              </h1>
              {/* ONE line: where it stands, for whom, by when. */}
              <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
                <button type="button" onClick={() => showPanel('activity', 'changes')} className="hover:text-foreground hover:underline">
                  {active ? 'Active' : 'Completed'}
                </button>
                {project.client_name && (
                  <>
                    <span aria-hidden="true">·</span>
                    <button type="button" onClick={() => showPanel('details', 'project')} className="hover:text-foreground hover:underline">{project.client_name}</button>
                  </>
                )}
                {project.deadline && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Due {day(project.deadline)}</span>
                  </>
                )}
                {project.visibility === 'private' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1"><Lock className="h-3 w-3" /> Private</span>
                  </>
                )}
              </p>
            </header>

            <ProjectSummaryStrip project={project} stats={stats?.get(project.id)} />

            {/* The work: the board first, the other ways of looking at it beside it. */}
            <Tabs value={tab} onValueChange={setTab}>
              {/* Five views do not fit a phone: the row scrolls rather than cuts. */}
              <TabsList className="max-w-full justify-start overflow-x-auto">
                <TabsTrigger value="board">Board</TabsTrigger>
                <TabsTrigger value="areas">Areas</TabsTrigger>
                <TabsTrigger value="timeline">Timeline</TabsTrigger>
                <TabsTrigger value="milestones">Milestones</TabsTrigger>
                <TabsTrigger value="capacity">Capacity</TabsTrigger>
              </TabsList>
              <TabsContent value="board" className="mt-4">
                <TaskBoard projectId={project.id} />
              </TabsContent>
              <TabsContent value="areas" className="mt-4">
                <TaskAreas projectId={project.id} />
              </TabsContent>
              <TabsContent value="timeline" className="mt-4">
                <ProjectGantt projectId={project.id} />
              </TabsContent>
              <TabsContent value="milestones" className="mt-4">
                <ProjectMilestonesPanel projectId={project.id} />
              </TabsContent>
              <TabsContent value="capacity" className="mt-4">
                <ProjectCapacity projectId={project.id} />
              </TabsContent>
            </Tabs>
          </ReadingColumn>
        </main>

        <SidePanel
          label="Project activity"
          title="Activity"
          sections={activitySections}
          active={activity.tab}
          onActiveChange={activity.setTab}
          open={activity.open}
          onOpenChange={activity.setOpen}
        />
        <SidePanel
          label="Project details"
          title="Details"
          sections={sections}
          ask={ask}
          active={panel.tab}
          onActiveChange={panel.setTab}
          open={panel.open}
          onOpenChange={panel.setOpen}
        />
      </div>

      {editOpen && <EditProjectDialog project={project} open={editOpen} onOpenChange={setEditOpen} />}
      <NewProjectDialog open={newOpen} onOpenChange={setNewOpen} onCreated={(pid) => navigate(`/admin/projects/${pid}`)} trigger={false} />
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete project?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete "{project.name}" and all its tasks. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => del.mutate(project.id, { onSuccess: () => navigate('/admin/projects') })}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
