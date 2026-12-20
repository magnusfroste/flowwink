/**
 * The machine room stays in the machine room (2026-12-20). An owner opens the
 * dashboard and the header every day; what they see there is what a person
 * can act on. Skills, run counts, error rates, heartbeats, schema, edge
 * functions and pg_cron are read on purpose — System → Observability,
 * Automations → Health, the FlowPilot page — never shouted on arrival.
 *
 * What it replaced: a red toast about site_settings and "Sync skills from
 * code" on every page while a skill was missing; "Automation Health" and
 * "FlowPilot" (error rates, heartbeat, raw errors) in the admin's default
 * dashboard; "Agent work" listing wire names (`manage_crm_task · update`) and
 * refusals to every role; a setup card that came back on a finished instance
 * when one probe could not read; two identical bells, one counting routine
 * agent work every day.
 */
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROLE_PRESETS, isWidgetRoleRelevant } from '@/lib/dashboard-presets';
import { dashboardReadiness, type ReadinessRow } from '@/lib/instance-readiness';
import { plainSkill } from '@/lib/agent-work';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8');

describe('the dashboard starts with the business', () => {
  it('the admin preset leaves out the machine-room widgets', () => {
    expect(ROLE_PRESETS.admin).not.toContain('automation-health');
    expect(ROLE_PRESETS.admin).not.toContain('flowpilot');
    expect(ROLE_PRESETS.admin).toContain('agent-work');
  });

  it('automation health is the admin\'s; FlowPilot follows its module', () => {
    expect(isWidgetRoleRelevant('automation-health', () => true, false)).toBe(false);
    expect(isWidgetRoleRelevant('automation-health', () => true, true)).toBe(true);
    expect(isWidgetRoleRelevant('flowpilot', (m) => m !== 'flowpilot', false)).toBe(false);
  });

  it('automation health says nothing while everything runs, and never the raw error', () => {
    const w = read('src/components/admin/AutomationHealthDashboardWidget.tsx');
    expect(w).toMatch(/if \(broken\.length === 0\) return null;/);
    for (const machine of ['lastError', 'triggerType', 'Error Rate', 'Logged runs', 'runCount']) {
      expect(w, machine).not.toContain(machine);
    }
  });

  it('agent work speaks in words, and refusals and failures are the admin\'s', () => {
    const w = read('src/components/admin/AgentWorkDashboardWidget.tsx');
    expect(w).not.toMatch(/font-mono/);
    expect(w).not.toMatch(/ · fix: /);
    expect(w).toMatch(/\{isAdmin && \(\s*<>\s*<MetricTile label="Refused/);
    expect(w).toMatch(/\{isAdmin && data && data\.stopped\.length > 0 && \(/);
    expect(plainSkill('manage_crm_task', 'update')).toBe('Manage crm task');
    expect(plainSkill('manage_quote', 'send')).toBe('Manage quote · send');
  });

  it('the pulse draws no score it does not have', () => {
    const w = read('src/components/admin/BusinessPulseWidget.tsx');
    expect(w).toMatch(/typeof m\.health_score === 'number' && <HealthRing/);
    expect(w).not.toMatch(/FlowPilot Actions/);
  });
});

describe('no toast from the machine room', () => {
  it('the bootstrap logs what is missing; it raises no toast', () => {
    const hook = read('src/hooks/useFlowPilotBootstrap.ts');
    expect(hook).not.toMatch(/toast\(\{/);
    expect(hook).not.toMatch(/useToast/);
    expect(hook).toMatch(/logger\.warn\(\s*`\[SkillRegistry\]/);
  });
});

describe('the setup card on the dashboard is the decisions', () => {
  const row = (id: ReadinessRow['id'], status: ReadinessRow['status']) =>
    ({ id, status, label: id, detail: '', why: '', measuredBy: '' }) as unknown as ReadinessRow;

  it('a probe that could not read does not bring the card back', () => {
    const { blocking } = dashboardReadiness([
      row('schema', 'unknown'), row('skills', 'unknown'), row('ai_provider', 'ok'), row('site_url', 'ok'), row('modules', 'ok'),
    ]);
    expect(blocking).toEqual([]);
  });

  it('a decision left open, or a layer measured as missing, does', () => {
    const r = dashboardReadiness([row('cron', 'blocked'), row('ai_provider', 'blocked'), row('site_url', 'ok')]);
    expect(r.blocking.map((x) => x.id)).toEqual(['ai_provider', 'cron']);
    expect(r.decisions.map((x) => x.id)).toEqual(['ai_provider', 'site_url']);
    expect(r.technical.map((x) => x.id)).toEqual(['cron']);
  });

  it('the dashboard lists decisions and names technical parts only by count', () => {
    const c = read('src/components/admin/InstanceReadinessChecklist.tsx');
    expect(c).toMatch(/const rows = onDashboard \? dash\.decisions : all\.rows;/);
    expect(c).toMatch(/technical parts are/);
    expect(read('src/components/admin/system/ObservabilityTab.tsx')).toMatch(/<InstanceReadinessChecklist variant="compact" alwaysShow \/>/);
  });
});

describe('one bell', () => {
  it('FlowPilot has no bell of its own; its messages are a row', () => {
    expect(existsSync(join(process.cwd(), 'src/components/admin/FlowPilotBriefingBell.tsx'))).toBe(false);
    expect(read('src/components/admin/AdminContentHeader.tsx')).not.toMatch(/BriefingBell/);
    expect(read('src/components/admin/NotificationsBell.tsx')).toMatch(/label="Messages from FlowPilot"/);
  });

  it('what an agent did on its own is listed, not counted', () => {
    const bell = read('src/components/admin/NotificationsBell.tsx');
    expect(bell).toMatch(/const total = waitingForYes \+ fpMessages \+ paused \+ tickets \+ integrationChanges;/);
    expect(bell).toMatch(/label="Waiting for your approval"/);
    expect(bell).toMatch(/href="\/admin\/integrations"\s+label="An integration changed"/);
  });
});
