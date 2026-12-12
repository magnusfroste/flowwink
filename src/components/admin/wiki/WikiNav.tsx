import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, Pin, PinOff, Plus, Search } from 'lucide-react';
import type { WikiPageListItem } from '@/hooks/useWiki';
import { useAuth } from '@/hooks/useAuth';
import { useWikiPins } from '@/hooks/useWikiPins';
import { pagesByTitle, recentPages, tagsInUse } from '@/lib/wiki-tags';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

interface PinControls {
  isPinned: (slug: string) => boolean;
  toggle: (slug: string) => void;
  atLimit: boolean;
  maxPins: number;
  enabled: boolean;
}

/**
 * The affordance stays out of the way until wanted: invisible until the row is
 * hovered or focused, and always visible once the page IS pinned — the pin is
 * then state, not an offer, and hiding state behind hover is how people lose
 * track of what they pinned.
 */
function PinButton({ slug, pins }: { slug: string; pins: PinControls }) {
  if (!pins.enabled) return null;
  const pinned = pins.isPinned(slug);
  const blocked = !pinned && pins.atLimit;
  return (
    <button
      type="button"
      onClick={(e) => {
        // The row is a link; pinning must not navigate.
        e.preventDefault();
        e.stopPropagation();
        if (!blocked) pins.toggle(slug);
      }}
      disabled={blocked}
      aria-pressed={pinned}
      aria-label={pinned ? `Unpin ${slug}` : `Pin ${slug}`}
      title={
        blocked
          ? `Pin limit reached (${pins.maxPins}) — unpin something first`
          : pinned ? 'Unpin' : 'Pin to the top'
      }
      className={`mr-1 shrink-0 rounded p-1 text-muted-foreground transition-opacity hover:text-foreground ${
        pinned ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
      } ${blocked ? 'cursor-not-allowed' : ''}`}
    >
      {pinned ? <PinOff className="h-3 w-3" /> : <Pin className="h-3 w-3" />}
    </button>
  );
}

function Row({ page, activeSlug, pins, showPin = true }: {
  page: WikiPageListItem; activeSlug: string; pins: PinControls; showPin?: boolean;
}) {
  const active = page.slug === activeSlug;
  return (
    <li>
      <div className={cn('group flex items-center rounded-md pl-2 hover:bg-muted', active && 'bg-muted')}>
        <Link
          to={`/admin/wiki/${page.slug}`}
          aria-current={active ? 'page' : undefined}
          className={cn(
            'min-w-0 flex-1 truncate py-1.5 pr-2 text-[13px]',
            active ? 'font-medium text-foreground' : 'text-foreground/80',
          )}
        >
          {page.title}
        </Link>
        {showPin && <PinButton slug={page.slug} pins={pins} />}
      </div>
    </li>
  );
}

function SectionLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 px-2 pb-1">
      <h3 className="text-xs font-medium text-muted-foreground">{children}</h3>
      {right}
    </div>
  );
}

/**
 * The left column: search, then three short answers to "where was I" —
 * Pinned (mine), Recent (the team's latest), All pages (each ONCE, by title).
 *
 * The tags are a filter on All pages, not groups. Grouped by tag, a page with
 * three tags stood in the column three times — optic's 90 pages made ~190 rows,
 * and the column read as metadata instead of a list (Magnus 2026-12-12: "mer
 * Apple — mindre visuellt kluttar men fortsatt högeffektiv"). Finding is the
 * search's job, which is why it is the first and heaviest thing here.
 */
export function WikiNav({ pages, activeSlug, onSearch, onNew }: {
  pages: WikiPageListItem[];
  activeSlug: string;
  onSearch: () => void;
  onNew: () => void;
}) {
  const { user } = useAuth();
  const { pins: pinnedSlugs, isPinned, toggle: togglePin, atLimit, maxPins } = useWikiPins(user?.id);
  const pins: PinControls = { isPinned, toggle: togglePin, atLimit, maxPins, enabled: !!user?.id };
  const [only, setOnly] = useState<string | null>(null);

  const pinnedPages = useMemo(() => {
    const bySlug = new Map(pages.map((p) => [p.slug, p]));
    return pinnedSlugs.map((slug) => bySlug.get(slug)).filter((p): p is WikiPageListItem => !!p);
  }, [pinnedSlugs, pages]);
  const recent = useMemo(() => recentPages(pages, 5), [pages]);
  const all = useMemo(() => pagesByTitle(pages, only), [pages, only]);
  const tags = useMemo(() => tagsInUse(pages), [pages]);

  return (
    <nav aria-label="Wiki pages" className="space-y-5">
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onSearch}
          className="flex h-9 flex-1 items-center gap-2 rounded-lg bg-muted px-2.5 text-left text-[13px] text-muted-foreground hover:bg-muted/80"
        >
          <Search className="h-3.5 w-3.5 shrink-0" />
          <span className="flex-1">Search pages & content…</span>
          <kbd className="pointer-events-none rounded border bg-background px-1 text-[10px]">⌘K</kbd>
        </button>
        <button
          type="button"
          onClick={onNew}
          aria-label="New page"
          title="New page"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      {pages.length === 0 && (
        <p className="px-2 text-[13px] text-muted-foreground">No pages yet.</p>
      )}

      {pinnedPages.length > 0 && (
        <div>
          <SectionLabel>Pinned</SectionLabel>
          <ul>{pinnedPages.map((p) => <Row key={`pin-${p.slug}`} page={p} activeSlug={activeSlug} pins={pins} />)}</ul>
        </div>
      )}

      {pages.length > 8 && (
        <div>
          <SectionLabel>Recent</SectionLabel>
          <ul>{recent.map((p) => <Row key={`recent-${p.slug}`} page={p} activeSlug={activeSlug} pins={pins} showPin={false} />)}</ul>
        </div>
      )}

      {pages.length > 0 && (
        <div>
          <SectionLabel
            right={tags.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger
                  className={cn(
                    'flex items-center gap-1 rounded px-1.5 py-0.5 text-xs hover:bg-muted',
                    only ? 'text-foreground' : 'text-muted-foreground',
                  )}
                >
                  {only ?? 'All tags'}
                  <ChevronDown className="h-3 w-3" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="max-h-80 w-52 overflow-y-auto">
                  <DropdownMenuItem onSelect={() => setOnly(null)}>
                    <span className="flex-1">All tags</span>
                    {!only && <Check className="h-3.5 w-3.5" />}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  {tags.map((t) => (
                    <DropdownMenuItem key={t.tag} onSelect={() => setOnly(t.tag)}>
                      <span className="flex-1 truncate">{t.tag}</span>
                      <span className="text-xs text-muted-foreground">{t.count}</span>
                      {only === t.tag && <Check className="ml-1 h-3.5 w-3.5" />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          >
            {only ? `${all.length} of ${pages.length}` : `All pages · ${pages.length}`}
          </SectionLabel>
          <ul>{all.map((p) => <Row key={p.slug} page={p} activeSlug={activeSlug} pins={pins} />)}</ul>
        </div>
      )}
    </nav>
  );
}
