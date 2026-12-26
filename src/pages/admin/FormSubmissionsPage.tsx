import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminPageContainer } from '@/components/admin/AdminPageContainer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { Badge } from '@/components/ui/badge';
import { Loader2, Search, Download, Trash2, Eye, FileText, Check, UserPlus } from 'lucide-react';
import { format } from 'date-fns';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { toast } from 'sonner';
import { filterInbox, isHandled, type HandledFilter } from '@/lib/form-inbox-filter';
import { countOf } from '@/lib/count-words';

interface FormSubmission {
  id: string;
  block_id: string;
  page_id: string | null;
  form_name: string | null;
  data: Record<string, unknown>;
  metadata: Record<string, unknown> | null;
  created_at: string;
  lead_id: string | null;
  handled_at: string | null;
  handled_by: string | null;
  page?: { title: string; slug: string } | null;
}

/** Handled = provenance first (a lead exists), manual "Done" second. */

/** A file-upload field value persisted by FormBlock: { path, name }. */
function isFileValue(v: unknown): v is { path: string; name: string } {
  return (
    !!v && typeof v === 'object' && 'path' in v &&
    typeof (v as { path: unknown }).path === 'string'
  );
}

/** Renders an uploaded file as a download link, generating a short-lived signed URL on click. */
function FileDownloadLink({ file }: { file: { path: string; name: string } }) {
  const [loading, setLoading] = useState(false);
  const open = async () => {
    setLoading(true);
    const { data, error } = await supabase.storage
      .from('form-uploads')
      .createSignedUrl(file.path, 120);
    setLoading(false);
    if (!error && data?.signedUrl) {
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    }
  };
  return (
    <Button variant="link" size="sm" className="h-auto p-0" onClick={open} disabled={loading}>
      {loading ? 'Preparing…' : file.name || 'Download file'}
    </Button>
  );
}

