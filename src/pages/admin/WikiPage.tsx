import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { AdminPageContainer } from '@/components/admin/AdminPageContainer';
import { Card, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Toggle } from '@/components/ui/toggle';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useIsModuleEnabled } from '@/hooks/useModules';
import { useIsMobile } from '@/hooks/use-mobile';
import {
  HOME_SLUG,
  toWikiSlug,
  useDeleteWikiPage,
  useUpsertWikiPage,
  useSetWikiTags,
  useWikiBacklinks,
  useWikiPage,
  useWikiPages,
} from '@/hooks/useWiki';
import { WikiMarkdown } from '@/components/admin/wiki/WikiMarkdown';
import { WikiSourceEditor } from '@/components/admin/wiki/WikiSourceEditor';
import { caretTop, lineAt, lineStartOffset, scrollParent } from '@/lib/source-lines';
import { useUnsavedChanges, UnsavedChangesDialog } from '@/hooks/useUnsavedChanges';
import { outgoingWikiLinks } from '@/lib/wiki-links';
import { AIMarkdownToolbar } from '@/components/admin/AIMarkdownToolbar';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { WikiNav } from '@/components/admin/wiki/WikiNav';
import { WikiSearchDialog } from '@/components/admin/wiki/WikiSearchDialog';
import { WikiTagEditor } from '@/components/admin/wiki/WikiTagEditor';
import { WikiTOC } from '@/components/admin/wiki/WikiTOC';
import { WikiHistoryList } from '@/components/admin/wiki/WikiHistoryList';
import { WikiAsk } from '@/components/admin/wiki/WikiAsk';
import { SidePanel, type SidePanelSection } from '@/components/admin/side-panel/SidePanel';
import { ReadingColumn } from '@/components/admin/side-panel/ReadingColumn';
import { ReadingTextSize } from '@/components/admin/side-panel/ReadingTextSize';
import { RecordTitleMenu } from '@/components/admin/side-panel/RecordTitleMenu';
import { READING_TEXT } from '@/hooks/useReadingTextSize';
import { useSidePanelState } from '@/hooks/useSidePanelState';
import { tagsInUse } from '@/lib/wiki-tags';

import {
  Activity,
  BookOpen,
  Columns2,
  Link2,
  PanelLeft,
  PanelRight,
  Save,
  Share,
  X,
} from 'lucide-react';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { provenanceLabel } from '@/lib/agent-provenance';
import { cn } from '@/lib/utils';
import { confirmAction } from "@/lib/confirm-action";


/**
 * The tree's width, dragged by the reader.
 *
 * Wikin är på väg att bli navet — ett Enterprise Context System — och på en
 * mindre desktop äter en fast tredjedel av läsytan (Magnus 2026-08-29).
 *
 * Varför inte ResizablePanelGroup, som redan finns i projektet: den kräver båda
 * panelerna som direkta barn och delar alltid horisontellt. Den här sidan
 * STAPLAR på mobil och DÖLJER trädet helt i redigeringsläge, så biblioteket
 * hade tvingat fram två parallella JSX-träd med samma barn. En dragbar kant på
 * en flexrad behåller ett träd.
 *
 * Bredden sparas i localStorage och INTE i profiles.preferences, till skillnad
 * från ägarlinsen. Skillnaden är avsiktlig: linsen är ett sätt att arbeta och
 * följer människan mellan enheter, medan en kolumnbredd hör till skärmen man
 * sitter vid. En bredd som följde med från 34 tum till en laptop vore fel.
 */
const SIDEBAR_KEY = 'wiki-sidebar-width';
const SIDEBAR_DEFAULT = 264;
const SIDEBAR_MIN = 180;
const SIDEBAR_MAX = 560;

function readStoredWidth(): number {
  try {
    const raw = Number(localStorage.getItem(SIDEBAR_KEY));
    if (Number.isFinite(raw) && raw >= SIDEBAR_MIN && raw <= SIDEBAR_MAX) return raw;
  } catch {
    // Private mode / blocked storage: the default is a perfectly good answer.
  }
  return SIDEBAR_DEFAULT;
}

