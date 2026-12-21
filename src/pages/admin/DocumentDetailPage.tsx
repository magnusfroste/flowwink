/**
 * One document — /admin/documents/:id.
 *
 * On the admin-surface rule (docs/contributing/admin-surfaces.md, 2026-12-13):
 * what the document holds is the middle, under its title and ONE line (file,
 * size, version, signed). Two panels, as a contact (2026-12-14): Activity —
 * its versions and signature requests, what happens to it — and the details
 * — its share links, with Ask in the head. Both closed until asked for (a
 * document is read first); below BOTH_FIT one at a time. Open file, Share and
 * the two panel toggles top right; the document's name in the breadcrumb is
 * its menu, delete last.
 */
import { ReadingTextSize } from '@/components/admin/side-panel/ReadingTextSize';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Activity, PanelRight, Share } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { SidePanel, type SidePanelSection } from '@/components/admin/side-panel/SidePanel';
import { RecordTitleMenu } from '@/components/admin/side-panel/RecordTitleMenu';
import { ReadingColumn } from '@/components/admin/side-panel/ReadingColumn';
import { AskTab } from '@/components/admin/side-panel/AskTab';
import { useSidePanelState } from '@/hooks/useSidePanelState';
import { useAuth } from '@/hooks/useAuth';
import { useDocument, useDeleteDocument, isDownloadableDocument } from '@/hooks/useDocuments';
import {
  DocumentContent, DocumentVersions, DocumentShares, DocumentSignatures,
} from '@/components/admin/documents/DocumentParts';
import { fmtBytes, openDocumentFile } from '@/lib/document-files';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

/** Below this window width one panel is open at a time. */
const BOTH_FIT = 1600;

