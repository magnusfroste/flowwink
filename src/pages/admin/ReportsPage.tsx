import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Activity, FileBarChart, Loader2, Lock, PanelLeft, PanelRight, Search, Share, Unlock, X } from 'lucide-react';
import { toast } from 'sonner';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { callSkill } from '@/lib/call-skill';
import { useAuth } from '@/hooks/useAuth';
import { useOwnershipLens } from '@/hooks/useOwnershipLens';
import { applyLens } from '@/lib/ownership';
import { LensToggle } from '@/components/admin/LensToggle';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { AdminPageContainer } from '@/components/admin/AdminPageContainer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { SidePanel, type SidePanelSection } from '@/components/admin/side-panel/SidePanel';
import { RecordTitleMenu } from '@/components/admin/side-panel/RecordTitleMenu';
import { ReadingColumn } from '@/components/admin/side-panel/ReadingColumn';
import { ReadingTextSize } from '@/components/admin/side-panel/ReadingTextSize';
import { AskTab } from '@/components/admin/side-panel/AskTab';
import { useSidePanelState } from '@/hooks/useSidePanelState';
import { useIsMobile } from '@/hooks/use-mobile';
import { useMinWidth } from '@/hooks/use-min-width';
import { cn } from '@/lib/utils';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { ReportBody } from '@/components/admin/reports/ReportBody';
import { subjectHref, subjectLabel } from '@/lib/report-subjects';
import {
  useArchiveReport, useReports, useReportVersions, useRestoreReportVersion, useSetReportDetails,
  type ReportCard, type ReportVersion,
} from '@/hooks/useReports';

const LIST_KEY = 'reports:list-open';
/**
 * Room for the list beside the report: the admin menu, the list and an open
 * panel together left a 768–1280 px window a column too narrow to read
 * (2026-12-13). Below these widths the list opens as a sheet instead.
 */
const LIST_DOCKS_AT = 1024;
const LIST_DOCKS_WITH_PANEL_AT = 1440;
const ALL = '__all__';
/** Both panels beside the report and the list: below this, one at a time. */
const BOTH_FIT = 1800;

/**
 * Reports — what agents worked out, as pages (src/lib/modules/reports-module.ts).
 * Agents publish (publish_report); a person reads, archives, restores a
 * version and renames — and what a person renames, agents keep.
 *
 * A reading surface (docs/contributing/admin-surfaces.md, 2026-12-13): the
 * report in the middle with one line of who and when; the list on the left
 * shows each report once, search first, and can be put away. Since
 * 2026-12-15 it has two panels, as a contact and a wiki page: Activity — its
 * versions — and Details — what it is, with Ask in the head — both closed
 * until opened (it is read first); the report's name in the breadcrumb is its
 * menu, archive last.
 */