/**
 * Whether the page list is shown — the reader can put it away and read with
 * nothing beside the text. Per device, like the width.
 */
const NAV_KEY = 'wiki-nav-open';

/**
 * Below this window width one panel is open at a time. Wider than a record's
 * (1600): the wiki has its page list on the left as well.
 */
const BOTH_FIT = 1800;
function readNavOpen(): boolean {
  try {
    return localStorage.getItem(NAV_KEY) !== '0';
  } catch {
    return true;
  }
}

export default function WikiPage() {
  const enabled = useIsModuleEnabled('wiki');
  if (!enabled) {
    return (
      <AdminLayout>
        <AdminPageContainer>
          <Card>
            <CardContent className="py-12 text-center space-y-4">
              <BookOpen className="h-10 w-10 mx-auto text-muted-foreground" />
              <h2 className="text-xl font-semibold">Wiki is disabled</h2>
              <CardDescription className="max-w-md mx-auto">
                Enable the Wiki module to use the internal TEdit-style intranet.
                CamelCase or [[WikiWord]] links auto-create pages on click.
              </CardDescription>
              <Button asChild>
                <Link to="/admin/modules">Manage modules</Link>
              </Button>
            </CardContent>
          </Card>
        </AdminPageContainer>
      </AdminLayout>
    );
  }
  return <WikiPageInner />;
}


/**
 * The wiki as a reading surface (Magnus 2026-12-12: "wikins fokus skall ligga på
 * själva innehållet … mer Apple — mindre visuellt kluttar men fortsatt
 * högeffektiv").
 *
 * Three places, each with one job:
 * - LEFT, the page list (WikiNav): search first, then Pinned, Recent and every
 *   page once. It can be put away.
 * - MIDDLE, the page: a column of reading width, its title, ONE line of who and
 *   when, and the text. Nothing else stands between the title and the first word.
 * - RIGHT, the side panel (SidePanel), closed until asked for: Outline, Info
 *   (tags, authors, address), History, Links, Ask. The same panel other surfaces
 *   will adopt — the drawer Claude's app has for files, terminal and changes.
 *
 * The top bar carries the four actions that stay in one place: Edit, Share, the
 * panel, and a menu for the rare ones (new page, delete).
 */
