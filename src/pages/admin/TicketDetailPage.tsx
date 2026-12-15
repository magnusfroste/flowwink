import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Activity, PanelRight, Plus, Share, Ticket as TicketIcon, X } from 'lucide-react';
import { toast } from 'sonner';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidePanel, type SidePanelSection } from '@/components/admin/side-panel/SidePanel';
import { RecordTitleMenu } from '@/components/admin/side-panel/RecordTitleMenu';
import { ReadingColumn } from '@/components/admin/side-panel/ReadingColumn';
import { AskTab } from '@/components/admin/side-panel/AskTab';
import { AgentWorkList } from '@/components/admin/crm/RecordAgentWork';
import { EntityActivityTimeline } from '@/components/admin/EntityActivityTimeline';
import { TicketConversation } from '@/components/admin/tickets/TicketConversation';
import { TicketKbSuggestions } from '@/components/admin/tickets/TicketKbSuggestions';
import { TicketTimeEntriesPanel } from '@/components/admin/tickets/TicketTimeEntriesPanel';
import { TicketSlaBadge } from '@/components/admin/tickets/TicketSlaBadge';
import { useSidePanelState } from '@/hooks/useSidePanelState';
import { useAuth } from '@/hooks/useAuth';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { useTicketSlaMap } from '@/hooks/useTicketSla';
import { useTicketTeams } from '@/hooks/useTicketTeams';
import { useTicketAssignees, assigneeLabel } from '@/hooks/useTicketAssignees';
import {
  type TicketPriority,
  type TicketStatus,
  TICKET_CATEGORY_LABELS,
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
  useTicket,
  useUpdateTicket,
  useUpdateTicketTags,
} from '@/hooks/useTickets';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { logger } from '@/lib/logger';

/*
 * A support case is a record, like a contact (docs/contributing/admin-surfaces.md):
 * the middle is the conversation with the customer and the box to answer in;
 * Activity — what happens with the case (its log, time spent, what the agents
 * did), open by default — and the side panel — what we know (status, owner,
 * requester, tags, suggested articles), with Ask in its head. Below BOTH_FIT
 * one at a time. Until 2026-12-15 the case was a 520 px drawer over the board,
 * with the conversation at the bottom of eight stacked sections and no address.
 */
const BOTH_FIT = 1600;

