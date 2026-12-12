import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { RotateCcw, Loader2, Eye } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { WikiMarkdown } from '@/components/admin/wiki/WikiMarkdown';
import { provenanceLabel } from '@/lib/agent-provenance';

interface WikiRevision {
  id: string;
  slug: string;
  title: string;
  revision_no: number;
  action: string;
  revised_at: string;
  content_length: number;
  /** Who made the change that superseded this version — person and/or agent (wiki_page_history since 2026-10-08). */
  edited_by_name?: string | null;
  edited_by_agent?: string | null;
}

/**
 * Version history for a wiki page — the History tab of the page's side panel
 * (a sheet of its own until 2026-12-12). Read-only list + preview; restore is
 * one click (admins only, enforced in the RPC).
 */
export function WikiHistoryList({ slug, currentTitle }: { slug: string; currentTitle?: string }) {
  const [previewId, setPreviewId] = useState<string | null>(null);
  const { formatDateTime } = usePlatformFormat();
  const qc = useQueryClient();

  const { data: revisions, isLoading } = useQuery({
    queryKey: ['wiki-history', slug],
    queryFn: async (): Promise<WikiRevision[]> => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await supabase.rpc('wiki_page_history' as any, {
        p_action: 'list',
        p_slug: slug,
      });
      if (error) throw error;
      return ((data as { revisions?: WikiRevision[] })?.revisions) ?? [];
    },
  });

  const { data: preview, isFetching: previewLoading } = useQuery({
    queryKey: ['wiki-revision', previewId],
    queryFn: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await supabase.rpc('wiki_page_history' as any, {
        p_action: 'get',
        p_revision_id: previewId,
      });
      if (error) throw error;
      return (data as { revision?: { title: string; content_md: string } })?.revision ?? null;
    },
    enabled: !!previewId,
  });

  const restore = useMutation({
    mutationFn: async (revisionId: string) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await supabase.rpc('wiki_page_history' as any, {
        p_action: 'restore',
        p_revision_id: revisionId,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['wiki-page', slug] });
      qc.invalidateQueries({ queryKey: ['wiki-pages'] });
      qc.invalidateQueries({ queryKey: ['wiki-history', slug] });
      setPreviewId(null);
      toast.success('Version restored');
    },
    onError: (e: Error) => toast.error(`Restore failed: ${e.message}`),
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!revisions?.length) {
    return <p className="py-10 text-center text-[13px] text-muted-foreground">No previous versions yet.</p>;
  }

  return (
    <ul className="space-y-0.5">
      {revisions.map((rev) => {
        const by = provenanceLabel(rev.edited_by_name, rev.edited_by_agent);
        return (
          <li key={rev.id} className="rounded-md px-2 py-2 hover:bg-muted/60">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 text-[13px]">
                <p className="truncate text-foreground">{formatDateTime(rev.revised_at)}</p>
                <p className="truncate text-xs text-muted-foreground">
                  v{rev.revision_no}{by ? ` · by ${by}` : ''}{rev.action !== 'update' ? ` · ${rev.action}` : ''}
                  {rev.title !== currentTitle ? ` · “${rev.title}”` : ''}
                </p>
              </div>
              <div className="flex shrink-0 items-center">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0 text-muted-foreground"
                  aria-label={`Preview version ${rev.revision_no}`}
                  aria-pressed={previewId === rev.id}
                  onClick={() => setPreviewId(previewId === rev.id ? null : rev.id)}
                >
                  <Eye className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0 text-muted-foreground"
                  disabled={restore.isPending}
                  onClick={() => restore.mutate(rev.id)}
                  aria-label={`Restore version ${rev.revision_no}`}
                  title="Restore this version"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
            {previewId === rev.id && (
              <div className="mt-2 max-h-80 overflow-y-auto rounded-md border bg-background p-3 text-sm">
                {previewLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                ) : (
                  <WikiMarkdown content={preview?.content_md ?? ''} knownSlugs={new Set()} />
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
