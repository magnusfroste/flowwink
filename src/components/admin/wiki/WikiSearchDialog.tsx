import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { Command, CommandEmpty, CommandGroup, CommandItem, CommandList } from '@/components/ui/command';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useWikiSearch, type WikiPageListItem } from '@/hooks/useWiki';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { parseWikiQuery, recentPages, tagsInUse } from '@/lib/wiki-tags';
import { countOf } from '@/lib/count-words';

function snippetAround(text: string, needle: string): string {
  if (!text || !needle) return '';
  const i = text.toLowerCase().indexOf(needle.toLowerCase());
  if (i < 0) return '';
  const start = Math.max(0, i - 50);
  return `${start > 0 ? '…' : ''}${text.slice(start, i + 90).replace(/\s+/g, ' ').trim()}…`;
}

/**
 * Search is how a wiki is found — the list on the left is for coming back.
 * One field: words search titles and text; `tag:<name>` narrows to a label
 * (several narrow further). With no words it lists the newest pages carrying
 * the tags, so `tag:möte` alone is "the latest meeting notes".
 */
export function WikiSearchDialog({ open, onOpenChange, pages }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pages: WikiPageListItem[];
}) {
  const navigate = useNavigate();
  const { formatDateTime } = usePlatformFormat();
  // A timestamp as a bare, short day ("8 dec") — formatDate would take the UTC date.
  const day = (ts: string) => formatDateTime(ts, { year: undefined, month: 'short', day: 'numeric', hour: undefined, minute: undefined });
  const [query, setQuery] = useState('');
  const { text, tags } = useMemo(() => parseWikiQuery(query), [query]);
  const { data: hits = [], isFetching } = useWikiSearch(text);
  const bySlug = useMemo(() => new Map(pages.map((p) => [p.slug, p])), [pages]);
  const carries = (slug: string) => tags.every((t) => bySlug.get(slug)?.all_tags?.includes(t));

  const results = useMemo(() => {
    if (text.length >= 2) {
      return hits.filter((h) => carries(h.slug)).map((h) => ({
        slug: h.slug, title: h.title, updated_at: h.updated_at,
        tags: bySlug.get(h.slug)?.all_tags ?? [],
        snippet: snippetAround(h.content_md, text),
      }));
    }
    return recentPages(pages.filter((p) => carries(p.slug)), 12).map((p) => ({
      slug: p.slug, title: p.title, updated_at: p.updated_at, tags: p.all_tags ?? [], snippet: '',
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, hits, tags.join(' '), pages]);

  const offer = useMemo(
    () => tagsInUse(pages).filter((t) => !tags.includes(t.tag)).slice(0, 6),
    [pages, tags],
  );

  const go = (slug: string) => {
    onOpenChange(false);
    setQuery('');
    navigate(`/admin/wiki/${slug}`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-[12%] max-w-xl translate-y-0 gap-0 overflow-hidden p-0">
        <DialogTitle className="sr-only">Search the wiki</DialogTitle>
        <DialogDescription className="sr-only">Search titles and text. Type tag: and a name to narrow to a label.</DialogDescription>
        <Command shouldFilter={false} className="rounded-none">
          <div className="flex items-center gap-2 border-b px-4">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search pages & content…"
              aria-label="Search the wiki"
              className="h-12 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground"
            />
          </div>
          {offer.length > 0 && (
            <div className="flex flex-wrap gap-1.5 border-b px-4 py-2">
              {offer.map((t) => (
                <button
                  key={t.tag}
                  type="button"
                  onClick={() => setQuery((q) => `${q.trim() ? `${q.trim()} ` : ''}tag:${t.tag} `)}
                  className="rounded-full border px-2.5 py-0.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  tag:{t.tag}
                </button>
              ))}
            </div>
          )}
          <CommandList className="max-h-[420px]">
            <CommandEmpty>{isFetching ? 'Searching…' : 'No pages match.'}</CommandEmpty>
            <CommandGroup heading={text.length >= 2 ? `${countOf(results.length, 'result')}` : tags.length ? 'Newest with these tags' : 'Recent'}>
              {results.map((r) => (
                <CommandItem key={r.slug} value={r.slug} onSelect={() => go(r.slug)} className="block py-2.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-sm font-medium">{r.title}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {[...r.tags.slice(0, 2), day(r.updated_at)].join(' · ')}
                    </span>
                  </div>
                  {r.snippet && (
                    <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{r.snippet}</p>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
          <div className="flex justify-between gap-3 border-t px-4 py-2 text-[11px] text-muted-foreground">
            <span>↑↓ move · ↵ open · esc close</span>
            <span>tag:name narrows</span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
