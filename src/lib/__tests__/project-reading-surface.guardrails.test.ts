/**
 * A project is a record with an address (docs/contributing/admin-surfaces.md):
 * where it stands and the work — board, areas, timeline, milestones, capacity —
 * in the middle; what changed, the reports and what the agents did in the
 * Activity panel; client, deadline, budget and visibility in the side panel;
 * the name in the breadcrumb is its menu, with delete last. The project list
 * stays on the left, to be put away.
 *
 * Before (until 2026-12-19): a project was drawn beside the list on
 * /admin/projects, chosen by component state, with no address of its own —
 * `?project=<id>` was read once and dropped.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8');
const page = read('src/pages/admin/ProjectDetailPage.tsx');
const list = read('src/pages/admin/ProjectsPage.tsx');
const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
const bar = page.slice(page.indexOf('aria-label="Breadcrumb"'), page.indexOf('<main'));

describe('a project has an address', () => {
  it('is a page of its own, and the list opens it', () => {
    expect(read('src/App.tsx')).toMatch(/path: "\/admin\/projects\/:id", element: <ProjectDetailPage \/>/);
    expect(list).toContain('const open = (id: string) => navigate(`/admin/projects/${id}`);');
    expect(list).toMatch(/<ProjectRail[\s\S]{0,200}onSelect=\{open\}/);
    expect(list).toMatch(/<TasksView[\s\S]{0,100}onOpenProject=\{open\}/);
    // The list page draws no project of its own any more.
    expect(list).not.toMatch(/<TaskBoard|<TaskAreas|<ProjectGantt|selectedId, setSelectedId/);
  });

  it('the old address leads to the page', () => {
    expect(list).toMatch(/searchParams\.get\("project"\)[\s\S]{0,120}navigate\(`\/admin\/projects\/\$\{linked\}`, \{ replace: true \}\)/);
  });

  it('every link to a project goes to its page', () => {
    expect(read('src/lib/entity-link.ts')).toMatch(/case 'project': return `\/admin\/projects\/\$\{entityId\}`/);
    expect(read('src/lib/agent-work.ts')).toMatch(/param: 'project_id', entity: 'project'[\s\S]{0,80}`\/admin\/projects\/\$\{id\}`/);
    expect(read('src/lib/report-subjects.ts')).toContain('project: (id) => `/admin/projects/${id}`');
    for (const f of ['src/lib/entity-link.ts', 'src/lib/agent-work.ts', 'src/lib/report-subjects.ts', 'src/components/admin/MyDayWidget.tsx']) {
      expect(read(f), f).not.toContain('/admin/projects?project=');
    }
  });
});

describe('the middle is the work', () => {
  it('the name, one line, where it stands, and the views of the work', () => {
    expect(main).toMatch(/<h1[\s\S]{0,300}\{project\.name\}/);
    for (const c of ['<ProjectSummaryStrip', '<TaskBoard projectId={project.id} />', '<TaskAreas projectId={project.id} />', '<ProjectGantt', '<ProjectMilestonesPanel', '<ProjectCapacity']) {
      expect(main, c).toContain(c);
    }
  });

  it('keeps the panels out of the middle', () => {
    for (const c of ['<ProjectChangesPanel', '<SubjectReports', '<AgentWorkList', 'Delete project']) {
      expect(main, c).not.toContain(c);
    }
  });
});

describe('two panels, a list and a name menu', () => {
  it('Activity tells what happens and starts closed (the board needs the width); the side panel is what we know', () => {
    expect(page).toMatch(/useSidePanelState\('project-activity', 'changes'\)/);
    expect(page).toMatch(/useSidePanelState\('project', 'project'\)/);
    const activity = page.slice(page.indexOf('const activitySections'), page.indexOf('const sections'));
    for (const c of ['<ProjectChangesPanel projectId={project.id} />', '<SubjectReports subjectType="project"', '<AgentWorkList scope={{ projectId: project.id }}']) {
      expect(activity, c).toContain(c);
    }
    const details = page.slice(page.indexOf('const sections'), page.indexOf('const ask'));
    for (const c of ['Client', 'Deadline', 'Budget', 'Visibility']) {
      expect(details, c).toContain(c);
    }
    expect(page).toContain('ask={ask}');
  });

  it('the project list is on the left and can be put away', () => {
    expect(page).toMatch(/useSidePanelState\('project-list', 'list', true\)/);
    expect(page).toMatch(/\{list\.open && \(\s*<aside[^>]*>\s*<ProjectRail/);
    expect(page).toContain('onSelect={(pid) => navigate(`/admin/projects/${pid}`)}');
  });

  it('the name is the menu, and delete is last behind a separator', () => {
    expect(bar).toContain('<RecordTitleMenu name={project.name}');
    const menu = bar.slice(bar.indexOf('<RecordTitleMenu'), bar.indexOf('</RecordTitleMenu>'));
    expect(menu.lastIndexOf('<DropdownMenuSeparator />')).toBeLessThan(menu.indexOf('Delete project'));
  });

  it('agent calls that name the project are found by an index', () => {
    expect(read('src/components/admin/crm/RecordAgentWork.tsx')).toContain("['project_id', scope.projectId]");
    expect(read('supabase/migrations/20261219170000_agentens-arbete-i-ett-projekt.sql'))
      .toMatch(/agent_activity_input_project_id_idx[\s\S]*input->>'project_id'/);
  });
});
