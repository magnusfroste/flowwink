import type { AppRole } from '@/types/cms';

/**
 * Dashboard widget catalog.
 *
 * `moduleId` gates relevance via the matrix (role_module_access) — the only
 * dial (#102). `undefined` means "relevant for everyone". Admin always sees
 * everything. ROLE_PRESETS below are pure personalization defaults (which
 * widgets START visible for a role) — they never gate.
 */
export interface DashboardWidgetMeta {
  id: string;
  title: string;
  description: string;
  moduleId?: string;
  /**
   * The machine room (2026-12-20): how the platform's own runs are doing is
   * the admin's to look at, never a colleague's — they cannot act on it.
   */
  adminOnly?: true;
}

export const DASHBOARD_WIDGETS: DashboardWidgetMeta[] = [
  { id: 'my-day', title: 'My Day', description: 'Everything assigned to or waiting on you' },
  { id: 'business-pulse', title: 'Business Pulse', description: 'Health score, key metrics & daily briefing' },
  { id: 'needs-attention', title: 'Needs Attention', description: 'Action items requiring your attention' },
  { id: 'content-overview', title: 'Content Overview', description: 'Page statistics overview', moduleId: 'pages' },
  { id: 'leads', title: 'Leads', description: 'Recent leads and stats', moduleId: 'leads' },
  { id: 'live-support', title: 'Live Support', description: 'Support conversations', moduleId: 'liveSupport' },
  { id: 'chat-analytics', title: 'Chat Analytics', description: 'AI chat usage statistics', moduleId: 'chat' },
  { id: 'chat-feedback', title: 'Chat Feedback', description: 'User feedback on AI chat', moduleId: 'chat' },
  { id: 'finance', title: 'Receivables', description: 'Outstanding, overdue & draft invoices', moduleId: 'invoicing' },
  { id: 'tickets', title: 'Support Queue', description: 'Open, unassigned & SLA-breached tickets', moduleId: 'tickets' },
  { id: 'approvals', title: 'Approvals', description: 'Pending approval requests and amount at stake', moduleId: 'approvals' },
  { id: 'inventory', title: 'Inventory', description: 'Low stock, out of stock & open stock moves', moduleId: 'inventory' },
  { id: 'purchasing', title: 'Purchasing', description: 'Draft POs, late deliveries & committed spend', moduleId: 'purchasing' },
  { id: 'hr', title: 'People', description: 'Headcount, leave to approve & open roles', moduleId: 'hr' },
  { id: 'projects', title: 'Projects', description: 'Active projects, overdue & unassigned tasks', moduleId: 'projects' },
  { id: 'aeo', title: 'AEO Insights', description: 'Answer Engine Optimization', moduleId: 'pages' },
  { id: 'automation-health', title: 'Automation Health', description: 'Automations that stopped running or keep failing', adminOnly: true },
  { id: 'flowpilot', title: 'FlowPilot', description: 'AI agent activity and goals', moduleId: 'flowpilot' },
  { id: 'agent-work', title: 'Agent work', description: 'What agents did today, what waits on you, and where an agent was stopped' },
  { id: 'recent-pages', title: 'Recent Pages', description: 'Recently updated pages', moduleId: 'pages' },
  // Wire id kept ('quick-actions' lives in stored layouts); the ungated
  // shortcut card it once named was removed — the top bar's QuickCreateMenu is
  // the one quick-action surface, role- and module-gated. What remains under
  // this id is the approver's Pending Review card.
  { id: 'quick-actions', title: 'Pending Review', description: 'Pages awaiting approval (approvers)' },
];

export const WIDGET_META: Record<string, DashboardWidgetMeta> = Object.fromEntries(
  DASHBOARD_WIDGETS.map((w) => [w.id, w]),
);

/** Full order used as the base for every layout. */
export const DEFAULT_WIDGET_ORDER = DASHBOARD_WIDGETS.map((w) => w.id);

/**
 * Role presets — the order a given role most likely wants. Widgets not listed
 * are still available (togglable in Customize) but start hidden.
 *
 * The admin's start leaves the machine room out (2026-12-20): FlowPilot's
 * heartbeat and error rate and the automations' run counts are one click away
 * under Customize and in System → Observability, not the first thing an owner
 * reads in the morning. Agent work stays — it says what waits for a person.
 */
export const ROLE_PRESETS: Partial<Record<AppRole | 'admin', string[]>> = {
  admin: ['my-day', 'business-pulse', 'needs-attention', 'finance', 'tickets', 'approvals', 'agent-work', 'content-overview', 'leads', 'live-support', 'chat-analytics', 'chat-feedback', 'aeo', 'recent-pages', 'quick-actions'],
  sales: ['my-day', 'needs-attention', 'leads', 'finance', 'business-pulse', 'agent-work'],
  marketing: ['my-day', 'content-overview', 'aeo', 'leads', 'chat-analytics', 'chat-feedback', 'recent-pages', 'agent-work'],
  support: ['my-day', 'needs-attention', 'tickets', 'live-support', 'chat-analytics', 'chat-feedback', 'agent-work'],
  accounting: ['my-day', 'needs-attention', 'finance', 'approvals', 'business-pulse', 'agent-work'],
  hr: ['my-day', 'needs-attention', 'hr', 'approvals', 'agent-work'],
  warehouse: ['my-day', 'needs-attention', 'inventory', 'agent-work'],
  purchasing: ['my-day', 'needs-attention', 'purchasing', 'approvals', 'inventory', 'agent-work'],
  projects: ['my-day', 'needs-attention', 'projects', 'agent-work'],
};

/**
 * Whether a widget is relevant for the current user: admin sees all, others
 * see a widget iff its owning module is granted to one of their roles in
 * role_module_access (#102 — the matrix, not a third hardcoded role list).
 * Pass `canAccess` from useModuleAccess().
 */
export function isWidgetRoleRelevant(
  widgetId: string,
  canAccess: (moduleId: string) => boolean,
  isAdmin: boolean,
): boolean {
  if (isAdmin) return true;
  const meta = WIDGET_META[widgetId];
  if (meta?.adminOnly) return false;
  if (!meta || !meta.moduleId) return true;
  return canAccess(meta.moduleId);
}

/** Preset key for a user's role set: admin wins, else first functional role. */
export function presetKeyForRoles(roles: AppRole[], isAdmin: boolean): AppRole | 'admin' {
  if (isAdmin) return 'admin';
  const match = (Object.keys(ROLE_PRESETS) as (AppRole | 'admin')[]).find(
    (k) => k !== 'admin' && roles.includes(k as AppRole),
  );
  return (match as AppRole) ?? 'admin';
}

/** Builds a full widget list (all ids) with visibility from the preset. */
export function buildPresetLayout(key: AppRole | 'admin') {
  const visible = new Set(ROLE_PRESETS[key] ?? ROLE_PRESETS.admin ?? DEFAULT_WIDGET_ORDER);
  const ordered = [
    ...(ROLE_PRESETS[key] ?? DEFAULT_WIDGET_ORDER),
    ...DEFAULT_WIDGET_ORDER.filter((id) => !visible.has(id)),
  ];
  return ordered.map((id) => ({ id, visible: visible.has(id) }));
}