export default function DocumentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: doc, isLoading } = useDocument(id);
  const deleteDoc = useDeleteDocument();
  const { isWriter } = useAuth();
  const { formatDateTime } = usePlatformFormat();
  // The details keep the old 'document' key, so a reader's choice holds.
  const panel = useSidePanelState('document', 'shares');
  const activity = useSidePanelState('document-activity', 'versions');
  // Both remembered open, then the window shrank: keep the details.
  useEffect(() => {
    if (panel.open && activity.open && window.innerWidth < BOTH_FIT) activity.setOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Opening one panel closes the other unless the window holds both.
  const togglePanel = (which: 'activity' | 'details') => {
    const [mine, other] = which === 'activity' ? [activity, panel] : [panel, activity];
    if (!mine.open && other.open && window.innerWidth < BOTH_FIT) other.setOpen(false);
    mine.toggle();
  };
  const showPanel = (which: 'activity' | 'details', section: string) => {
    const other = which === 'activity' ? panel : activity;
    if (other.open && window.innerWidth < BOTH_FIT) other.setOpen(false);
    (which === 'activity' ? activity : panel).show(section);
  };
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (isLoading) {
    return (
      <AdminLayout>
        <ReadingColumn width="document" className="space-y-4">
          <Skeleton className="h-10 w-2/3" />
          <Skeleton className="h-64" />
        </ReadingColumn>
      </AdminLayout>
    );
  }

  if (!doc) {
    return (
      <AdminLayout>
        <ReadingColumn width="document" className="py-16 text-center">
          <p className="text-muted-foreground">This document does not exist, or you may not open it.</p>
          <Button variant="outline" className="mt-4" asChild>
            <Link to="/admin/documents">Back to documents</Link>
          </Button>
        </ReadingColumn>
      </AdminLayout>
    );
  }

  const signedAt = (doc as { signed_at?: string | null }).signed_at;
  const version = (doc as { current_version_no?: number | null }).current_version_no ?? 1;
  const downloadable = isDownloadableDocument(doc.file_url);
  const iconBtn = 'h-8 w-8 p-0 text-muted-foreground hover:text-foreground';
  const copy = (text: string, what: string) => {
    navigator.clipboard.writeText(text).then(() => toast.success(`${what} copied`), () => toast.error(`Could not copy the ${what.toLowerCase()}`));
  };

  const activitySections: SidePanelSection[] = [
    { id: 'versions', label: 'Versions', content: <DocumentVersions doc={doc} /> },
    { id: 'signatures', label: 'Signatures', content: <DocumentSignatures doc={doc} /> },
  ];
  const sections: SidePanelSection[] = [
    { id: 'shares', label: 'Share links', content: <DocumentShares doc={doc} /> },
  ];
  const ask = isWriter ? (
    <AskTab
      subject={`the document "${doc.title}" (document id ${doc.id})`}
      intro="Ask FlowPilot about this document. Your question opens in FlowChat, where it reads what the document holds."
      suggestions={[
        'Summarise this document',
        'What dates, amounts and obligations does it state?',
        'Which records in the system does it concern?',
      ]}
    />
  ) : undefined;

  return (
    <AdminLayout>
      {/* The top bar: where you are on the left, what you can do on the right. */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
          <Link to="/admin/documents" className="shrink-0 hover:text-foreground">Documents</Link>
          <span aria-hidden="true">/</span>
          {/* The document's name is its menu (RecordTitleMenu), as a contact's is. */}
          <RecordTitleMenu name={doc.title} label={`${doc.title} — actions`}>
            <DropdownMenuItem onSelect={() => copy(window.location.href, 'Link')}>Copy link</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => showPanel('activity', 'versions')}>Versions · upload a new one</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => showPanel('activity', 'signatures')}>Request a signature</DropdownMenuItem>
            <DropdownMenuSeparator />
            <ReadingTextSize />
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => setConfirmDelete(true)}>
              Delete document
            </DropdownMenuItem>
          </RecordTitleMenu>
        </nav>
        <div className="flex items-center gap-1">
          {downloadable && (
            <Button variant="ghost" size="sm" onClick={() => openDocumentFile(doc.file_url)}>Open file</Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 rounded-full px-3">
                <Share className="mr-1.5 h-3.5 w-3.5" /> Share
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => copy(window.location.href, 'Link')}>Copy link</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => showPanel('details', 'shares')}>Share outside — create a link</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => showPanel('activity', 'signatures')}>Request a signature</DropdownMenuItem>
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
            title="Activity — versions, signatures"
          >
            <Activity className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className={cn(iconBtn, panel.open && 'bg-muted text-foreground')}
            onClick={() => togglePanel('details')}
            aria-label={panel.open ? 'Hide document details' : 'Show document details'}
            aria-pressed={panel.open}
            title="Details — share links, Ask"
          >
            <PanelRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="flex items-start gap-6">
        <main className="min-w-0 flex-1">
          <ReadingColumn width="document" as="article" className="space-y-8 pb-24">
          <header>
            <h1 className="text-3xl font-semibold leading-tight tracking-tight">{doc.title}</h1>
            {/* ONE line: which file, how big, which version, signed or not, when added. */}
            <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
              <span>{doc.file_name}</span>
              <span aria-hidden="true">·</span>
              <span>{fmtBytes(doc.file_size_bytes)}</span>
              <span aria-hidden="true">·</span>
              <button type="button" className="hover:text-foreground" onClick={() => showPanel('activity', 'versions')}>Version {version}</button>
              {signedAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <button type="button" className="hover:text-foreground" onClick={() => showPanel('activity', 'signatures')}>Signed</button>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>Added {formatDateTime(doc.created_at, { year: 'numeric', month: 'short', day: 'numeric', hour: undefined, minute: undefined })}</span>
            </p>
            {doc.description && <p className="mt-4 text-[15px] text-muted-foreground">{doc.description}</p>}
          </header>

          <DocumentContent doc={doc} />
          </ReadingColumn>
        </main>

        <SidePanel
          label="Document activity"
          title="Activity"
          sections={activitySections}
          active={activity.tab}
          onActiveChange={activity.setTab}
          open={activity.open}
          onOpenChange={activity.setOpen}
        />
        <SidePanel
          label="Document details"
          title="Details"
          sections={sections}
          ask={ask}
          active={panel.tab}
          onActiveChange={panel.setTab}
          open={panel.open}
          onOpenChange={panel.setOpen}
        />
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{doc.title}"?</AlertDialogTitle>
            <AlertDialogDescription>
              The document and its file are removed. A document attached to a posted voucher is kept by law and cannot be deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteDoc.mutate(doc.id, { onSuccess: () => navigate('/admin/documents') })}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
