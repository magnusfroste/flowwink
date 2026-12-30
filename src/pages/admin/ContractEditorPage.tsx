/**
 * Contract editor page — markdown body, metadata, send-for-signature, version history.
 * The markdown is the source of truth — exposed verbatim to ClawWink via MCP.
 *
 * On the admin-surface rule (docs/contributing/admin-surfaces.md, 2026-12-13):
 * the agreement in the middle, with what belongs to it and is set up there —
 * appendices, obligations, billing and reminders, each a form too wide for a
 * 20rem panel — under it.
 *
 * Two panels, as a contact (2026-12-14): Activity — what happened (the
 * timeline: created, sent, opened, signed or declined and by whom, ended),
 * the versions and what agents changed — open by default; the details —
 * linked documents and Ask — closed. Top right Send for signature, Share and
 * the two panel toggles; the agreement's name in the breadcrumb is its menu
 * (delete last, drafts only).
 */
import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { Activity, PanelRight, Share } from 'lucide-react';
import { TitleField } from '@/components/admin/TitleField';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ContractMarkdownEditor } from '@/components/admin/contracts/ContractMarkdownEditor';
import { ContractObligationsPanel } from '@/components/admin/contracts/ContractObligationsPanel';
import { ContractBillingPanel } from '@/components/admin/contracts/ContractBillingPanel';
import { DocumentsPanel } from '@/components/admin/documents/DocumentsPanel';
import { ContractAppendicesPanel } from '@/components/admin/contracts/ContractAppendicesPanel';
import { ContractOrderFactsPanel } from '@/components/admin/contracts/ContractOrderFactsPanel';
import { SidePanel, type SidePanelSection } from '@/components/admin/side-panel/SidePanel';
import { RecordTitleMenu } from '@/components/admin/side-panel/RecordTitleMenu';
import { AgentWorkList } from '@/components/admin/crm/RecordAgentWork';
import { ContractTimeline } from '@/components/admin/contracts/ContractTimeline';
import type { ContractSignatureRow } from '@/lib/contract-timeline';
import { ReadingColumn } from '@/components/admin/side-panel/ReadingColumn';
import { DocumentSheet } from '@/components/documents/DocumentSheet';
import { AskTab } from '@/components/admin/side-panel/AskTab';
import { useSidePanelState } from '@/hooks/useSidePanelState';
import { useAuth } from '@/hooks/useAuth';
import {
  useContract, useSendContract, useContractSignatures, useContractVersions,
  useContractReadiness, publicContractUrl,
} from '@/hooks/useContractWorkflow';
import { useDeleteContract, useUpdateContract } from '@/hooks/useContracts';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { confirmAction } from "@/lib/confirm-action";

/** Below this window width one panel is open at a time. */
const BOTH_FIT = 1600;

const STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  pending_signature: 'Waiting for signature',
  active: 'Signed and active',
  expired: 'Expired',
  terminated: 'Terminated',
};