function WikiPageInner() {
  const { formatDateTime } = usePlatformFormat();
  const params = useParams<{ slug?: string }>();
  const navigate = useNavigate();
  const slug = params.slug || HOME_SLUG;
  const isMobile = useIsMobile();

  const { user, isWriter } = useAuth();
  const { data: page, isLoading } = useWikiPage(slug);
  const { data: pages = [] } = useWikiPages();
  const { data: backlinks = [] } = useWikiBacklinks(slug);
  const upsert = useUpsertWikiPage();
  const setTags = useSetWikiTags();
  const del = useDeleteWikiPage();
  const tagsUsed = useMemo(() => tagsInUse(pages), [pages]);

  const knownSlugs = useMemo(() => new Set(pages.map((p) => p.slug)), [pages]);
  const titleMap = useMemo(() => new Map(pages.map((p) => [p.slug, p.title])), [pages]);

  // Provenance: who wrote/last edited this page — human name (profiles) and/or
  // agent surface (created_by_agent). Same design language as the context
  // provenance lines: the answer to "var kommer detta ifrån" is always visible.
  const { data: authorNames } = useQuery({
    queryKey: ['wiki-authors', page?.created_by, page?.updated_by],
    enabled: !!page && (!!page.created_by || !!page.updated_by),
    queryFn: async () => {
      const ids = [...new Set([page?.created_by, page?.updated_by].filter(Boolean))] as string[];
      const { data } = await supabase.from('profiles').select('id, full_name, email').in('id', ids);
      return new Map((data ?? []).map((r) => [r.id, r.full_name || r.email || 'A former user']));
    },
  });
  // The agent half is the surface ('flowpilot') or, for a connected agent, its
  // own name ('Hermes_peter') — the gateway passes it since 2026-10-08.
  const provenanceOf = (userId?: string | null, agent?: string | null): string | null =>
    provenanceLabel(userId ? authorNames?.get(userId) : null, agent);

  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [splitPreview, setSplitPreview] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [navOpen, setNavOpen] = useState<boolean>(readNavOpen);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  // Two panels, as a contact: Activity (what happened to the page — its
  // versions) and the details (what we know about it — outline, tags,
  // links, Ask). Both closed on a reading page until asked for; the details
  // keep the old 'wiki' key, so a reader's choice holds.
  const panel = useSidePanelState('wiki', 'outline');
  const activity = useSidePanelState('wiki-activity', 'history');
  // Both remembered open, then the window shrank: keep the details.
  useEffect(() => {
    if (panel.open && activity.open && window.innerWidth < BOTH_FIT) activity.setOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Opening one panel closes the other unless the window holds both beside
  // the page list and the text (BOTH_FIT).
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

  /*
   * One page in both modes. Switching between the text and its source keeps
   * the paragraph you were at where it was on the screen: the rendered blocks
   * carry the markdown line they came from (data-source-line), the editor
   * finds that line's offset, and the scroll is corrected by the difference.
   */
  const readRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const anchorRef = useRef<{ line: number; top: number } | null>(null);

  const startEditing = (from?: HTMLElement | null) => {
    const root = readRef.current;
    let block = from?.closest<HTMLElement>('[data-source-line]') ?? null;
    if (!block && root) {
      // No paragraph named: the first one at the top of the screen.
      const scroller = scrollParent(root);
      const viewTop = scroller === document.scrollingElement ? 0 : scroller.getBoundingClientRect().top;
      block = [...root.querySelectorAll<HTMLElement>('[data-source-line]')]
        .find((el) => el.getBoundingClientRect().bottom > viewTop + 8) ?? null;
    }
    anchorRef.current = block
      ? { line: Number(block.dataset.sourceLine), top: block.getBoundingClientRect().top }
      : null;
    setEditing(true);
  };

  const rememberSourcePosition = () => {
    const ta = editorRef.current;
    if (!ta) { anchorRef.current = null; return; }
    const scroller = scrollParent(ta);
    const viewTop = scroller === document.scrollingElement ? 0 : scroller.getBoundingClientRect().top;
    const viewBottom = viewTop + scroller.clientHeight;
    const taTop = ta.getBoundingClientRect().top;
    const caretY = taTop + caretTop(ta, ta.selectionStart);
    if (document.activeElement === ta && caretY >= viewTop && caretY <= viewBottom) {
      anchorRef.current = { line: lineAt(ta.value, ta.selectionStart), top: caretY };
    } else {
      // The caret is off screen: keep the line at the top of the view instead.
      const lines = ta.value.split('\n').length;
      const fraction = Math.min(1, Math.max(0, (viewTop - taTop) / Math.max(1, ta.offsetHeight)));
      const line = Math.max(1, Math.round(fraction * lines) + 1);
      anchorRef.current = { line, top: taTop + caretTop(ta, lineStartOffset(ta.value, line)) };
    }
  };

  // Runs after the switch has been drawn (the editor has already fitted its
  // height — a child's layout effect runs first), before the browser paints.
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    anchorRef.current = null;
    if (!anchor) return;
    if (editing) {
      const ta = editorRef.current;
      if (!ta) return;
      const offset = lineStartOffset(ta.value, anchor.line);
      ta.focus({ preventScroll: true });
      ta.setSelectionRange(offset, offset);
      const y = ta.getBoundingClientRect().top + caretTop(ta, offset);
      scrollParent(ta).scrollTop += y - anchor.top;
    } else {
      const root = readRef.current;
      if (!root) return;
      const blocks = [...root.querySelectorAll<HTMLElement>('[data-source-line]')];
      const block = blocks.filter((el) => Number(el.dataset.sourceLine) <= anchor.line).pop() ?? blocks[0];
      if (block) scrollParent(root).scrollTop += block.getBoundingClientRect().top - anchor.top;
    }
  }, [editing]);

  const toggleNav = () => {
    if (isMobile) { setMobileNavOpen((v) => !v); return; }
    setNavOpen((v) => {
      try { localStorage.setItem(NAV_KEY, v ? '0' : '1'); } catch { /* ignore */ }
      return !v;
    });
  };

  // Hydrate form when page loads / changes. Not while you are writing this
  // same page: a refetch (window focus, an agent's save) hands a new object
  // for the slug, and re-hydrating threw the writer out with the text lost —
  // the longer edits a whole-page editor invites made that likelier.
  const editingRef = useRef(editing);
  editingRef.current = editing;
  const hydratedSlug = useRef<string | null>(null);
  useEffect(() => {
    if (page) {
      if (editingRef.current && hydratedSlug.current === slug) return;
      hydratedSlug.current = slug;
      setTitle(page.title);
      setBody(page.content_md);
      setEditing(false);
    } else if (!isLoading) {
      // Missing page — open in edit mode with empty body.
      setTitle(slug);
      setBody('');
      setEditing(true);
    }
  }, [page, isLoading, slug]);

  // Opening a page from the list on a phone puts the list away.
  useEffect(() => { setMobileNavOpen(false); }, [slug]);

  const dirty = editing && (title !== (page?.title ?? slug) || body !== (page?.content_md ?? ''));

  const handleSave = async () => {
    if (!title.trim()) return;
    await upsert.mutateAsync({ slug, title: title.trim(), content_md: body });
    rememberSourcePosition();
    setEditing(false);
    toast.success('Page saved');
  };

  const handleCancel = async () => {
    if (dirty && !(await confirmAction('Discard unsaved changes?'))) return;
    if (page) {
      rememberSourcePosition();
      setTitle(page.title);
      setBody(page.content_md);
      setEditing(false);
    } else {
      navigate(`/admin/wiki/${HOME_SLUG}`);
    }
  };

  // Keyboard: ⌘/Ctrl+S saves, Esc cancels, ⌘/Ctrl+K searches, "e" edits.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 's' && editing) {
        e.preventDefault();
        void handleSave();
      } else if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === 'Escape' && editing) {
        handleCancel();
      } else if (
        e.key === 'e' &&
        !editing &&
        !mod &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement) &&
        !(e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        startEditing();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Unsaved edits survive a closed tab AND a click in the list, which stays
  // beside the text while you write: both ask before leaving.
  const { blocker } = useUnsavedChanges({ hasChanges: dirty });

  const handleDelete = async () => {
    if (!page) return;
    if (!(await confirmAction(`Delete "${page.title}"? This cannot be undone.`))) return;
    await del.mutateAsync(slug);
    navigate(`/admin/wiki/${HOME_SLUG}`);
  };

  const handleNew = () => {
    const t = window.prompt('New page title (e.g. "Onboarding Checklist"):');
    if (!t?.trim()) return;
    const newSlug = toWikiSlug(t);
    if (!newSlug) return;
    navigate(`/admin/wiki/${newSlug}`);
  };

  /** Breadcrumb trail via parent_slug. */
  const trail = useMemo(() => {
    const map = new Map(pages.map((p) => [p.slug, p]));
    const out: { slug: string; title: string }[] = [];
    let cur = map.get(slug)?.parent_slug ?? null;
    let guard = 0;
    while (cur && guard++ < 20) {
      const p = map.get(cur);
      if (!p) break;
      out.unshift({ slug: p.slug, title: p.title });
      cur = p.parent_slug ?? null;
    }
    return out;
  }, [pages, slug]);

  const words = useMemo(
    () => (page?.content_md || '').trim().split(/\s+/).filter(Boolean).length,
    [page?.content_md],
  );
  const minutes = Math.max(1, Math.round(words / 200));
  const outgoing = useMemo(() => outgoingWikiLinks(page?.content_md || ''), [page?.content_md]);

  const copyMarkdown = async () => {
    await navigator.clipboard.writeText(page?.content_md || body || '');
    toast.success('Markdown copied — paste it into any LLM or chat');
  };
  const copyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    toast.success('Link copied — colleagues with access open this page');
  };

  // A timestamp as a short day ("3 dec") — the line under the title is a glance.
  const day = (ts: string) => formatDateTime(ts, { year: undefined, month: 'short', day: 'numeric', hour: undefined, minute: undefined });
  const createdBy = page ? provenanceOf(page.created_by, page.created_by_agent) : null;
  const updatedBy = page ? provenanceOf(page.updated_by, page.updated_by_agent) : null;

  // Sidebar width: dragged, clamped, remembered per device.
  const [sidebarWidth, setSidebarWidth] = useState<number>(readStoredWidth);
  const widthRef = useRef(sidebarWidth);
  widthRef.current = sidebarWidth;

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = widthRef.current;
    const onMove = (ev: PointerEvent) => {
      const next = Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, startW + ev.clientX - startX));
      setSidebarWidth(next);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      try { localStorage.setItem(SIDEBAR_KEY, String(widthRef.current)); } catch { /* ignore */ }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Keyboard: a drag handle nobody can reach without a mouse is half a feature.
  const nudge = (delta: number) => {
    const next = Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, widthRef.current + delta));
    setSidebarWidth(next);
    try { localStorage.setItem(SIDEBAR_KEY, String(next)); } catch { /* ignore */ }
  };

  // Writing is the same page as reading: the list stays where it is (moving it
  // shifted the whole column sideways — Magnus 2026-12-13), and leaving with
  // unsaved text asks first. The panel steps aside: what it shows is about the
  // saved page. A NEW page opens in edit mode and keeps the list too — hiding
  // it there made the whole wiki look empty (live 2026-08-20).
  const writing = editing && !!page;
  const showNav = !isMobile && navOpen;

  const nav = (
    <WikiNav pages={pages} activeSlug={slug} onSearch={() => setSearchOpen(true)} onNew={handleNew} />
  );

  const activitySections: SidePanelSection[] = [
    { id: 'history', label: 'Versions', hidden: !page, content: <WikiHistoryList slug={slug} currentTitle={page?.title} /> },
  ];

  const sections: SidePanelSection[] = [
    { id: 'outline', label: 'Outline', content: <WikiTOC content={page?.content_md || ''} /> },
    {
      id: 'info',
      label: 'Info',
      hidden: !page,
      content: page && (
        <div className="space-y-6 text-[13px]">
          <section>
            <h4 className="mb-2 text-xs font-medium text-muted-foreground">Tags</h4>
            <WikiTagEditor
              tags={page.tags ?? []}
              allTags={page.all_tags ?? []}
              inUse={tagsUsed}
              disabled={!user || setTags.isPending}
              onChange={(tags) => setTags.mutate({ slug, tags })}
            />
          </section>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2.5">
            <dt className="text-muted-foreground">Created</dt>
            <dd>{formatDateTime(page.created_at)}{createdBy ? ` · ${createdBy}` : ''}</dd>
            <dt className="text-muted-foreground">Updated</dt>
            <dd>{formatDateTime(page.updated_at)}{updatedBy ? ` · ${updatedBy}` : ''}</dd>
            {page.parent_slug && (
              <>
                <dt className="text-muted-foreground">Parent</dt>
                <dd><Link to={`/admin/wiki/${page.parent_slug}`} className="text-primary hover:underline">{titleMap.get(page.parent_slug) ?? page.parent_slug}</Link></dd>
              </>
            )}
            <dt className="text-muted-foreground">Length</dt>
            <dd>{words} words · {minutes} min read</dd>
            <dt className="text-muted-foreground">Address</dt>
            <dd className="truncate font-mono text-xs" title={slug}>{slug}</dd>
          </dl>
        </div>
      ),
    },
    {
      id: 'links',
      label: 'Links',
      count: backlinks.length || undefined,
      hidden: !page,
      content: (
        <div className="space-y-5 text-[13px]">
          <section>
            <h4 className="mb-1 px-2 text-xs font-medium text-muted-foreground">Linked from</h4>
            {backlinks.length === 0 ? (
              <p className="px-2 text-muted-foreground">No page links here yet.</p>
            ) : (
              <ul>
                {backlinks.map((b) => (
                  <li key={b.slug}>
                    <Link to={`/admin/wiki/${b.slug}`} className="block truncate rounded-md px-2 py-1.5 hover:bg-muted">{b.title}</Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <h4 className="mb-1 px-2 text-xs font-medium text-muted-foreground">Links to</h4>
            {outgoing.length === 0 ? (
              <p className="px-2 text-muted-foreground">This page links to no other page.</p>
            ) : (
              <ul>
                {outgoing.map((s) => (
                  <li key={s}>
                    <Link
                      to={`/admin/wiki/${s}`}
                      className={cn('block truncate rounded-md px-2 py-1.5 hover:bg-muted', !knownSlugs.has(s) && 'text-destructive')}
                      title={knownSlugs.has(s) ? undefined : 'Not written yet — opens a new page'}
                    >
                      {titleMap.get(s) ?? s}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ),
    },
  ];
  const ask = page && isWriter ? <WikiAsk slug={slug} title={page.title ?? slug} /> : undefined;

  // The page's name in the breadcrumb is its menu (RecordTitleMenu), as a
  // contact's is: what you do WITH the page opens from its name; the top
  // right keeps Edit, Share and the two panels. Not while writing — Save and
  // Cancel are the only ways out then.
  const nameMenu = page && !editing ? (
    <RecordTitleMenu name={page.title || slug} label={`${page.title || slug} — actions`}>
      <DropdownMenuItem onSelect={handleNew}>New page</DropdownMenuItem>
      <DropdownMenuItem onSelect={() => setSearchOpen(true)}>Search… <span className="ml-auto pl-4 text-xs text-muted-foreground">⌘K</span></DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={copyLink}>Copy link</DropdownMenuItem>
      <DropdownMenuItem onSelect={copyMarkdown}>Copy as Markdown</DropdownMenuItem>
      <DropdownMenuItem onSelect={() => showPanel('activity', 'history')}>Version history</DropdownMenuItem>
      <DropdownMenuSeparator />
      <ReadingTextSize />
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={handleDelete} className="text-destructive focus:text-destructive">Delete page</DropdownMenuItem>
    </RecordTitleMenu>
  ) : null;

  const iconBtn = 'h-8 w-8 p-0 text-muted-foreground hover:text-foreground';

  return (
    <AdminLayout>
      <AdminPageContainer>
        {/* The top bar: where you are on the left, what you can do on the right. */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            {!writing && (
              <Button
                variant="ghost"
                size="sm"
                className={iconBtn}
                onClick={toggleNav}
                aria-label={isMobile ? 'Show page list' : navOpen ? 'Hide page list' : 'Show page list'}
                aria-pressed={isMobile ? mobileNavOpen : navOpen}
                title="Page list"
              >
                <PanelLeft className="h-4 w-4" />
              </Button>
            )}
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
              {slug === HOME_SLUG && nameMenu ? nameMenu : (
                <Link to={`/admin/wiki/${HOME_SLUG}`} className="shrink-0 hover:text-foreground">Wiki</Link>
              )}
              {trail.map((t) => (
                <span key={t.slug} className="flex min-w-0 items-center gap-1.5">
                  <span aria-hidden="true">/</span>
                  <Link to={`/admin/wiki/${t.slug}`} className="truncate hover:text-foreground">{t.title}</Link>
                </span>
              ))}
              {slug !== HOME_SLUG && (
                <>
                  <span aria-hidden="true">/</span>
                  {nameMenu ?? <span className="truncate text-foreground">{page?.title || title || slug}</span>}
                </>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-1">
            {editing ? (
              <>
                <AIMarkdownToolbar value={body} onChange={setBody} context={title || slug} />
                <Toggle size="sm" pressed={splitPreview} onPressedChange={setSplitPreview} aria-label="Live preview">
                  <Columns2 className="mr-1.5 h-3.5 w-3.5" /> Preview
                </Toggle>
                <Button variant="ghost" size="sm" onClick={handleCancel}>
                  <X className="mr-1.5 h-3.5 w-3.5" /> Cancel
                </Button>
                <Button size="sm" onClick={handleSave} disabled={upsert.isPending || !user}>
                  <Save className="mr-1.5 h-3.5 w-3.5" />
                  {upsert.isPending ? 'Saving…' : 'Save'}
                </Button>
              </>
            ) : (
              <>
                <Button variant="ghost" size="sm" onClick={() => startEditing()} title="Edit (E, or double-click a paragraph)">Edit</Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="h-8 rounded-full px-3">
                      <Share className="mr-1.5 h-3.5 w-3.5" /> Share
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={copyLink}>Copy link</DropdownMenuItem>
                    <DropdownMenuItem onSelect={copyMarkdown}>Copy as Markdown</DropdownMenuItem>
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
                  title="Activity — the page's versions"
                >
                  <Activity className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className={cn(iconBtn, panel.open && 'bg-muted text-foreground')}
                  onClick={() => togglePanel('details')}
                  aria-label={panel.open ? 'Hide page details' : 'Show page details'}
                  aria-pressed={panel.open}
                  title="Details — outline, info, links, Ask"
                >
                  <PanelRight className="h-4 w-4" />
                </Button>
              </>
            )}
          </div>
        </div>

        <div
          className="flex items-start"
          style={{ ['--wiki-sidebar' as string]: `${sidebarWidth}px` }}
        >
          {showNav && (
            <>
              <aside className="sticky top-4 max-h-[calc(100vh-6rem)] w-[var(--wiki-sidebar)] shrink-0 overflow-y-auto pr-2">
                {nav}
              </aside>
              {/* The drag handle: 12 px to hit, 1 px to see. Double-click restores the default. */}
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize the page list"
                aria-valuenow={sidebarWidth}
                aria-valuemin={SIDEBAR_MIN}
                aria-valuemax={SIDEBAR_MAX}
                tabIndex={0}
                onPointerDown={startResize}
                onDoubleClick={() => nudge(SIDEBAR_DEFAULT - sidebarWidth)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowLeft') { e.preventDefault(); nudge(-16); }
                  if (e.key === 'ArrowRight') { e.preventDefault(); nudge(16); }
                }}
                className="group sticky top-4 flex h-[calc(100vh-6rem)] w-3 shrink-0 cursor-col-resize items-stretch justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                title="Drag to resize · double-click to reset"
              >
                <div className="w-px bg-border/60 transition-colors group-hover:bg-primary/50 group-focus-visible:bg-primary/50" />
              </div>
            </>
          )}

          <main className="min-w-0 flex-1 px-1 sm:px-6">
            <ReadingColumn as="article" width={writing && splitPreview ? 'full' : 'document'} className="pb-24 pt-8">
              {editing ? (
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="h-auto border-none px-0 text-3xl font-semibold tracking-tight shadow-none focus-visible:ring-0"
                  placeholder="Page title"
                  aria-label="Page title"
                />
              ) : (
                // 30 px, as the contact and company pages: at 36 px a Swedish
                // title broke onto two lines almost always (Magnus 2026-12-13).
                // When it does wrap, it wraps evenly.
                <h1 className="text-balance break-words text-3xl font-semibold leading-tight tracking-tight">{page?.title || slug}</h1>
              )}

              <p className="mt-3 text-[13px] text-muted-foreground">
                {page ? (
                  <>
                    {updatedBy ?? createdBy ?? 'Someone'} · Updated {day(page.updated_at)} · {minutes} min read
                    {dirty && <span className="ml-2 text-foreground">· Unsaved changes</span>}
                  </>
                ) : !isLoading ? 'New page — write it and save.' : ' '}
              </p>

              {editing ? (
                <div className="mt-10">
                  <div className={splitPreview ? 'grid gap-10 lg:grid-cols-2' : ''}>
                    {/* The reading column's width and type: switching modes
                        leaves the text where it was and shows its markdown. */}
                    <WikiSourceEditor
                      ref={editorRef}
                      value={body}
                      onChange={setBody}
                      className={READING_TEXT}
                      placeholder="Write anything. Mention OtherPage to link to it."
                    />
                    {splitPreview && (
                      <div className="border-l pl-10">
                        <WikiMarkdown content={body} knownSlugs={knownSlugs} titles={titleMap} className={READING_TEXT} />
                      </div>
                    )}
                  </div>
                  <p className="mt-16 border-t border-border/60 pt-4 text-xs text-muted-foreground">
                    <code>[[OtherPage]]</code> or <code>CamelCase</code> links pages — missing ones
                    turn red and are created on click. <kbd>⌘S</kbd> save · <kbd>Esc</kbd> cancel.
                  </p>
                </div>
              ) : (
                <>
                  <div
                    ref={readRef}
                    onDoubleClick={(e) => startEditing(e.target as HTMLElement)}
                    className="mt-10 cursor-text"
                    title="Double-click to edit (or press E)"
                  >
                    {isLoading ? (
                      <div className="text-sm text-muted-foreground">Loading…</div>
                    ) : (
                      <WikiMarkdown
                        content={page?.content_md || ''}
                        knownSlugs={knownSlugs}
                        titles={titleMap}
                        className={READING_TEXT}
                      />
                    )}
                  </div>

                  {page && (
                    <div className="mt-16 flex flex-wrap gap-x-5 gap-y-1 border-t border-border/60 pt-4 text-[13px] text-muted-foreground">
                      {backlinks.length > 0 && (
                        <button type="button" onClick={() => showPanel('details', 'links')} className="flex items-center gap-1.5 hover:text-foreground">
                          <Link2 className="h-3.5 w-3.5" />
                          Linked from {backlinks.length} {backlinks.length === 1 ? 'page' : 'pages'}
                        </button>
                      )}
                      <button type="button" onClick={() => showPanel('activity', 'history')} className="hover:text-foreground">Version history</button>
                    </div>
                  )}
                </>
              )}
            </ReadingColumn>
          </main>

          {/* Both step aside while you write: the text has the room. */}
          {!writing && (
            <SidePanel
              label="Page activity"
              title="Activity"
              sections={activitySections}
              active={activity.tab}
              onActiveChange={activity.setTab}
              open={activity.open}
              onOpenChange={activity.setOpen}
            />
          )}
          {!writing && (
            <SidePanel
              label="Page details"
              title="Details"
              sections={sections}
              ask={ask}
              active={panel.tab}
              onActiveChange={panel.setTab}
              open={panel.open}
              onOpenChange={panel.setOpen}
            />
          )}
        </div>

        {/* On a phone the list is a sheet, opened from the top bar. */}
        {isMobile && (
          <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
            <SheetContent side="left" className="w-[85vw] max-w-xs overflow-y-auto">
              <SheetHeader className="sr-only">
                <SheetTitle>Wiki pages</SheetTitle>
                <SheetDescription>Search, pinned, recent and every page.</SheetDescription>
              </SheetHeader>
              <div className="mt-6">{nav}</div>
            </SheetContent>
          </Sheet>
        )}

        <WikiSearchDialog open={searchOpen} onOpenChange={setSearchOpen} pages={pages} />
      </AdminPageContainer>
      <UnsavedChangesDialog blocker={blocker} />
    </AdminLayout>
  );
}
