/**
 * Contract editor page — markdown body, metadata, send-for-signature, version history.
 * The markdown is the source of truth — exposed verbatim to ClawWink via MCP.
 *
 * On the admin-surface rule (docs/contributing/admin-surfaces.md, 2026-12-13):
 * the agreement in the middle, with what belongs to it and is set up there —
 * appendices, obligations, billing and reminders, each a form too wide for a
 * 20rem panel — under it. What the page knows ABOUT the contract (signing
 * activity, versions, linked documents) is in the side panel, closed until
 * asked for. Sending for signature, Share and the panel keep their place top
 * right.
 */
import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Clock, MoreHorizontal, PanelRight, Share } from 'lucide-react';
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
import { SidePanel, type SidePanelTab } from '@/components/admin/side-panel/SidePanel';
import { AskTab } from '@/components/admin/side-panel/AskTab';
import { useSidePanelState } from '@/hooks/useSidePanelState';
import { useAuth } from '@/hooks/useAuth';
import {
  useContract, useSendContract, useContractSignatures, useContractVersions,
  publicContractUrl,
} from '@/hooks/useContractWorkflow';
import { useUpdateContract } from '@/hooks/useContracts';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';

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
  const { isWriter } = useAuth();
  const panel = useSidePanelState('contract', 'signing');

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

  const tabs: SidePanelTab[] = [
    {
      id: 'signing',
      label: `Signing${signatures.length ? ` · ${signatures.length}` : ''}`,
      content: (
        <div className="space-y-1 text-[13px]">
          {signatures.length === 0 ? (
            <p className="px-2 text-muted-foreground">No activity yet. Send the contract to capture views and signatures.</p>
          ) : signatures.map((s) => {
            const sig = s as { id: string; action: string; signer_name: string | null; signer_email: string | null; created_at: string; comment: string | null };
            return (
              <div key={sig.id} className="rounded-md px-2 py-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-medium capitalize">{sig.action}</span>
                  <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {formatDateTime(sig.created_at)}
                  </span>
                </div>
                {sig.signer_name && <div className="text-muted-foreground">{sig.signer_name} {sig.signer_email && `· ${sig.signer_email}`}</div>}
                {sig.comment && <div className="mt-1 text-xs italic">"{sig.comment}"</div>}
              </div>
            );
          })}
        </div>
      ),
    },
    {
      id: 'versions',
      label: 'Versions',
      content: (
        <div className="space-y-1 text-[13px]">
          {versions.length === 0 ? (
            <p className="px-2 text-muted-foreground">No versions yet — a snapshot is created each time the contract is sent or signed.</p>
          ) : versions.map((v) => {
            const ver = v as { id: string; version_number: number; reason: string | null; created_at: string };
            return (
              <div key={ver.id} className="flex items-baseline justify-between gap-2 rounded-md px-2 py-1.5">
                <span><span className="font-medium">v{ver.version_number}</span> · {ver.reason ?? 'snapshot'}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{formatDateTime(ver.created_at)}</span>
              </div>
            );
          })}
        </div>
      ),
    },
    {
      id: 'documents',
      label: 'Documents',
      content: (
        <DocumentsPanel
          entityType="contract"
          entityId={contract.id}
          defaultCategory="contract"
          title="Linked documents (PDFs, attachments)"
        />
      ),
    },
    {
      id: 'ask',
      label: 'Ask',
      hidden: !isWriter,
      content: (
        <AskTab
          subject={`the contract "${contract.title}" with ${contract.counterparty_name} (contract id ${contract.id})`}
          intro="Ask FlowPilot about this contract. Your question opens in FlowChat, where it reads the agreement, its obligations and billing."
          suggestions={[
            'Summarise what this agreement commits us to',
            'Which clauses are unusual or risky?',
            'Draft a short cover email for sending it',
          ]}
        />
      ),
    },
  ];

  return (
    <AdminLayout>
      {/* The top bar: where you are on the left, what you can do on the right. */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
          <Link to="/admin/contracts" className="shrink-0 hover:text-foreground">Contracts</Link>
          <span aria-hidden="true">/</span>
          <span className="truncate text-foreground">{contract.title}</span>
        </nav>
        <div className="flex items-center gap-1">
          {!isLocked && (
            <Button variant="ghost" size="sm" onClick={handleSend} disabled={send.isPending}>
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
            onClick={panel.toggle}
            aria-label={panel.open ? 'Hide contract details' : 'Show contract details'}
            aria-pressed={panel.open}
            title="Signing, versions, documents"
          >
            <PanelRight className="h-4 w-4" />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className={iconBtn} aria-label="More actions">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => panel.show('signing')}>Signing activity</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => panel.show('versions')}>Version history</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => panel.show('documents')}>Linked documents</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="flex items-start gap-6">
        <main className="mx-auto min-w-0 max-w-3xl flex-1 space-y-10 pb-24">
          <header>
            <Input
              value={titleDraft ?? contract.title}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={handleTitleBlur}
              disabled={isLocked}
              aria-label="Contract title"
              className="-ml-2 h-auto border-transparent bg-transparent px-2 py-1 text-3xl font-semibold tracking-tight shadow-none hover:border-input focus-visible:border-input disabled:cursor-default disabled:opacity-100"
            />
            {/* ONE line: with whom, where it stands, which version. */}
            <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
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
              <button type="button" className="hover:text-foreground" onClick={() => panel.show('versions')}>Version {contract.version}</button>
            </p>
          </header>

          <section className="space-y-3">
            {isLocked && (
              <p className="rounded-lg bg-muted px-4 py-3 text-[13px]">
                This contract is {contract.status} — the agreement text is locked. Create a new contract to amend.
              </p>
            )}
            <ContractMarkdownEditor
              contractId={contract.id}
              initialMarkdown={contract.body_markdown ?? ''}
              readOnly={isLocked}
              aiContext={`Contract "${contract.title}" with ${contract.counterparty_name}`}
            />
            <p className="text-xs text-muted-foreground">
              Markdown is the source of truth. ClawWink (via MCP) and the counterparty signing page render from this exact text.
            </p>
          </section>

          <ContractAppendicesPanel contractId={contract.id} />

          <ContractObligationsPanel contractId={contract.id} />

          <ContractBillingPanel contract={contract as any} />
        </main>

        <SidePanel
          label="Contract details"
          tabs={tabs}
          active={panel.tab}
          onActiveChange={panel.setTab}
          open={panel.open}
          onOpenChange={panel.setOpen}
        />
      </div>
    </AdminLayout>
  );
}