export default function FormSubmissionsPage() {
  const { formatDateTime } = usePlatformFormat();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterFormName, setFilterFormName] = useState<string>('all');
  const [filterHandled, setFilterHandled] = useState<HandledFilter>('unhandled');
  const [selectedSubmission, setSelectedSubmission] = useState<FormSubmission | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  // Fetch submissions with page info
  const { data: submissions = [], isLoading } = useQuery({
    queryKey: ['form-submissions'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('form_submissions')
        .select(`
          *,
          page:pages(title, slug)
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data as FormSubmission[];
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('form_submissions')
        .delete()
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['form-submissions'] });
      toast.success('Submission deleted');
      setDeleteId(null);
    },
    onError: () => {
      toast.error('Failed to delete submission');
    },
  });

  // Toggle handled. lead_id is never touched here — provenance is stamped by
  // the ingest rail, the button only covers submissions that made no artifact.
  const toggleHandled = useMutation({
    mutationFn: async (submission: FormSubmission) => {
      const { data: auth } = await supabase.auth.getUser();
      const patch = submission.handled_at
        ? { handled_at: null, handled_by: null }
        : { handled_at: new Date().toISOString(), handled_by: auth?.user?.id ?? null };
      // Cast: the generated types predate the handled columns (migration
      // 20260817238000); the DB and RLS are the source of truth here.
      const { error, data } = await (supabase.from('form_submissions') as never as {
        update: (p: object) => { eq: (c: string, v: string) => { select: (c: string) => { single: () => Promise<{ error: { message: string } | null; data: unknown }> } } };
      }).update(patch).eq('id', submission.id).select('id').single();
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: (_data, submission) => {
      queryClient.invalidateQueries({ queryKey: ['form-submissions'] });
      // The default view is the inbox (unhandled), so the row leaves the list
      // on Done — say where it went and offer the way back, or the disappear
      // reads as data loss (Magnus, 2026-08-17).
      if (!submission.handled_at) {
        toast.success('Marked as done — find it under the Handled filter', {
          action: {
            label: 'Undo',
            onClick: () =>
              toggleHandled.mutate({ ...submission, handled_at: new Date().toISOString() }),
          },
        });
      } else {
        toast.success('Moved back to inbox');
      }
    },
    onError: (e: Error) => {
      toast.error(`Could not update: ${e.message}`);
    },
  });

  // Get unique form names for filter
  const formNames = useMemo(() => {
    const names = new Set<string>();
    submissions.forEach((s) => {
      if (s.form_name) names.add(s.form_name);
    });
    return Array.from(names);
  }, [submissions]);

  // Filter submissions — every filter is a dependency (filterInbox, one rule).
  const filteredSubmissions = useMemo(
    () => filterInbox(submissions, { formName: filterFormName, handled: filterHandled, search: searchQuery }),
    [submissions, filterFormName, filterHandled, searchQuery],
  );

  // Format a value for display (handles objects, arrays, booleans)
  const formatDisplayValue = (value: unknown): string => {
    if (value === null || value === undefined) return '-';
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    if (Array.isArray(value)) {
      return value.map(v => formatDisplayValue(v)).join(', ');
    }
    if (typeof value === 'object') {
      // Handle select options like {label: "...", value: "..."}
      const obj = value as Record<string, unknown>;
      if ('label' in obj) return String(obj.label);
      if ('value' in obj) return String(obj.value);
      if ('name' in obj) return String(obj.name);
      // Fallback to JSON for other objects
      return JSON.stringify(value);
    }
    return String(value);
  };

  // Export to CSV
  const exportToCSV = () => {
    if (filteredSubmissions.length === 0) {
      toast.error('No submissions to export');
      return;
    }

    // Collect all unique field keys
    const allKeys = new Set<string>();
    filteredSubmissions.forEach((s) => {
      Object.keys(s.data).forEach((key) => allKeys.add(key));
    });
    const fieldKeys = Array.from(allKeys);

    // Build CSV
    const headers = ['Date', 'Form Name', 'Page', ...fieldKeys];
    const rows = filteredSubmissions.map((s) => {
      const row = [
        format(new Date(s.created_at), 'yyyy-MM-dd HH:mm'),
        s.form_name || '-',
        s.page?.title || '-',
        ...fieldKeys.map((key) => {
          const value = s.data[key];
          return formatDisplayValue(value);
        }),
      ];
      return row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',');
    });

    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `form-submissions-${format(new Date(), 'yyyy-MM-dd')}.csv`;
    link.click();
    URL.revokeObjectURL(url);

    toast.success(`Exported ${countOf(filteredSubmissions.length, 'submission')}`);
  };

  // Render data preview
  const renderDataPreview = (data: Record<string, unknown>) => {
    const entries = Object.entries(data).slice(0, 2);
    return entries
      .map(([key, value]) => {
        const displayValue = formatDisplayValue(value);
        return `${key}: ${displayValue.substring(0, 30)}${displayValue.length > 30 ? '...' : ''}`;
      })
      .join(', ');
  };

  return (
    <AdminLayout>
      <AdminPageContainer>
        <AdminPageHeader
          title="Form Submissions"
          description="View and manage form submissions from your website"
        />

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search submissions..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
          <Select value={filterFormName} onValueChange={setFilterFormName}>
            <SelectTrigger className="w-full sm:w-[200px]">
              <SelectValue placeholder="All forms" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All forms</SelectItem>
              {formNames.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={filterHandled} onValueChange={(v) => setFilterHandled(v as 'unhandled' | 'all' | 'handled')}>
            <SelectTrigger className="w-full sm:w-[160px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="unhandled">Inbox</SelectItem>
              <SelectItem value="handled">Handled</SelectItem>
              <SelectItem value="all">All</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={exportToCSV} variant="outline">
            <Download className="h-4 w-4 mr-2" />
            Export CSV
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-card border rounded-lg p-4">
            <div className="text-2xl font-bold">{submissions.length}</div>
            <div className="text-sm text-muted-foreground">Total Submissions</div>
          </div>
          <div className="bg-card border rounded-lg p-4">
            <div className="text-2xl font-bold">{formNames.length}</div>
            <div className="text-sm text-muted-foreground">Unique Forms</div>
          </div>
          <div className="bg-card border rounded-lg p-4">
            <div className="text-2xl font-bold">{filteredSubmissions.length}</div>
            <div className="text-sm text-muted-foreground">Filtered Results</div>
          </div>
        </div>

        {/* Table */}
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : filteredSubmissions.length === 0 ? (
          <div className="text-center py-12">
            <FileText className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
            <h3 className="text-lg font-medium mb-2">
              {filterHandled === 'unhandled' && submissions.some(isHandled)
                ? 'Inbox zero'
                : 'No submissions found'}
            </h3>
            <p className="text-sm text-muted-foreground">
              {filterHandled === 'unhandled' && submissions.some(isHandled)
                ? `Everything is taken care of — ${submissions.filter(isHandled).length} handled submission${submissions.filter(isHandled).length === 1 ? '' : 's'} under the Handled filter`
                : searchQuery || filterFormName !== 'all'
                  ? 'Try adjusting your filters'
                  : 'Form submissions will appear here'}
            </p>
          </div>
        ) : (
          <div className="border rounded-lg overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Form</TableHead>
                  <TableHead>Page</TableHead>
                  <TableHead className="hidden md:table-cell">Data Preview</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSubmissions.map((submission) => (
                  <TableRow key={submission.id}>
                    <TableCell className="whitespace-nowrap">
                      {formatDateTime(submission.created_at)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{submission.form_name || 'Unnamed'}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {submission.page?.title || '-'}
                    </TableCell>
                    <TableCell className="hidden md:table-cell text-sm text-muted-foreground max-w-xs truncate">
                      {renderDataPreview(submission.data)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {submission.lead_id ? (
                        // Provenance beats a flag: the lead IS the proof it was
                        // taken care of, and the chip says WHAT happened.
                        <Link to={`/admin/leads?id=${submission.lead_id}`} className="inline-flex">
                          <Badge variant="outline" className="gap-1 border-success/40 text-success hover:bg-success/10">
                            <UserPlus className="h-3 w-3" />
                            Lead created
                          </Badge>
                        </Link>
                      ) : submission.handled_at ? (
                        <button
                          type="button"
                          className="inline-flex"
                          title={`Handled ${formatDateTime(submission.handled_at)} — click to undo`}
                          onClick={() => toggleHandled.mutate(submission)}
                        >
                          <Badge variant="outline" className="gap-1 text-muted-foreground">
                            <Check className="h-3 w-3" />
                            Done
                          </Badge>
                        </button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7"
                          disabled={toggleHandled.isPending}
                          onClick={() => toggleHandled.mutate(submission)}
                        >
                          <Check className="h-3.5 w-3.5 mr-1" />
                          Done
                        </Button>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setSelectedSubmission(submission)}
                         aria-label="View" title="View">
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeleteId(submission.id)}
                         aria-label="Delete" title="Delete">
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </AdminPageContainer>

      {/* View Dialog */}
      <Dialog open={!!selectedSubmission} onOpenChange={() => setSelectedSubmission(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Submission Details</DialogTitle>
          </DialogHeader>
          {selectedSubmission && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <div className="text-muted-foreground">Date</div>
                  <div className="font-medium">
                    {formatDateTime(selectedSubmission.created_at, { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">Form</div>
                  <div className="font-medium">{selectedSubmission.form_name || 'Unnamed'}</div>
                </div>
                <div className="col-span-2">
                  <div className="text-muted-foreground">Page</div>
                  <div className="font-medium">{selectedSubmission.page?.title || '-'}</div>
                </div>
              </div>
              <div className="border-t pt-4">
                <div className="text-sm text-muted-foreground mb-2">Submitted Data</div>
                <div className="space-y-2">
                  {Object.entries(selectedSubmission.data).map(([key, value]) => (
                    <div key={key} className="flex justify-between py-2 border-b last:border-0">
                      <span className="text-muted-foreground capitalize">
                        {key.replace(/_/g, ' ')}
                      </span>
                      <span className="font-medium text-right max-w-[60%] break-words">
                        {isFileValue(value) ? <FileDownloadLink file={value} /> : formatDisplayValue(value)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Submission?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. The submission data will be permanently deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteId && deleteMutation.mutate(deleteId)}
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