export default function ReportsPage() {
  const { slug } = useParams<{ slug?: string }>();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState(false);
  const [listOpen, setListOpen] = useState(() => {
    try { return localStorage.getItem(LIST_KEY) !== 'false'; } catch { return true; }
  });
  const [mobileListOpen, setMobileListOpen] = useState(false);
  const panel = useSidePanelState('reports', 'info');
  const activity = useSidePanelState('reports-activity', 'history');
  // Both remembered open on a window too narrow for both: keep one.
  useEffect(() => {
    if (panel.open && activity.open && window.innerWidth < BOTH_FIT) activity.setOpen(false);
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
  const anyPanelOpen = panel.open || activity.open;
  const roomForList = useMinWidth(anyPanelOpen && !isMobile ? LIST_DOCKS_WITH_PANEL_AT : LIST_DOCKS_AT);
  const listAsSheet = isMobile || !roomForList;
  const { data: reports = [], isLoading, isError } = useReports(showArchived);

  // ?for=accounting — the reports written for one module's people, as the
  // accounting workspace links them. A chip shows it and clears it.
  const audience = params.get('for');
  // ONE lens across the admin: "Mine" here is the reports I asked an agent
  // for, the same chip as on projects and contacts — a filter, never a wall.
  const { lens, uid, coveredUids } = useOwnershipLens();
  const forAudience = useMemo(
    () => applyLens(reports.filter((r) => !audience || r.audience_module === audience), 'reports', lens, uid, coveredUids),
    [reports, audience, lens, uid, coveredUids],
  );
  const categories = useMemo(() => [...new Set(forAudience.map((r) => r.category).filter(Boolean) as string[])].sort(), [forAudience]);
  const shown = forAudience.filter((r) =>
    (!category || r.category === category) &&
    (!search || `${r.title} ${r.description ?? ''} ${r.tags.join(' ')}`.toLowerCase().includes(search.toLowerCase())));
  const current = reports.find((r) => r.slug === slug) ?? null;
  const { data: versions = [], isLoading: versionsLoading } = useReportVersions(current?.id);
  const archive = useArchiveReport();
  const restore = useRestoreReportVersion();
  const version = Number(params.get('v')) || null;
  const setVersion = (v: number | null) => {
    const p = new URLSearchParams(params);
    if (v) p.set('v', String(v)); else p.delete('v');
    setParams(p);
  };
  const shownVersion = current ? versions.find((v) => v.version === (version ?? current.current_version)) ?? versions[0] : undefined;

  // The overview dashboard is published by a daily automation, but an
  // instance that got the module before its automation (an existing one) has
  // none yet: an admin creates it here with one click.
  const { isAdmin } = useAuth();
  const qc = useQueryClient();
  const createOverview = useMutation({
    mutationFn: () => callSkill<{ slug?: string }>('publish_overview_dashboard'),
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ['reports'] }); navigate(`/admin/reports/${r.slug ?? 'overview'}`); },
    onError: (e: Error) => toast.error(e.message),
  });
  const hasOverview = reports.some((r) => r.slug === 'overview') || showArchived;
  const canCreateOverview = isAdmin && !isLoading && !hasOverview;

  const toggleList = () => {
    if (listAsSheet) { setMobileListOpen((o) => !o); return; }
    setListOpen((o) => {
      try { localStorage.setItem(LIST_KEY, String(!o)); } catch { /* ignore */ }
      return !o;
    });
  };
  const copy = (text: string, what: string) => navigator.clipboard.writeText(text).then(
    () => toast.success(`${what} copied`), () => toast.error(`Could not copy the ${what.toLowerCase()}`));
  const toggleArchived = () => {
    if (!current) return;
    archive.mutate({ p_slug: current.slug, p_archived: current.status !== 'archived' }, {
      onSuccess: () => { if (current.status !== 'archived') navigate('/admin/reports'); },
    });
  };

  const list = (
    <ReportList
      reports={shown}
      activeSlug={slug}
      audience={audience}
      search={search}
      onSearch={setSearch}
      categories={categories}
      category={category}
      onCategory={setCategory}
      showArchived={showArchived}
      onShowArchived={setShowArchived}
      onClearAudience={() => { const p = new URLSearchParams(params); p.delete('for'); setParams(p); }}
      isLoading={isLoading}
      isError={isError}
      onPick={() => setMobileListOpen(false)}
    />
  );

  const activitySections: SidePanelSection[] = current ? [
    {
      id: 'history',
      label: 'Versions',
      count: versions.length || undefined,
      content: (
        <ReportHistory
          versions={versions}
          current={current.current_version}
          reading={shownVersion?.version}
          onRead={(v) => setVersion(v === current.current_version ? null : v)}
        />
      ),
    },
  ] : [];
  const sections: SidePanelSection[] = current ? [
    { id: 'info', label: 'Info', content: <ReportInfo report={current} version={shownVersion} onEdit={() => setEditing(true)} /> },
  ] : [];
  const ask = current ? (
    <AskTab
      subject={`the report "${current.title}" (slug ${current.slug})`}
      intro="Ask FlowPilot about this report. Your question opens in FlowChat, where it reads the report alongside the rest of what it knows."
      suggestions={['Summarise this report in three points', 'What should we do about what it shows?', 'What changed since the previous version?']}
    />
  ) : undefined;

  const iconBtn = 'h-8 w-8 p-0 text-muted-foreground hover:text-foreground';

  return (
    <AdminLayout>
      <AdminPageContainer>
        {/* The top bar: where you are on the left, what you can do on the right. */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <Button
              variant="ghost" size="sm" className={iconBtn} onClick={toggleList} title="Report list"
              aria-label={listAsSheet ? 'Show report list' : listOpen ? 'Hide report list' : 'Show report list'}
              aria-pressed={listAsSheet ? mobileListOpen : listOpen}
            >
              <PanelLeft className="h-4 w-4" />
            </Button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
              <Link to="/admin/reports" className="shrink-0 hover:text-foreground">Reports</Link>
              {current && (
                <>
                  <span aria-hidden="true">/</span>
                  {/* The report's name is its menu (RecordTitleMenu), as a contact's is. */}
                  <RecordTitleMenu name={current.title} label={`${current.title} — actions`}>
                    <DropdownMenuItem onSelect={() => copy(`${window.location.origin}/admin/reports/${current.slug}`, 'Link')}>Copy link</DropdownMenuItem>
                    {shownVersion?.format === 'markdown' && (
                      <DropdownMenuItem onSelect={() => copy(shownVersion.content, 'Text')}>Copy as Markdown</DropdownMenuItem>
                    )}
                    <DropdownMenuItem onSelect={() => setEditing(true)}>Edit details</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => showPanel('activity', 'history')}>Version history</DropdownMenuItem>
                    {canCreateOverview && (
                      <DropdownMenuItem disabled={createOverview.isPending} onSelect={() => createOverview.mutate()}>
                        Create the overview dashboard
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    <ReadingTextSize />
                    <DropdownMenuSeparator />
                    <DropdownMenuItem disabled={archive.isPending} onSelect={toggleArchived}>
                      {current.status === 'archived' ? 'Restore from archive' : 'Archive report'}
                    </DropdownMenuItem>
                  </RecordTitleMenu>
                </>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-1">
            {current && (
              <>
                <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>Edit details</Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="h-8 rounded-full px-3">
                      <Share className="mr-1.5 h-3.5 w-3.5" /> Share
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => copy(`${window.location.origin}/admin/reports/${current.slug}`, 'Link')}>Copy link</DropdownMenuItem>
                    {shownVersion?.format === 'markdown' && (
                      <DropdownMenuItem onSelect={() => copy(shownVersion.content, 'Text')}>Copy as Markdown</DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
                <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
                <Button
                  variant="ghost" size="sm" className={cn(iconBtn, activity.open && 'bg-muted text-foreground')}
                  onClick={() => togglePanel('activity')} title="Activity — versions"
                  aria-label={activity.open ? 'Hide activity' : 'Show activity'} aria-pressed={activity.open}
                >
                  <Activity className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost" size="sm" className={cn(iconBtn, panel.open && 'bg-muted text-foreground')}
                  onClick={() => togglePanel('details')} title="Details — info, Ask"
                  aria-label={panel.open ? 'Hide report details' : 'Show report details'} aria-pressed={panel.open}
                >
                  <PanelRight className="h-4 w-4" />
                </Button>
              </>
            )}
            {/* Nothing picked and no overview yet: the one thing an admin can do here. */}
            {!current && canCreateOverview && (
              <Button variant="ghost" size="sm" disabled={createOverview.isPending} onClick={() => createOverview.mutate()}>
                Create the overview dashboard
              </Button>
            )}
          </div>
        </div>

        <div className="mt-4 flex gap-6">
          {!listAsSheet && listOpen && <aside aria-label="Reports" className="w-64 shrink-0">{list}</aside>}
          <main className="min-w-0 flex-1">
            {current ? (
              <ReportView
                report={current}
                version={shownVersion}
                loading={versionsLoading}
                restoring={restore.isPending}
                onRestore={(v) => restore.mutate({ p_slug: current.slug, p_version: v }, { onSuccess: () => setVersion(null) })}
                onShow={(section) => showPanel(section === 'history' ? 'activity' : 'details', section)}
              />
            ) : slug && !isLoading ? (
              <p className="pt-8 text-sm text-muted-foreground">No report <code>{slug}</code> that your role may read.</p>
            ) : (
              <ReadingColumn className="pt-16 text-center text-sm text-muted-foreground">
                <FileBarChart className="mx-auto mb-3 h-8 w-8" />
                {reports.length === 0 && !isLoading ? <EmptyList /> : 'Pick a report from the list.'}
              </ReadingColumn>
            )}
          </main>
          {current && (
            <SidePanel
              label="Report activity" title="Activity" sections={activitySections}
              active={activity.tab} onActiveChange={activity.setTab} open={activity.open} onOpenChange={activity.setOpen}
            />
          )}
          {current && (
            <SidePanel
              label="Report details" title="Details" sections={sections} ask={ask}
              active={panel.tab} onActiveChange={panel.setTab} open={panel.open} onOpenChange={panel.setOpen}
            />
          )}
        </div>

        {listAsSheet && (
          <Sheet open={mobileListOpen} onOpenChange={setMobileListOpen}>
            <SheetContent side="left" className="w-[85vw] max-w-xs overflow-y-auto">
              <SheetHeader className="sr-only">
                <SheetTitle>Reports</SheetTitle>
                <SheetDescription>Search and every report.</SheetDescription>
              </SheetHeader>
              <div className="mt-6">{list}</div>
            </SheetContent>
          </Sheet>
        )}
        {current && <DetailsDialog report={current} open={editing} onOpenChange={setEditing} />}
      </AdminPageContainer>
    </AdminLayout>
  );
}

function EmptyList() {
  return (
    <div className="text-left">
      <p className="font-medium text-foreground">No reports yet.</p>
      <p className="mt-1">Ask FlowPilot or Flowwork for one — "make a report of last month's costs" — or give an external agent the
        <code className="mx-1">publish_report</code> skill over MCP.</p>
    </div>
  );
}

/** Each report once, search first; category, audience, lens and archive filter it. */
function ReportList({
  reports, activeSlug, audience, search, onSearch, categories, category, onCategory,
  showArchived, onShowArchived, onClearAudience, isLoading, isError, onPick,
}: {
  reports: ReportCard[]; activeSlug?: string; audience: string | null;
  search: string; onSearch: (s: string) => void;
  categories: string[]; category: string | null; onCategory: (c: string | null) => void;
  showArchived: boolean; onShowArchived: (b: boolean) => void; onClearAudience: () => void;
  isLoading: boolean; isError: boolean; onPick: () => void;
}) {
  const { formatDate } = usePlatformFormat();
  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input value={search} onChange={(e) => onSearch(e.target.value)} placeholder="Search reports" aria-label="Search reports" className="pl-8" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <LensToggle />
        {categories.length > 0 && (
          <Select value={category ?? ALL} onValueChange={(v) => onCategory(v === ALL ? null : v)}>
            <SelectTrigger className="h-7 w-auto gap-1 border-border/60 text-xs" aria-label="Category"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All categories</SelectItem>
              {categories.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </div>
      {audience && (
        <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">
          For {audience}
          <button type="button" aria-label="Show every report" className="hover:text-foreground" onClick={onClearAudience}>
            <X className="h-3 w-3" />
          </button>
        </span>
      )}
      <label className="flex items-center gap-2 text-xs text-muted-foreground">
        <Switch checked={showArchived} onCheckedChange={onShowArchived} /> Show archived
      </label>
      {isLoading ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        : isError ? <p className="text-sm text-destructive">Could not read the reports.</p>
          : reports.length === 0 ? <p className="px-2 text-[13px] text-muted-foreground">No report matches.</p>
            : (
              <ul className="-mx-2">
                {reports.map((r) => (
                  <li key={r.id}>
                    <Link
                      to={`/admin/reports/${r.slug}${audience ? `?for=${encodeURIComponent(audience)}` : ''}`}
                      onClick={onPick}
                      aria-current={r.slug === activeSlug ? 'page' : undefined}
                      className={cn('block rounded-md px-2 py-1.5 transition-colors hover:bg-muted',
                        r.slug === activeSlug && 'bg-muted', r.status === 'archived' && 'opacity-60')}
                    >
                      <span className={cn('block truncate text-sm', r.slug === activeSlug && 'font-medium')}>{r.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {formatDate(r.updated_at)}{r.status === 'archived' ? ' · archived' : ''}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
    </div>
  );
}

function ReportView({ report, version, loading, restoring, onRestore, onShow }: {
  report: ReportCard; version: ReportVersion | undefined; loading: boolean; restoring: boolean;
  onRestore: (v: number) => void; onShow: (section: 'history' | 'info') => void;
}) {
  const { formatDateTime } = usePlatformFormat();
  const isOld = !!version && version.version !== report.current_version;
  const quiet = 'hover:text-foreground';

  return (
    // A report reads at the platform's document width, written or HTML: an agent's
    // page is laid out in the same column as every document a person reads.
    <ReadingColumn as="article" width="document" className="pb-24 pt-4">
      <h1 className="flex items-center gap-2 font-serif text-3xl leading-tight">
        {report.title}
        {report.locked_fields.length > 0 && <Lock className="h-4 w-4 text-muted-foreground" aria-label="Set by a person — agents keep it" />}
      </h1>
      {version && (
        <p className="mt-3 text-[13px] text-muted-foreground">
          {version.requested_by ? `${version.requested_by} via ${version.published_by}` : version.published_by}
          {' · '}{formatDateTime(version.created_at)}
          {' · '}Version {version.version}
          {report.status === 'archived' && ' · Archived'}
          {/* The report alone, as a page: the whole window, still behind the sign-in. */}
          {' · '}<Link to={`/admin/reports/${report.slug}/page`} className="underline-offset-2 hover:text-foreground hover:underline" data-testid="report-open-as-page">Open as page</Link>
        </p>
      )}

      {isOld && version && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted p-3 text-[13px]">
          <span>You are reading version {version.version}{version.note ? ` — ${version.note}` : ''}. The current one is {report.current_version}.</span>
          <Button size="sm" variant="outline" disabled={restoring} onClick={() => onRestore(version.version)}>Restore as newest</Button>
        </div>
      )}

      <div className="mt-8">
        {loading ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          : version ? <ReportBody format={version.format} content={version.content} />
            : <p className="text-sm text-muted-foreground">This report has no content yet.</p>}
      </div>

      {/* What leads elsewhere: one quiet row, each opening its panel. */}
      <div className="mt-12 flex flex-wrap gap-x-4 gap-y-1 border-t border-border/60 pt-4 text-[13px] text-muted-foreground">
        <button type="button" className={quiet} onClick={() => onShow('history')}>
          {report.current_version === 1 ? '1 version' : `${report.current_version} versions`}
        </button>
        <button type="button" className={quiet} onClick={() => onShow('info')}>Details</button>
      </div>
    </ReadingColumn>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[96px_1fr] gap-2 px-2 py-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

/** What the report is, who published it, who it is for and what it is about. */
function ReportInfo({ report, version, onEdit }: { report: ReportCard; version: ReportVersion | undefined; onEdit: () => void }) {
  const { formatDateTime } = usePlatformFormat();
  const href = report.subject_type ? subjectHref(report.subject_type, report.subject_id) : null;
  return (
    <div className="space-y-5 text-[13px]">
      {report.description && <p className="px-2">{report.description}</p>}
      <dl>
        {report.category && <Row label="Category">{report.category}</Row>}
        {report.audience_module && <Row label="Written for">{report.audience_module}</Row>}
        {report.subject_type && (
          <Row label="About">
            {href
              ? <Link to={href} className="underline-offset-2 hover:underline">{subjectLabel(report.subject_type)} →</Link>
              : `${subjectLabel(report.subject_type)}${report.subject_id ? ` ${report.subject_id}` : ''}`}
          </Row>
        )}
        {version && <Row label="Published by">{version.published_by}</Row>}
        {version?.requested_by && <Row label="Asked by">{version.requested_by}</Row>}
        <Row label="Updated">{formatDateTime(report.updated_at)}</Row>
        {report.tags.length > 0 && <Row label="Tags">{report.tags.join(', ')}</Row>}
        <Row label="Address"><span className="font-mono text-xs">{report.slug}</span></Row>
        {report.status === 'archived' && <Row label="Status">Archived</Row>}
      </dl>
      {report.locked_fields.length > 0 && (
        <p className="px-2 text-muted-foreground">
          Set by a person, kept when an agent publishes again: {report.locked_fields.join(', ')}.
        </p>
      )}
      <Button variant="outline" size="sm" onClick={onEdit}>Edit details</Button>
    </div>
  );
}

/** Every version, newest first; the one being read is marked, any can be read. */
function ReportHistory({ versions, current, reading, onRead }: {
  versions: ReportVersion[]; current: number; reading: number | undefined; onRead: (v: number) => void;
}) {
  const { formatDateTime } = usePlatformFormat();
  if (versions.length === 0) return <p className="px-2 text-[13px] text-muted-foreground">No versions yet.</p>;
  return (
    <ul className="space-y-0.5 text-[13px]">
      {versions.map((v) => (
        <li key={v.version}>
          <button
            type="button"
            onClick={() => onRead(v.version)}
            aria-current={v.version === reading ? 'true' : undefined}
            className={cn('block w-full rounded-md px-2 py-1.5 text-left hover:bg-muted', v.version === reading && 'bg-muted')}
          >
            <span className="flex items-baseline justify-between gap-2">
              <span className={cn(v.version === reading && 'font-medium')}>
                Version {v.version}{v.version === current ? ' · current' : ''}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">{formatDateTime(v.created_at)}</span>
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {v.note || (v.requested_by ? `${v.requested_by} via ${v.published_by}` : v.published_by)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function DetailsDialog({ report, open, onOpenChange }: { report: ReportCard; open: boolean; onOpenChange: (o: boolean) => void }) {
  const save = useSetReportDetails();
  const [title, setTitle] = useState(report.title);
  const [description, setDescription] = useState(report.description ?? '');
  const [category, setCategory] = useState(report.category ?? '');
  const locked = new Set(report.locked_fields);
  return (
    <Dialog open={open} onOpenChange={(o) => { if (o) { setTitle(report.title); setDescription(report.description ?? ''); setCategory(report.category ?? ''); } onOpenChange(o); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Report details</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">What you change here is kept: an agent's next version will not overwrite it. Unlock a field to hand it back to the agents.</p>
        {([
          ['title', 'Title', title, setTitle],
          ['description', 'Description', description, setDescription],
          ['category', 'Category', category, setCategory],
        ] as const).map(([field, label, value, set]) => (
          <div key={field} className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor={`report-${field}`}>{label}</Label>
              {locked.has(field) && (
                <Button type="button" size="sm" variant="ghost" className="h-6 text-xs"
                  onClick={() => save.mutate({ p_slug: report.slug, p_unlock: [field] })}>
                  <Unlock className="mr-1 h-3 w-3" /> Hand back to agents
                </Button>
              )}
            </div>
            {field === 'description'
              ? <Textarea id={`report-${field}`} value={value} onChange={(e) => set(e.target.value)} rows={3} />
              : <Input id={`report-${field}`} value={value} onChange={(e) => set(e.target.value)} />}
          </div>
        ))}
        <DialogFooter>
          <Button disabled={save.isPending} onClick={() => save.mutate({
            p_slug: report.slug,
            ...(title !== report.title ? { p_title: title } : {}),
            ...(description !== (report.description ?? '') ? { p_description: description } : {}),
            ...(category !== (report.category ?? '') ? { p_category: category } : {}),
          }, { onSuccess: () => onOpenChange(false) })}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