export default function TicketDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data: ticket, isLoading } = useTicket(id);
  const updateTicket = useUpdateTicket();
  const updateTags = useUpdateTicketTags();
  const { data: teams = [] } = useTicketTeams();
  const { data: assignees = [] } = useTicketAssignees();
  const { user, isWriter } = useAuth();
  const { formatDateTime } = usePlatformFormat();
  const [tagInput, setTagInput] = useState('');
  const panel = useSidePanelState('ticket', 'case');
  const activity = useSidePanelState('ticket-activity', 'timeline', true);

  // Both remembered open on a window too narrow for both: the record wins.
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

  const slaMap = useTicketSlaMap(useMemo(() => (ticket ? [ticket] : []), [ticket]));
  const slaStatus = ticket ? slaMap.get(ticket.id) : undefined;

  const { data: creator } = useQuery({
    queryKey: ['ticket-creator', ticket?.created_by],
    enabled: !!ticket?.created_by,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('full_name, email')
        .eq('id', ticket!.created_by as string)
        .maybeSingle();
      // A colleague's profile the reader may not see: the line says "internal user".
      if (error) logger.warn('[ticket] creator not read', error.message);
      return data;
    },
  });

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

  if (!ticket) {
    return (
      <AdminLayout>
        <div className="py-12 text-center">
          <TicketIcon className="mx-auto mb-4 h-12 w-12 text-muted-foreground opacity-50" />
          <p className="text-muted-foreground">Ticket not found</p>
          <Button variant="outline" className="mt-4" asChild>
            <Link to="/admin/tickets">Back to tickets</Link>
          </Button>
        </div>
      </AdminLayout>
    );
  }

  const tags = ticket.tags ?? [];
  const number = ticket.ticket_number || 'Ticket';
  const day = (ts: string) => formatDateTime(ts, { year: 'numeric', month: 'short', day: 'numeric', hour: undefined, minute: undefined });
  const iconBtn = 'h-8 w-8 p-0 text-muted-foreground hover:text-foreground';
  const settled = ticket.status === 'resolved' || ticket.status === 'closed';
  const requester = ticket.contact_name || ticket.lead?.name || ticket.contact_email || ticket.lead?.email;

  // resolved_at / closed_at are stamped by the ticket_clock trigger on the
  // status flip — one clock for the UI and for agents, and not the browser's.
  const setStatus = (status: TicketStatus) => updateTicket.mutate({ id: ticket.id, status });
  const setPriority = (priority: TicketPriority) => updateTicket.mutate({ id: ticket.id, priority });
  const assign = (assigned_to: string | null) => updateTicket.mutate({ id: ticket.id, assigned_to } as never);
  const addTag = (raw: string) => {
    const t = raw.trim();
    if (!t || tags.includes(t)) return;
    updateTags.mutate({ id: ticket.id, tags: [...tags, t] });
    setTagInput('');
  };
  const removeTag = (t: string) => updateTags.mutate({ id: ticket.id, tags: tags.filter((x) => x !== t) });
  const copyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    toast.success('Link copied — colleagues with access open this case');
  };

  /* The Activity panel: what happens with the case. */
  const activitySections: SidePanelSection[] = [
    {
      id: 'timeline',
      label: 'Timeline',
      content: <EntityActivityTimeline entityType="ticket" entityId={ticket.id} compact bare />,
    },
    { id: 'time', label: 'Time', content: <TicketTimeEntriesPanel ticketId={ticket.id} /> },
    {
      id: 'agents',
      label: 'Agents',
      content: <AgentWorkList scope={{ ticketId: ticket.id }} empty="No agent has changed anything on this case yet." />,
    },
  ];

  /* The side panel: what we know about the case, closed until asked for. */
  const field = 'h-8 w-full text-xs';
  const sections: SidePanelSection[] = [
    {
      id: 'case',
      label: 'Case',
      content: (
        <div className="space-y-6 text-[13px]">
          <section className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">Status</p>
                <Select value={ticket.status} onValueChange={(v) => setStatus(v as TicketStatus)}>
                  <SelectTrigger className={field} aria-label="Status"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(Object.entries(TICKET_STATUS_LABELS) as [TicketStatus, string][]).map(([val, label]) => (
                      <SelectItem key={val} value={val}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">Priority</p>
                <Select value={ticket.priority} onValueChange={(v) => setPriority(v as TicketPriority)}>
                  <SelectTrigger className={field} aria-label="Priority"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(Object.entries(TICKET_PRIORITY_LABELS) as [TicketPriority, string][]).map(([val, label]) => (
                      <SelectItem key={val} value={val}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <p className="text-xs text-muted-foreground">Assigned to</p>
                {user?.id && ticket.assigned_to !== user.id && (
                  <button type="button" className="text-xs text-muted-foreground hover:text-foreground hover:underline" onClick={() => assign(user.id)}>
                    Assign to me
                  </button>
                )}
              </div>
              <Select value={ticket.assigned_to ?? 'none'} onValueChange={(v) => assign(v === 'none' ? null : v)}>
                <SelectTrigger className={field} aria-label="Assigned to"><SelectValue placeholder="Unassigned" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {assignees.map((a) => <SelectItem key={a.id} value={a.id}>{assigneeLabel(a)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Team / queue</p>
              <Select
                value={ticket.team_id ?? 'none'}
                onValueChange={(v) => updateTicket.mutate({ id: ticket.id, team_id: v === 'none' ? null : v } as never)}
              >
                <SelectTrigger className={field} aria-label="Team"><SelectValue placeholder="Unassigned" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {teams.filter((t) => t.is_active).map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">SLA</span>
              <TicketSlaBadge status={slaStatus} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Category</span>
              <span>{TICKET_CATEGORY_LABELS[ticket.category]}</span>
            </div>
          </section>

          <section className="space-y-1.5">
            <p className="font-sans text-xs font-medium text-muted-foreground">Requester</p>
            {requester ? <p>{requester}</p> : <p className="text-muted-foreground">Nobody named.</p>}
            {ticket.contact_email && requester !== ticket.contact_email && (
              <a href={`mailto:${ticket.contact_email}`} className="block truncate text-muted-foreground hover:underline">{ticket.contact_email}</a>
            )}
            {ticket.lead && (
              <Link to={`/admin/contacts/${ticket.lead.id}`} className="block text-muted-foreground hover:text-foreground hover:underline">Open contact</Link>
            )}
            {ticket.company && (
              <Link to={`/admin/companies/${ticket.company.id}`} className="block text-muted-foreground hover:text-foreground hover:underline">{ticket.company.name}</Link>
            )}
          </section>

          <section className="space-y-2">
            <p className="font-sans text-xs font-medium text-muted-foreground">Tags</p>
            <div className="flex flex-wrap items-center gap-1.5">
              {tags.map((t) => (
                <Badge key={t} variant="outline" className="gap-1 pl-2 pr-1 text-[11px] font-normal">
                  {t}
                  <button type="button" onClick={() => removeTag(t)} className="rounded p-0.5 hover:bg-muted" aria-label={`Remove tag ${t}`}>
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
              <Input
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addTag(tagInput);
                  }
                }}
                placeholder="Add tag…"
                className="h-7 w-28 text-xs"
              />
              {tagInput.trim() && (
                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => addTag(tagInput)} aria-label="Add tag">
                  <Plus className="h-3 w-3" />
                </Button>
              )}
            </div>
          </section>

          <section className="space-y-1 text-xs text-muted-foreground">
            <p>Opened {formatDateTime(ticket.created_at)}{ticket.source ? ` · via ${ticket.source}` : ''}</p>
            {ticket.created_by && <p>Created by {creator?.full_name || creator?.email || 'internal user'}</p>}
            {ticket.resolved_at && <p>Resolved {formatDateTime(ticket.resolved_at)}</p>}
            {ticket.closed_at && <p>Closed {formatDateTime(ticket.closed_at)}</p>}
          </section>
        </div>
      ),
    },
    {
      id: 'articles',
      label: 'Articles',
      content: <TicketKbSuggestions ticket={ticket as never} />,
    },
  ];
  const ask = isWriter ? (
    <AskTab
      subject={`the support case ${number} "${ticket.subject}" (ticket id ${ticket.id})`}
      intro="Ask FlowPilot about this case. Your question opens in FlowChat, where it reads the conversation, the customer and the knowledge base."
      suggestions={[
        'Draft a reply to the customer',
        'Summarise the case so far',
        'Which knowledge base article answers this?',
      ]}
    />
  ) : undefined;

  return (
    <AdminLayout>
      {/* The top bar: where you are on the left, what you can do on the right. */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
          <Link to="/admin/tickets" className="shrink-0 hover:text-foreground">Tickets</Link>
          <span aria-hidden="true">/</span>
          {/* The case number is its menu (RecordTitleMenu), as a contact's name is. */}
          <RecordTitleMenu name={number} label={`${number} — actions`}>
            <DropdownMenuItem onSelect={copyLink}>Copy link</DropdownMenuItem>
            {user?.id && ticket.assigned_to !== user.id && (
              <DropdownMenuItem onSelect={() => assign(user.id)}>Assign to me</DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => showPanel('activity', 'time')}>Log time</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => showPanel('details', 'articles')}>Suggested articles</DropdownMenuItem>
            <DropdownMenuSeparator />
            {settled ? (
              <DropdownMenuItem onSelect={() => setStatus('open')}>Reopen</DropdownMenuItem>
            ) : (
              <DropdownMenuItem onSelect={() => setStatus('resolved')}>Mark resolved</DropdownMenuItem>
            )}
            {ticket.status !== 'closed' && <DropdownMenuItem onSelect={() => setStatus('closed')}>Close case</DropdownMenuItem>}
          </RecordTitleMenu>
        </nav>
        <div className="flex items-center gap-1">
          {!settled && (
            <Button variant="ghost" size="sm" onClick={() => setStatus('resolved')} disabled={updateTicket.isPending}>
              Mark resolved
            </Button>
          )}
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
            title="Activity — timeline, time, agents"
          >
            <Activity className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className={cn(iconBtn, panel.open && 'bg-muted text-foreground')}
            onClick={() => togglePanel('details')}
            aria-label={panel.open ? 'Hide case details' : 'Show case details'}
            aria-pressed={panel.open}
            title="Details — status, owner, requester, tags, articles, Ask"
          >
            <PanelRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="flex items-start gap-6">
        <main className="min-w-0 flex-1">
          <ReadingColumn width="record" className="space-y-10 pb-24">
            <header>
              <h1 className="text-3xl font-semibold leading-tight tracking-tight">{ticket.subject}</h1>
              {/* ONE line: where the case stands, who asked, since when. */}
              <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
                <button type="button" onClick={() => showPanel('details', 'case')} className="hover:text-foreground hover:underline">
                  {TICKET_STATUS_LABELS[ticket.status]}
                </button>
                {(ticket.priority === 'high' || ticket.priority === 'urgent') && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-600 dark:text-amber-500">{TICKET_PRIORITY_LABELS[ticket.priority]}</span>
                  </>
                )}
                {requester && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{requester}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>Opened {day(ticket.created_at)}</span>
                {!ticket.assigned_to && !settled && (
                  <>
                    <span aria-hidden="true">·</span>
                    <button type="button" onClick={() => showPanel('details', 'case')} className="text-amber-600 hover:underline dark:text-amber-500">
                      Nobody owns it
                    </button>
                  </>
                )}
              </p>
            </header>

            {ticket.description && (
              <section>
                <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{ticket.description}</p>
              </section>
            )}

            <TicketConversation ticket={ticket} />
          </ReadingColumn>
        </main>

        <SidePanel
          label="Case activity"
          title="Activity"
          sections={activitySections}
          active={activity.tab}
          onActiveChange={activity.setTab}
          open={activity.open}
          onOpenChange={activity.setOpen}
        />
        <SidePanel
          label="Case details"
          title="Details"
          sections={sections}
          ask={ask}
          active={panel.tab}
          onActiveChange={panel.setTab}
          open={panel.open}
          onOpenChange={panel.setOpen}
        />
      </div>
    </AdminLayout>
  );
}
