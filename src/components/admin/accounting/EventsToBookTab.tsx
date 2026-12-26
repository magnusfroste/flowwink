import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import {
  ResizablePanelGroup,
  ResizablePanel,
  ResizableHandle,
} from '@/components/ui/resizable';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ChevronDown, Loader2, Inbox, Check, Sparkles, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { useReconciliationRules, useSaveReconciliationRule } from '@/hooks/useReconciliationRules';
import { ReconciliationRulesPanel } from '@/components/admin/reconciliation/ReconciliationRulesPanel';
import { useModuleAccess } from '@/hooks/useRoleModuleAccess';
import { countOf } from '@/lib/count-words';

type ProposalStatus = 'auto' | 'propose' | 'escalate';

interface ProposedLine {
  account_code: string;
  account_name: string;
  debit_cents: number;
  credit_cents: number;
}

interface Candidate {
  template_id: string;
  name: string;
  confidence: number;
}

interface Proposal {
  bank_transaction_id: string;
  transaction_date: string;
  amount_cents: number;
  counterparty: string;
  description: string;
  status: ProposalStatus;
  confidence: number;
  suggested_template_id: string;
  suggested_template_name: string;
  suggested_amount_cents: number;
  proposed_lines: ProposedLine[];
  top_candidates: Candidate[];
  /** backend returns a string[] (e.g. ['rule:Telia → Telefoni', 'vendor-default', 'booked 2 time(s)…']) */
  match_details?: string[] | string | null;
  /** Set when a bookkeeping rule with a template decided the proposal (routing rule #0). */
  rule_id?: string | null;
  rule_name?: string | null;
}

/** "Not now" is remembered per viewer for a month — the question is not nagging. */
const RULE_PROMPT_DISMISSALS = 'accounting.rulePrompts.dismissed';
const DISMISS_DAYS = 30;
function readDismissals(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(RULE_PROMPT_DISMISSALS) ?? '{}') as Record<string, number>; } catch { return {}; }
}
function isDismissed(counterparty: string): boolean {
  const at = readDismissals()[counterparty.toLowerCase().trim()];
  return typeof at === 'number' && Date.now() - at < DISMISS_DAYS * 86_400_000;
}
function dismiss(counterparty: string): void {
  try {
    const d = readDismissals();
    d[counterparty.toLowerCase().trim()] = Date.now();
    localStorage.setItem(RULE_PROMPT_DISMISSALS, JSON.stringify(d));
  } catch { /* private mode — the question simply returns next time */ }
}

interface RuleOffer {
  counterparty: string;
  template_id: string;
  template_name: string;
}

interface ProposalsResult {
  proposals: Proposal[];
  summary: { total: number; auto: number; propose: number; escalate: number };
}

async function invokeSkill<T>(skill_name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('agent-execute', {
    body: { skill_name, arguments: args, agent_type: 'flowpilot' },
  });
  if (error) throw error;
  return (data?.result ?? data) as T;
}