export default function ContractEditorPage() {
  const { formatDateTime } = usePlatformFormat();
  const { id } = useParams<{ id: string }>();
  const { data: contract, isLoading } = useContract(id);
  const update = useUpdateContract();
  const send = useSendContract();
  const { data: signatures = [] } = useContractSignatures(id);
  const { data: versions = [] } = useContractVersions(id);
  // What keeps the draft from going out, asked before the button is pressed.
  const { data: readiness } = useContractReadiness(id, contract?.status === 'draft');
  const { isWriter } = useAuth();
  const navigate = useNavigate();
  const remove = useDeleteContract();
  // Activity (what happened) open by default, details (what we keep beside
  // it) closed — the details keep the old 'contract' key, so a choice holds.
  const panel = useSidePanelState('contract-activity', 'timeline', true);
  const detailsPanel = useSidePanelState('contract', 'documents');
  // Both remembered open, then the window shrank: keep the Activity panel.
  useEffect(() => {
    if (panel.open && detailsPanel.open && window.innerWidth < BOTH_FIT) detailsPanel.setOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [titleDraft, setTitleDraft] = useState<string | null>(null);

  if (isLoading || !contract) {
    return (
      <AdminLayout>
        <div className="h-64 animate-pulse bg-muted/40 rounded-md" />
      </AdminLayout>
    );
  }

  const publicUrl = contract.accept_token ? publicContractUrl(contract.accept_token) : null;
  const isLocked = contract.status === 'active' || contract.status === 'terminated';
  const iconBtn = 'h-8 w-8 p-0 text-muted-foreground hover:text-foreground';
  const notReady = contract.status === 'draft' && readiness?.ready === false ? readiness : null;
  const openCount = notReady ? notReady.blocking.reduce((n, b) => n + (b.items?.length ?? 0), 0) : 0;

  const handleSend = async () => {
    await send.mutateAsync(contract);
  };

  const handleTitleBlur = async () => {
    if (titleDraft != null && titleDraft.trim() && titleDraft !== contract.title) {
      await update.mutateAsync({ id: contract.id, title: titleDraft.trim() });
    }
    setTitleDraft(null);
  };

  const copy = (text: string, what: string) => {
    navigator.clipboard.writeText(text).then(() => toast.success(`${what} copied`), () => toast.error(`Could not copy the ${what.toLowerCase()}`));
  };

  // Opening one panel closes the other unless the window holds both beside
  // the agreement (BOTH_FIT); a sheet on a phone is one at a time anyway.
  const togglePanel = (which: 'activity' | 'details') => {
    const [mine, other] = which === 'activity' ? [panel, detailsPanel] : [detailsPanel, panel];
    if (!mine.open && other.open && window.innerWidth < BOTH_FIT) other.setOpen(false);
    mine.toggle();
  };
  const showActivity = (section: string) => {
    if (detailsPanel.open && window.innerWidth < BOTH_FIT) detailsPanel.setOpen(false);
    panel.show(section);
  };
  const handleDelete = async () => {
    if (!(await confirmAction(`Delete the draft "${contract.title}"?`))) return;
    remove.mutate(contract.id, { onSuccess: () => navigate('/admin/contracts') });
  };

  const sections: SidePanelSection[] = [
    {
      id: 'timeline',
      label: 'Timeline',
      content: <ContractTimeline contract={contract} signatures={signatures as ContractSignatureRow[]} />,
    },
    {
      id: 'versions',
      label: 'Versions',
      count: versions.length || undefined,
      content: (
        <div className="space-y-1 text-[13px]">
          {versions.length === 0 ? (
            <p className="text-muted-foreground">No versions yet — a snapshot is created each time the contract is sent or signed.</p>
          ) : versions.map((v) => {
            const ver = v as { id: string; version_number: number; reason: string | null; created_at: string };
            return (
              <div key={ver.id} className="flex items-baseline justify-between gap-2 py-1">
                <span><span className="font-medium">v{ver.version_number}</span> · {(ver.reason ?? 'snapshot').replace(/_/g, ' ')}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{formatDateTime(ver.created_at)}</span>
              </div>
            );
          })}
        </div>
      ),
    },
    {
      id: 'agents',
      label: 'Agents',
      content: <AgentWorkList scope={{ contractId: contract.id }} empty="No agent has changed this agreement." />,
    },
  ];

  const detailSections: SidePanelSection[] = [
    {
      id: 'documents',
      label: 'Linked documents',
      content: (
        <DocumentsPanel
          entityType="contract"
          entityId={contract.id}
          defaultCategory="contract"
          title="Linked documents (PDFs, attachments)"
        />
      ),
    },
  ];

  const ask = isWriter ? (
    <AskTab
      subject={`the contract "${contract.title}" with ${contract.counterparty_name} (contract id ${contract.id})`}
      intro="Ask FlowPilot about this contract. Your question opens in FlowChat, where it reads the agreement, its obligations and billing."
      suggestions={[
        'Summarise what this agreement commits us to',
        'Which clauses are unusual or risky?',
        'Draft a short cover email for sending it',
      ]}
    />
  ) : undefined;

  return (
    <AdminLayout>
      {/* The top bar: where you are on the left, what you can do on the right. */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
          <Link to="/admin/contracts" className="shrink-0 hover:text-foreground">Contracts</Link>
          <span aria-hidden="true">/</span>
          {/* The agreement's name is its menu (RecordTitleMenu), as a contact's is. */}
          <RecordTitleMenu name={contract.title} label={`${contract.title} — actions`}>
            <DropdownMenuItem onSelect={() => copy(window.location.href, 'Link')}>Copy link</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => showActivity('timeline')}>Signing activity</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => showActivity('versions')}>Version history</DropdownMenuItem>
            {contract.status === 'draft' && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={handleDelete}>
                  Delete draft
                </DropdownMenuItem>
              </>
            )}
          </RecordTitleMenu>
        </nav>
        <div className="flex items-center gap-1">
          {!isLocked && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleSend}
              disabled={send.isPending || !!notReady}
              title={notReady ? `${openCount} open ${openCount === 1 ? 'value' : 'values'} left — see above the agreement` : undefined}
              data-testid="contract-send"
            >
              {contract.status === 'pending_signature' ? 'Resend link' : 'Send for signature'}
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 rounded-full px-3">
                <Share className="mr-1.5 h-3.5 w-3.5" /> Share
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => copy(window.location.href, 'Link')}>Copy link</DropdownMenuItem>
              {publicUrl && (
                <>
                  <DropdownMenuItem onSelect={() => copy(publicUrl, 'Signing link')}>Copy signing link</DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <a href={publicUrl} target="_blank" rel="noreferrer">Open signing page</a>
                  </DropdownMenuItem>
                  {isLocked && (
                    <DropdownMenuItem asChild>
                      <a href={`${publicUrl}/certificate`} target="_blank" rel="noreferrer">Open certificate</a>
                    </DropdownMenuItem>
                  )}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
          <Button
            variant="ghost"
            size="sm"
            className={cn(iconBtn, panel.open && 'bg-muted text-foreground')}
            onClick={() => togglePanel('activity')}
            aria-label={panel.open ? 'Hide activity' : 'Show activity'}
            aria-pressed={panel.open}
            title="Activity — timeline, versions, agents"
          >
            <Activity className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className={cn(iconBtn, detailsPanel.open && 'bg-muted text-foreground')}
            onClick={() => togglePanel('details')}
            aria-label={detailsPanel.open ? 'Hide contract details' : 'Show contract details'}
            aria-pressed={detailsPanel.open}
            title="Details — linked documents, Ask"
          >
            <PanelRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="flex items-start gap-6">
        <main className="min-w-0 flex-1">
          <ReadingColumn width="document" className="space-y-10 pb-24">
          <header>
            <TitleField
              value={titleDraft ?? contract.title}
              onChange={setTitleDraft}
              onBlur={handleTitleBlur}
              disabled={isLocked}
              aria-label="Contract title"
            />
            {/* ONE line: with whom, where it stands, which version. */}
            <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
              {/* Which agreement, and the way back: the number the customer and the deal call it by,
                  the deal it belongs to and the quote it was drafted from. */}
              {contract.contract_number && (
                <>
                  <span className="font-mono" data-testid="contract-number">{contract.contract_number}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              {contract.deal_id && (
                <>
                  <Link to={`/admin/deals/${contract.deal_id}`} className="underline-offset-2 hover:text-foreground hover:underline" data-testid="contract-back-to-deal">Open the deal</Link>
                  <span aria-hidden="true">·</span>
                </>
              )}
              {contract.quote_id && contract.quotes?.quote_number && (
                <>
                  <Link to={`/admin/quotes/${contract.quote_id}`} className="underline-offset-2 hover:text-foreground hover:underline">From {contract.quotes.quote_number}</Link>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span>With {contract.counterparty_name}</span>
              {contract.counterparty_email && (
                <>
                  <span aria-hidden="true">·</span>
                  <a href={`mailto:${contract.counterparty_email}`} className="hover:text-foreground">{contract.counterparty_email}</a>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{STATUS_LABELS[contract.status] ?? contract.status.replace('_', ' ')}</span>
              <span aria-hidden="true">·</span>
              <button type="button" className="hover:text-foreground" onClick={() => showActivity('versions')}>Version {contract.version}</button>
            </p>
          </header>

          <section className="space-y-3">
            {isLocked && (
              <p className="rounded-lg bg-muted px-4 py-3 text-[13px]">
                This contract is {contract.status} — the agreement text is locked. Create a new contract to amend.
              </p>
            )}
            {notReady && (
              <div className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-[13px]" data-testid="contract-not-ready">
                <p className="font-medium">
                  Not ready to send: {openCount} open {openCount === 1 ? 'value' : 'values'}
                </p>
                <ul className="mt-1.5 space-y-1 text-muted-foreground">
                  {notReady.blocking.map((b) => (
                    <li key={b.part}>
                      <span className="text-foreground">{b.part}:</span>{' '}
                      <span className="font-mono text-xs">{(b.items ?? []).join('  ')}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Write the value in the text, fill in the order details below, or the customer's fields on the company. A value that is the same for every customer belongs in the template.
                </p>
              </div>
            )}
            {/* The paper it is printed on (Settings → Documents): the customer prints this text. */}
            <ContractMarkdownEditor
              // Drawn again when the platform rewrites the text (an order fact saved on the draft).
              key={contract.body_updated_at ?? 'body'}
              contractId={contract.id}
              initialMarkdown={contract.body_markdown ?? ''}
              readOnly={isLocked}
              aiContext={`Contract "${contract.title}" with ${contract.counterparty_name}`}
              sheet={(content) => <DocumentSheet>{content}</DocumentSheet>}
            />
            <p className="text-xs text-muted-foreground">
              This is the text the customer signs: the signing page shows exactly this, and so does an agent that reads the agreement.
            </p>
          </section>

          <ContractOrderFactsPanel contractId={contract.id} isDraft={contract.status === 'draft'} />

          <ContractAppendicesPanel contractId={contract.id} />

          <ContractObligationsPanel contractId={contract.id} />

          <ContractBillingPanel contract={contract as any} />
          </ReadingColumn>
        </main>

        <SidePanel
          label="Contract activity"
          title="Activity"
          sections={sections}
          active={panel.tab}
          onActiveChange={panel.setTab}
          open={panel.open}
          onOpenChange={panel.setOpen}
        />
        <SidePanel
          label="Contract details"
          title="Details"
          sections={detailSections}
          ask={ask}
          active={detailsPanel.tab}
          onActiveChange={detailsPanel.setTab}
          open={detailsPanel.open}
          onOpenChange={detailsPanel.setOpen}
        />
      </div>
    </AdminLayout>
  );
}