export function EventsToBookTab() {
  const qc = useQueryClient();
  const { formatCurrency, formatDate } = usePlatformFormat();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [templateOverrides, setTemplateOverrides] = useState<Record<string, string>>({});
  const [batchMode, setBatchMode] = useState(false);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [view, setView] = useState<'queue' | 'booked' | 'rules'>('queue');
  // The rule loop: after a booking nobody had a rule for, ask once.
  const [ruleOffer, setRuleOffer] = useState<RuleOffer | null>(null);
  const saveRule = useSaveReconciliationRule();
  const { data: rules = [] } = useReconciliationRules();

  // propose_bookkeeping belongs to Bank & reconciliation; ask only when this
  // role may run it (see EventsToBookCard).
  const { canAccess } = useModuleAccess();
  const allowed = canAccess('reconciliation');
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['events-to-book'],
    queryFn: () => invokeSkill<ProposalsResult>('propose_bookkeeping', {}),
    staleTime: 0,
    refetchOnWindowFocus: true,
    enabled: allowed,
  });

  const { data: bookedData, refetch: refetchBooked } = useQuery({
    queryKey: ['events-booked'],
    queryFn: async () => {
      const { data: txs, error } = await supabase
        .from('bank_transactions')
        .select('id, transaction_date, amount_cents, counterparty, description, journal_entry_id')
        .not('journal_entry_id', 'is', null)
        .order('transaction_date', { ascending: false })
        .limit(50);
      if (error) throw error;
      const entryIds = (txs ?? []).map((t: any) => t.journal_entry_id).filter(Boolean);
      let entries: Record<string, any> = {};
      if (entryIds.length) {
        const { data: es } = await supabase
          .from('journal_entries')
          .select('id, voucher_series, voucher_number, description')
          .in('id', entryIds);
        entries = Object.fromEntries((es ?? []).map((e: any) => [e.id, e]));
      }
      return { rows: txs ?? [], entries };
    },
  });

  const { data: bookedCount } = useQuery({
    queryKey: ['events-booked-count'],
    queryFn: async () => {
      const { count, error } = await supabase
        .from('bank_transactions')
        .select('id', { count: 'exact', head: true })
        .not('journal_entry_id', 'is', null);
      if (error) throw error;
      return count ?? 0;
    },
  });

  const proposals = data?.proposals ?? [];
  const summary = data?.summary;

  const selected = useMemo(
    () => proposals.find((p) => p.bank_transaction_id === selectedId) ?? proposals[0] ?? null,
    [proposals, selectedId],
  );

  const bookMutation = useMutation({
    mutationFn: async (p: Proposal) => {
      const templateId = templateOverrides[p.bank_transaction_id] ?? p.suggested_template_id;
      // match_details is a string[] from the backend; guard against the array
      // (a raw .toLowerCase() on it threw and broke every Book/Batch-book).
      const md = Array.isArray(p.match_details)
        ? p.match_details.join(' ')
        : (p.match_details ?? '');
      // A changed template is the person's decision, not the rule's or the
      // vendor default's — so it is booked as keyword and the rule is offered.
      const overridden = !!templateOverrides[p.bank_transaction_id]
        && templateOverrides[p.bank_transaction_id] !== p.suggested_template_id;
      const matchSource = p.rule_id && !overridden
        ? 'rule'
        : md.toLowerCase().includes('vendor-default') && !overridden
          ? 'vendor-default'
          : 'keyword';
      const args: Record<string, unknown> = {
        action: 'create',
        template_id: templateId,
        amount_cents: p.suggested_amount_cents,
        description: p.description,
        reference_number: p.counterparty,
        bank_transaction_id: p.bank_transaction_id,
        entry_date: p.transaction_date,
        match_source: matchSource,
        ...(p.rule_id && !overridden ? { rule_id: p.rule_id } : {}),
        // Nothing is learned silently: the banner below asks, and "yes" makes the rule.
        remember_counterparty: false,
        auto_confirm: true,
      };
      const first = await invokeSkill<any>('manage_journal_entry', args);
      // If the skill is staged, the human click here IS the approval.
      // Approve the pending op and re-invoke with _approved_operation_id.
      if (first?.staged && first?.operation_id) {
        const { error: approveErr } = await supabase.rpc('approve_pending_operation', {
          p_id: first.operation_id,
        });
        if (approveErr) throw approveErr;
        const finalRes = await invokeSkill<any>('manage_journal_entry', {
          ...args,
          _approved_operation_id: first.operation_id,
        });
        if (!finalRes?.created) {
          throw new Error('Booking did not complete after approval');
        }
        return finalRes as { created: boolean; entry_id: string };
      }
      if (!first?.created) {
        throw new Error('Booking did not complete');
      }
      return first as { created: boolean; entry_id: string };
    },
    onSuccess: (res: any, p: Proposal) => {
      const v = res?.entry?.voucher_number ?? res?.voucher_number;
      toast.success(v ? `Booked — V${v}` : 'Booked');
      // The backend says when nothing decided this booking (rule_suggestion);
      // the question is asked once per counterparty, not in batch mode.
      const suggestion = res?.rule_suggestion as { counterparty?: string; template_id?: string } | undefined;
      if (suggestion?.counterparty && suggestion.template_id && !batchMode && !isDismissed(suggestion.counterparty)) {
        const templateName = p.top_candidates.find((c) => c.template_id === suggestion.template_id)?.name
          ?? p.suggested_template_name ?? 'this template';
        setRuleOffer({ counterparty: suggestion.counterparty, template_id: suggestion.template_id, template_name: templateName });
      }
      qc.invalidateQueries({ queryKey: ['events-to-book'] });
      qc.invalidateQueries({ queryKey: ['events-booked'] });
      qc.invalidateQueries({ queryKey: ['events-booked-count'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  async function bookSelected() {
    const targets = proposals.filter(
      (p) => p.status === 'auto' && checked[p.bank_transaction_id] !== false,
    );
    let ok = 0;
    for (const p of targets) {
      try {
        await bookMutation.mutateAsync(p);
        ok++;
      } catch {
        /* toast handled */
      }
    }
    toast.success(`Booked ${ok}/${targets.length}`);
    setChecked({});
    refetch();
  }

  const statusBadge = (p: Proposal) => {
    const cls =
      p.status === 'auto'
        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'
        : p.status === 'propose'
          ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20'
          : 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20';
    return (
      <Badge variant="outline" className={cn('font-normal text-[11px]', cls)}>
        {p.confidence}%
      </Badge>
    );
  };

  const autoCount = proposals.filter((p) => p.status === 'auto').length;
  const batchTargets = proposals.filter(
    (p) => p.status === 'auto' && checked[p.bank_transaction_id] !== false,
  ).length;

  if (!allowed) {
    return (
      <div className="mt-6 rounded-lg border border-border p-6 text-sm text-muted-foreground">
        Bank events are proposed and booked from Bank &amp; reconciliation, which your role is not granted.
        An admin can grant it under Users → Role Permissions.
      </div>
    );
  }

  return (
    <div className="mt-6">
      {/* Header */}
      <div className="mb-8">
        <h1 className="font-serif text-3xl md:text-4xl tracking-tight text-foreground">
          Events to book
        </h1>
        {summary && (
          <p className="mt-2 text-sm text-muted-foreground">
            {countOf(summary.total, 'event')} · {summary.auto} auto · {summary.propose} to review ·{' '}
            {summary.escalate} need template
          </p>
        )}
      </div>

      {/* Segmented control + batch toggle */}
      <div className="mb-4 flex items-center justify-between gap-4">
        <div className="inline-flex rounded-md border border-border bg-card p-0.5">
          <button
            type="button"
            onClick={() => setView('queue')}
            className={cn(
              'px-3 py-1.5 text-xs rounded-[5px] transition-colors',
              view === 'queue'
                ? 'bg-muted text-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            To book ({summary?.total ?? proposals.length})
          </button>
          <button
            type="button"
            onClick={() => setView('booked')}
            className={cn(
              'px-3 py-1.5 text-xs rounded-[5px] transition-colors',
              view === 'booked'
                ? 'bg-muted text-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            Booked ({bookedCount ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setView('rules')}
            className={cn(
              'px-3 py-1.5 text-xs rounded-[5px] transition-colors',
              view === 'rules'
                ? 'bg-muted text-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            Rules ({rules.length})
          </button>
        </div>
        {view === 'queue' && (
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Switch
                id="batch-mode"
                checked={batchMode}
                onCheckedChange={(v) => setBatchMode(v)}
              />
              <Label htmlFor="batch-mode" className="text-sm text-muted-foreground">
                Batch book
              </Label>
            </div>
            {batchMode && autoCount > 0 && (
              <Button
                size="sm"
                onClick={bookSelected}
                disabled={bookMutation.isPending || batchTargets === 0}
              >
                {bookMutation.isPending && <Loader2 className="h-3 w-3 mr-2 animate-spin" />}
                Book selected ({batchTargets})
              </Button>
            )}
          </div>
        )}
      </div>

      {ruleOffer && (
        <RuleOfferBanner
          offer={ruleOffer}
          saving={saveRule.isPending}
          onYes={async () => {
            await saveRule.mutateAsync({
              mode: 'create',
              p_name: `${ruleOffer.counterparty} → ${ruleOffer.template_name}`,
              p_match_field: 'counterparty',
              p_match_type: 'equals',
              p_pattern: ruleOffer.counterparty,
              p_suggested_template_id: ruleOffer.template_id,
              p_source: 'learned',
            });
            setRuleOffer(null);
            qc.invalidateQueries({ queryKey: ['events-to-book'] });
          }}
          onNotNow={() => { dismiss(ruleOffer.counterparty); setRuleOffer(null); }}
        />
      )}

      {view === 'rules' ? (
        <ReconciliationRulesPanel />
      ) : view === 'booked' ? (
        <BookedList data={bookedData} />
      ) : (
      <>


      <div className="rounded-lg border border-border bg-card overflow-hidden">
        {isLoading ? (
          <div className="p-12 flex items-center justify-center text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin mr-2" /> Loading…
          </div>
        ) : isError ? (
          <div className="p-12 text-center text-sm text-destructive">
            Could not load events.
          </div>
        ) : proposals.length === 0 ? (
          <div className="p-16 text-center">
            <Inbox className="h-8 w-8 mx-auto text-muted-foreground/50 mb-3" />
            <p className="text-sm text-muted-foreground">Nothing to book right now.</p>
          </div>
        ) : (
          <ResizablePanelGroup direction="horizontal" className="min-h-[520px]">
            {/* LEFT: queue */}
            <ResizablePanel defaultSize={55} minSize={35}>
              <div className="divide-y divide-border">
                {proposals.map((p) => {
                  const isSelected = selected?.bank_transaction_id === p.bank_transaction_id;
                  const isChecked = checked[p.bank_transaction_id] !== false;
                  return (
                    <button
                      key={p.bank_transaction_id}
                      type="button"
                      onClick={() => setSelectedId(p.bank_transaction_id)}
                      className={cn(
                        'w-full text-left px-5 py-4 hover:bg-muted/40 transition-colors relative flex items-center gap-4',
                        isSelected && 'bg-muted/60',
                      )}
                    >
                      {isSelected && (
                        <span className="absolute left-0 top-0 bottom-0 w-[3px] bg-primary" />
                      )}
                      {batchMode && p.status === 'auto' && (
                        <div onClick={(e) => e.stopPropagation()}>
                          <Checkbox
                            checked={isChecked}
                            onCheckedChange={(v) =>
                              setChecked((c) => ({
                                ...c,
                                [p.bank_transaction_id]: v === true,
                              }))
                            }
                          />
                        </div>
                      )}
                      <div className="w-16 shrink-0 text-xs text-muted-foreground tabular-nums">
                        {formatDate(p.transaction_date)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm text-foreground truncate">{p.counterparty}</div>
                        <div className="text-xs text-muted-foreground truncate mt-0.5">
                          {p.suggested_template_name || '—'}
                        </div>
                      </div>
                      <div className="shrink-0">{statusBadge(p)}</div>
                      <div
                        className={cn(
                          'w-28 shrink-0 text-right tabular-nums text-sm',
                          p.amount_cents < 0 ? 'text-foreground' : 'text-emerald-700 dark:text-emerald-400',
                        )}
                      >
                        {formatCurrency(p.amount_cents, undefined, {
                          minimumFractionDigits: 0,
                          maximumFractionDigits: 0,
                        })}
                      </div>
                    </button>
                  );
                })}
              </div>
            </ResizablePanel>

            <ResizableHandle withHandle />

            {/* RIGHT: detail */}
            <ResizablePanel defaultSize={45} minSize={30}>
              {selected ? (
                <ProposalDetail
                  key={selected.bank_transaction_id}
                  proposal={selected}
                  templateOverride={templateOverrides[selected.bank_transaction_id]}
                  onTemplateChange={(id) =>
                    setTemplateOverrides((o) => ({
                      ...o,
                      [selected.bank_transaction_id]: id,
                    }))
                  }
                  onBook={() => bookMutation.mutate(selected)}
                  onSkip={() => setSelectedId(null)}
                  isBooking={bookMutation.isPending}
                />
              ) : (
                <div className="p-12 text-center text-sm text-muted-foreground">
                  Select an event
                </div>
              )}
            </ResizablePanel>
          </ResizablePanelGroup>
        )}
      </div>

      {isFetching && !isLoading && (
        <div className="mt-3 text-xs text-muted-foreground flex items-center gap-2">
          <Loader2 className="h-3 w-3 animate-spin" /> Uppdaterar…
        </div>
      )}
      </>
      )}
    </div>
  );
}

/**
 * The rule loop's question. One booking nobody had a rule for → "book this
 * counterparty like this next time?" Yes makes a rule the next proposal
 * follows (at 90%, by itself after two confirmations); not now is remembered
 * for a month. Nothing is learned without an answer.
 */
function RuleOfferBanner({ offer, saving, onYes, onNotNow }: {
  offer: RuleOffer;
  saving: boolean;
  onYes: () => void;
  onNotNow: () => void;
}) {
  return (
    <div
      role="status"
      className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm"
    >
      <Sparkles className="h-4 w-4 shrink-0 text-primary" aria-hidden />
      <div className="min-w-0 flex-1">
        <span className="text-foreground">
          Book <span className="font-medium">{offer.counterparty}</span> as{' '}
          <span className="font-medium">{offer.template_name}</span> next time too?
        </span>
        <span className="text-muted-foreground"> A rule proposes it at 90% and books it by itself after two confirmations.</span>
      </div>
      <Button size="sm" onClick={onYes} disabled={saving}>
        {saving && <Loader2 className="h-3 w-3 mr-2 animate-spin" />}
        Yes, make it a rule
      </Button>
      <Button size="sm" variant="ghost" onClick={onNotNow} disabled={saving} className="text-muted-foreground">
        <X className="h-3 w-3 mr-1" aria-hidden />
        Not now
      </Button>
    </div>
  );
}

function BookedList({ data }: { data: { rows: any[]; entries: Record<string, any> } | undefined }) {
  const { formatCurrency, formatDate } = usePlatformFormat();
  const rows = data?.rows ?? [];
  const entries = data?.entries ?? {};
  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-card p-16 text-center">
        <p className="text-sm text-muted-foreground">Nothing booked yet.</p>
      </div>
    );
  }
  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden">
      <div className="divide-y divide-border">
        {rows.map((r) => {
          const entry = entries[r.journal_entry_id];
          const voucher = entry
            ? `${entry.voucher_series ?? ''}${entry.voucher_number ?? ''}`
            : '';
          return (
            <div
              key={r.id}
              className="px-5 py-4 flex items-center gap-4"
            >
              <div className="w-16 shrink-0 text-xs text-muted-foreground tabular-nums">
                {formatDate(r.transaction_date)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm text-foreground truncate">{r.counterparty || '—'}</div>
                <div className="text-xs text-muted-foreground truncate mt-0.5 flex items-center gap-1.5">
                  <Check className="h-3 w-3 text-success" />
                  {voucher || 'Booked'}
                  {entry?.description ? ` · ${entry.description}` : ''}
                </div>
              </div>
              <div
                className={cn(
                  'w-28 shrink-0 text-right tabular-nums text-sm',
                  r.amount_cents < 0 ? 'text-foreground' : 'text-emerald-700 dark:text-emerald-400',
                )}
              >
                {formatCurrency(r.amount_cents, undefined, {
                  minimumFractionDigits: 0,
                  maximumFractionDigits: 0,
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}


function ProposalDetail({
  proposal,
  templateOverride,
  onTemplateChange,
  onBook,
  onSkip,
  isBooking,
}: {
  proposal: Proposal;
  templateOverride?: string;
  onTemplateChange: (id: string) => void;
  onBook: () => void;
  onSkip: () => void;
  isBooking: boolean;
}) {
  const { formatCurrency, formatDate } = usePlatformFormat();
  const p = proposal;
  const effectiveTemplateId = templateOverride ?? p.suggested_template_id;
  const effectiveTemplateName =
    p.top_candidates.find((c) => c.template_id === effectiveTemplateId)?.name ??
    p.suggested_template_name;
  const isEscalate = p.status === 'escalate';

  return (
    <div className="p-6 md:p-8">

      <div className="mb-6">
        <div className="text-xs uppercase tracking-wider text-muted-foreground mb-2">
          {formatDate(p.transaction_date)}
        </div>
        <h2 className="font-serif text-2xl tracking-tight text-foreground">{p.counterparty}</h2>
        {p.description && (
          <p className="text-sm text-muted-foreground mt-1">{p.description}</p>
        )}
      </div>

      <div className="mb-6">
        <div className="text-xs uppercase tracking-wider text-muted-foreground mb-3">
          How it will be booked
        </div>
        {p.proposed_lines.length > 0 ? (
          <div className="rounded-md border border-border overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wider text-muted-foreground border-b border-border">
                  <th className="text-left font-normal px-4 py-2">Account</th>
                  <th className="text-right font-normal px-4 py-2 w-28">Debit</th>
                  <th className="text-right font-normal px-4 py-2 w-28">Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {p.proposed_lines.map((l, i) => (
                  <tr key={i}>
                    <td className="px-4 py-2.5">
                      <span className="tabular-nums text-muted-foreground mr-2">
                        {l.account_code}
                      </span>
                      <span className="text-foreground">{l.account_name}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-foreground">
                      {l.debit_cents ? formatCurrency(l.debit_cents) : ''}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-foreground">
                      {l.credit_cents ? formatCurrency(l.credit_cents) : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground italic">
            No proposed booking — pick a template below.
          </p>
        )}
      </div>

      <div className="mb-3 text-sm">
        {isEscalate ? (
          <p className="text-foreground">No template matched — pick one manually.</p>
        ) : (
          <>
            <span className="text-muted-foreground">Template: </span>
            <span className="text-foreground">{effectiveTemplateName}</span>
            <span className="text-muted-foreground"> · {p.confidence}% confidence</span>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={onBook} disabled={isBooking || !effectiveTemplateId}>
          {isBooking && <Loader2 className="h-3 w-3 mr-2 animate-spin" />}
          Book
        </Button>

        {p.top_candidates.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                Change template <ChevronDown className="h-3 w-3 ml-1" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-72">
              {p.top_candidates.map((c) => (
                <DropdownMenuItem
                  key={c.template_id}
                  onSelect={() => onTemplateChange(c.template_id)}
                  className={c.template_id === effectiveTemplateId ? 'bg-accent' : ''}
                >
                  <span className="flex-1 truncate">{c.name}</span>
                  <span className="text-xs text-muted-foreground ml-2 tabular-nums">
                    {c.confidence}%
                  </span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        <Button variant="ghost" size="sm" onClick={onSkip} className="ml-auto text-muted-foreground">
          Skip
        </Button>
      </div>

    </div>
  );
}
