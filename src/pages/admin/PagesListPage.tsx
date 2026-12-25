import { useState, useMemo, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Plus, Search, Filter, MoreHorizontal, Edit, Trash2, Copy, ArrowUpDown, Clock, Home, FileText, Navigation, PanelBottom, Eye, Languages, ArrowRightLeft, FlaskConical } from 'lucide-react';
import { formatDistanceToNow, format } from 'date-fns';
import { enUS } from 'date-fns/locale';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { AdminPageContainer } from '@/components/admin/AdminPageContainer';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import PagesTrashTab from '@/components/admin/pages/PagesTrashTab';
import HeaderTab from '@/components/admin/pages/HeaderTab';
import FooterTab from '@/components/admin/pages/FooterTab';
import RedirectsTab from '@/components/admin/pages/RedirectsTab';
import PageExperimentsTab from '@/components/admin/pages/PageExperimentsTab';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import { StatusBadge } from '@/components/StatusBadge';

import { usePages, useDeletePage, useCreatePage } from '@/hooks/usePages';
import { supabase } from '@/integrations/supabase/client';
import { useWorkingLanguage } from '@/hooks/useWorkingLanguage';
import { pagesInWorkingLanguage, staleSiblings } from '@/lib/page-language-grouping';
import type { ReactNode } from 'react';
import { rowInWorkingLanguage, versionState, type WorkingLanguageRow } from '@/lib/page-translation-state';
import { cn } from '@/lib/utils';
import { usePageOverlays } from '@/hooks/usePageTranslations';
import { useSiteLanguages } from '@/hooks/useSiteSettings';
import { useAuth } from '@/hooks/useAuth';
import { useGeneralSettings, useUpdateGeneralSettings } from '@/hooks/useSiteSettings';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { logger } from '@/lib/logger';
import type { PageStatus, Page, ContentBlock, PageMeta } from '@/types/cms';

type SortField = 'title' | 'updated_at' | 'status' | 'menu_order';
type SortDirection = 'asc' | 'desc';

const STATUS_ORDER: Record<PageStatus, number> = {
  draft: 1,
  reviewing: 2,
  published: 3,
  archived: 4,
};

/** One chip per other language: ✓ published, N% draft, — missing. */
function LanguageChips({ page, languages, defaultLanguage, overlays, pages }: {
  page: Page;
  languages: string[];
  defaultLanguage: string;
  overlays: Array<{ page_id: string; locale: string; status: string; coverage: number | null }>;
  pages: Page[];
}) {
  const own = String(page.locale ?? defaultLanguage).toLowerCase();
  // A legacy sibling row is itself a version; its chips live on the source row.
  if (own !== defaultLanguage.toLowerCase()) return null;
  return (
    <>
      {languages.filter((l) => l !== defaultLanguage).map((l) => {
        const v = versionState(page, l, overlays, pages);
        const label = v.state === 'published' ? '✓' : v.state === 'draft' ? `${v.coverage ?? 0}%` : '—';
        const title = v.state === 'published'
          ? `${l.toUpperCase()}: published`
          : v.state === 'draft' ? `${l.toUpperCase()}: draft, ${v.coverage ?? 0}% translated` : `${l.toUpperCase()}: not translated — visitors get no ${l.toUpperCase()} version`;
        return (
          <Link
            key={l}
            to={`/admin/pages/${page.id}?translations=${l}`}
            title={title}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs uppercase',
              v.state === 'published' && 'bg-primary/10 text-primary',
              v.state === 'draft' && 'bg-warning/15 text-warning',
              v.state === 'missing' && 'bg-muted text-muted-foreground',
            )}
          >
            {l} {label}
          </Link>
        );
      })}
    </>
  );
}

function PageRow({ page, homepageSlug, isAdmin, onDuplicate, onDelete, onSetHomepage, onOpenTranslations, staleTranslations, languageChips, inLanguage }: {
  page: Page;
  /** Set when the editor works in another language than the page's own. */
  inLanguage?: WorkingLanguageRow | null;
  homepageSlug: string;
  isAdmin: boolean;
  onDuplicate: (page: { id: string; title: string; slug: string }) => void;
  onDelete: (id: string) => void;
  onSetHomepage: (slug: string) => void;
  /** Opens the page's translation view (the overlay model's editor). */
  onOpenTranslations: (page: Page) => void;
  staleTranslations?: Array<{ locale: string; daysBehind: number }>;
  languageChips?: ReactNode;
}) {
  const showInMenu = page.show_in_menu;
  const href = inLanguage?.href ?? `/admin/pages/${page.id}`;

  return (
    <div className="flex items-center justify-between p-4 rounded-lg border hover:bg-muted/50 transition-colors group">
      <Link to={href} className="flex-1 min-w-0">
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className={cn('font-medium truncate', inLanguage && !inLanguage.translated && 'text-muted-foreground')}>
                {inLanguage ? inLanguage.title : page.title}
              </p>
              {inLanguage && !inLanguage.translated && (
                <span className="text-xs text-muted-foreground">not translated into {inLanguage.locale.toUpperCase()}</span>
              )}
              {page.slug === homepageSlug && (
                <span className="inline-flex items-center gap-1 text-xs bg-primary/10 text-primary px-1.5 py-0.5 rounded">
                  <Home className="h-3 w-3" />
                  Home
                </span>
              )}
              {showInMenu && (
                <span className="inline-flex items-center gap-1 text-xs bg-accent text-accent-foreground px-1.5 py-0.5 rounded">
                  <Eye className="h-3 w-3" />
                  In menu
                </span>
              )}
              {languageChips}
              {(staleTranslations ?? []).map((stale) => (
                // Driften sägs högt: den här sidan har redigerats, och en
                // språkversion har halkat efter. Chipet sitter på den FÄRSKA
                // raden — där redigeraren just arbetat och kan agera.
                <span
                  key={stale.locale}
                  className="inline-flex items-center gap-1 text-xs bg-destructive/10 text-destructive px-1.5 py-0.5 rounded"
                  title={`The ${stale.locale.toUpperCase()} version was last edited ${stale.daysBehind} day(s) before this one — it may be missing recent changes.`}
                >
                  <Languages className="h-3 w-3" />
                  {stale.locale.toUpperCase()} {stale.daysBehind}d behind
                </span>
              ))}
            </div>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="truncate">/{page.slug}</span>
              <span className="hidden sm:inline">•</span>
              <span className="hidden sm:inline text-xs">
                {formatDistanceToNow(new Date(page.updated_at), { addSuffix: true, locale: enUS })}
              </span>
            </div>
          </div>
          {page.scheduled_at && page.status === 'reviewing' && (
            <div className="hidden sm:flex items-center gap-1.5 text-xs bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 px-2 py-1 rounded-md">
              <Clock className="h-3 w-3" />
              <span>{format(new Date(page.scheduled_at), "MMM d HH:mm", { locale: enUS })}</span>
            </div>
          )}
          {inLanguage ? (
            <span
              className={cn(
                'inline-flex items-center rounded px-2 py-0.5 text-xs',
                inLanguage.state === 'published' && 'bg-primary/10 text-primary',
                inLanguage.state === 'draft' && 'bg-warning/15 text-warning',
                inLanguage.state === 'missing' && 'bg-muted text-muted-foreground',
              )}
              title={`The page itself is ${page.status}`}
            >
              {inLanguage.locale.toUpperCase()}{' '}
              {inLanguage.state === 'published' ? 'published' : inLanguage.state === 'draft' ? `draft ${inLanguage.coverage ?? 0}%` : 'missing'}
            </span>
          ) : (
            <StatusBadge status={page.status} />
          )}
        </div>
      </Link>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="ml-4 opacity-0 group-hover:opacity-100 transition-opacity"
           aria-label="More actions" title="More actions">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem asChild>
            <Link to={`/admin/pages/${page.id}`}>
              <Edit className="h-4 w-4 mr-2" />
              Edit
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onDuplicate(page)}>
            <Copy className="h-4 w-4 mr-2" />
            Duplicate
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onOpenTranslations(page)}>
            <Languages className="h-4 w-4 mr-2" />
            Translations
          </DropdownMenuItem>
          {page.slug !== homepageSlug && (
            <DropdownMenuItem onClick={() => onSetHomepage(page.slug)}>
              <Home className="h-4 w-4 mr-2" />
              Set as Homepage
            </DropdownMenuItem>
          )}
          {isAdmin && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => onDelete(page.id)}
                className="text-destructive focus:text-destructive"
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Delete
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export default function PagesListPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<PageStatus | 'all'>('all');
  const [sortField, setSortField] = useState<SortField>('updated_at');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const navigate = useNavigate();
  const { data: pages, isLoading } = usePages();
  const deletePage = useDeletePage();
  const createPage = useCreatePage();
  const { isAdmin } = useAuth();
  const { data: generalSettings } = useGeneralSettings();
  const { lang: workingLang, setLang: setWorkingLang, languages } = useWorkingLanguage();
  const updateGeneralSettings = useUpdateGeneralSettings();
  const { defaultLanguage: siteDefaultLanguage, languages: declaredLanguages, isMultilingual } = useSiteLanguages();
  const { data: overlays = [] } = usePageOverlays(isMultilingual);

  const homepageSlug = generalSettings?.homepageSlug || 'home';

  const displayPages = useMemo(() => {
    if (!pages) return [];

    // A translation group is ONE page to the person editing; that it is stored
    // as several rows is what gives each language its own URL, and is not the
    // editor's problem. See src/lib/page-language-grouping.ts.
    const inWorkingLanguage = pagesInWorkingLanguage(pages, workingLang, languages.length > 0);
    // Overlay model: one row per page, but the row speaks the working
    // language — its title, its status, and a click opens that translation.
    const view = (page: (typeof pages)[number]) => (languages.length > 1
      ? rowInWorkingLanguage(page, workingLang, siteDefaultLanguage, overlays, pages)
      : null);

    const filtered = inWorkingLanguage.filter(page => {
      const v = view(page);
      const q = search.toLowerCase();
      const matchesSearch = page.title.toLowerCase().includes(q) ||
        page.slug.toLowerCase().includes(q) ||
        !!v?.title.toLowerCase().includes(q);
      // In another language the filter asks about that language's version.
      const status = v ? (v.state === 'missing' ? 'missing' : v.state) : page.status;
      const matchesStatus = statusFilter === 'all' || status === statusFilter;
      return matchesSearch && matchesStatus;
    });

    return [...filtered].sort((a, b) => {
      let comparison = 0;
      switch (sortField) {
        case 'title':
          comparison = (view(a)?.title ?? a.title).localeCompare(view(b)?.title ?? b.title, 'en');
          break;
        case 'updated_at':
          comparison = new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime();
          break;
        case 'status': {
          // The status shown is the working language's version — sort by it.
          const rank = (p: (typeof pages)[number]) => {
            const v = view(p);
            if (!v) return STATUS_ORDER[p.status];
            return v.state === 'missing' ? 0 : v.state === 'draft' ? STATUS_ORDER.draft : STATUS_ORDER.published;
          };
          comparison = rank(a) - rank(b);
          break;
        }
        case 'menu_order':
          comparison = (a.menu_order ?? 999) - (b.menu_order ?? 999);
          break;
      }
      return sortDirection === 'asc' ? comparison : -comparison;
    });
  }, [pages, search, statusFilter, sortField, sortDirection, workingLang, languages, overlays, siteDefaultLanguage]);

  const handleDuplicate = async (page: { id: string; title: string; slug: string }) => {
    // En kopia är en kopia. Den här skickade bara titel och slug, så
    // "Duplicate" skapade en TOM sida med "(copy)" i namnet — blocken och
    // SEO-inställningarna följde aldrig med (Magnus, 2026-08-31, Optic).
    // Källan hämtas färskt i stället för ur listan: listraden bär inte
    // content_json, och en färsk läsning kopierar alltid senaste versionen.
    const { data: source, error } = await supabase
      .from('pages')
      .select('content_json, meta_json')
      .eq('id', page.id)
      .single();
    if (error || !source) {
      toast.error('Could not read the page to copy it.');
      return;
    }
    // Slugen ska vara läsbar: hem-copy, hem-copy-2 … — inte en tidsstämpel.
    // Unikheten säkras genom att läsa vilka kopior som redan finns; krockar
    // två samtidiga klick ändå faller INSERT:en på unikhetsvillkoret och
    // operatören klickar om — hellre det än evighetsslugs i sitemapen.
    const { data: taken, error: takenErr } = await supabase
      .from('pages')
      .select('slug')
      .like('slug', `${page.slug}-copy%`);
    // Faller läsningen blir listan tom och första suffixet provas — krockar
    // det tar unikhetsvillkoret smällen. Men felet ska höras, inte sväljas.
    if (takenErr) logger.warn('Could not read existing copies — trying the first suffix', takenErr);
    const takenSet = new Set((taken ?? []).map((r) => r.slug));
    let newSlug = `${page.slug}-copy`;
    for (let n = 2; takenSet.has(newSlug); n++) newSlug = `${page.slug}-copy-${n}`;
    const result = await createPage.mutateAsync({
      title: `${page.title} (copy)`,
      slug: newSlug,
      content: (source.content_json ?? []) as unknown as ContentBlock[],
      meta: (source.meta_json ?? {}) as unknown as Partial<PageMeta>,
      // En kopia är ett utkast utanför menyn: att duplicera startsidan ska inte
      // publicera en dubblett av den, och inte heller lägga den i navigationen.
      status: 'draft',
      show_in_menu: false,
    });
    navigate(`/admin/pages/${result.id}`);
  };

  const handleDelete = async () => {
    if (deleteId) {
      await deletePage.mutateAsync(deleteId);
      setDeleteId(null);
    }
  };

  const handleSetAsHomepage = async (slug: string) => {
    try {
      await updateGeneralSettings.mutateAsync({ homepageSlug: slug });
      toast.success(`"/${slug}" is now the homepage`);
    } catch {
      toast.error('Failed to set homepage');
    }
  };

  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const tabFromUrl = searchParams.get('tab');
  const initialTab = tabFromUrl || (location.pathname === '/admin/pages/trash' ? 'trash' : 'pages');
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    // Branding was a tab here until 2026-10-02 — the same page as /admin/branding,
    // without its admin gate. Old links keep working; they land where it lives.
    if (tabFromUrl === 'branding') {
      navigate('/admin/branding', { replace: true });
      return;
    }
    if (tabFromUrl) {
      setActiveTab(tabFromUrl);
    }
  }, [tabFromUrl, navigate]);

  return (
    <AdminLayout>
      <AdminPageContainer>
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          {/* Compact header row */}
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <h1 className="font-serif text-2xl font-bold text-foreground">Pages</h1>
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-3">
              <TabsList>
                <TabsTrigger value="pages" className="gap-1.5">
                  <FileText className="h-3.5 w-3.5" />
                  Pages
                </TabsTrigger>
                <TabsTrigger value="header" className="gap-1.5">
                  <Navigation className="h-3.5 w-3.5" />
                  Header
                </TabsTrigger>
                <TabsTrigger value="footer" className="gap-1.5">
                  <PanelBottom className="h-3.5 w-3.5" />
                  Footer
                </TabsTrigger>
                <TabsTrigger value="redirects" className="gap-1.5">
                  <ArrowRightLeft className="h-3.5 w-3.5" />
                  Redirects
                </TabsTrigger>
                <TabsTrigger value="experiments" className="gap-1.5">
                  <FlaskConical className="h-3.5 w-3.5" />
                  Experiments
                </TabsTrigger>
                <TabsTrigger value="trash" className="gap-1.5">
                  <Trash2 className="h-3.5 w-3.5" />
                  Trash
                </TabsTrigger>
              </TabsList>
              {activeTab === 'pages' && (
                <Button size="sm" asChild>
                  <Link to="/admin/pages/new">
                    <Plus className="h-4 w-4 mr-2" />
                    New Page
                  </Link>
                </Button>
              )}
            </div>
          </div>

          <TabsContent value="pages" className="mt-0">
            {/* Filters */}
            <Card className="mb-6">
              <CardContent className="pt-6">
                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search by title or slug..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                  <Select
                    value={statusFilter}
                    onValueChange={(value) => setStatusFilter(value as PageStatus | 'all')}
                  >
                    <SelectTrigger className="w-full sm:w-[180px]">
                      <Filter className="h-4 w-4 mr-2" />
                      <SelectValue placeholder="Filter status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All statuses</SelectItem>
                      <SelectItem value="draft">Draft</SelectItem>
                      <SelectItem value="reviewing">Review</SelectItem>
                      <SelectItem value="published">Published</SelectItem>
                      <SelectItem value="archived">Archived</SelectItem>
                    </SelectContent>
                  </Select>
                  {languages.length > 1 && (
                    <Select value={workingLang} onValueChange={setWorkingLang}>
                      <SelectTrigger className="w-full sm:w-[170px]" aria-label="Working language">
                        <Languages className="h-4 w-4 mr-2" />
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {languages.map((code) => (
                          <SelectItem key={code} value={code}>{code.toUpperCase()}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <Select
                    value={`${sortField}-${sortDirection}`}
                    onValueChange={(value) => {
                      const [field, dir] = value.split('-') as [SortField, SortDirection];
                      setSortField(field);
                      setSortDirection(dir);
                    }}
                  >
                    <SelectTrigger className="w-full sm:w-[200px]">
                      <ArrowUpDown className="h-4 w-4 mr-2" />
                      <SelectValue placeholder="Sort" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="updated_at-desc">Recently updated</SelectItem>
                      <SelectItem value="updated_at-asc">Oldest updated</SelectItem>
                      <SelectItem value="title-asc">Title A-Z</SelectItem>
                      <SelectItem value="title-desc">Title Z-A</SelectItem>
                      <SelectItem value="status-asc">Status (draft first)</SelectItem>
                      <SelectItem value="status-desc">Status (published first)</SelectItem>
                      <SelectItem value="menu_order-asc">Menu order</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            {/* Pages List */}
            <Card>
              <CardHeader>
                <CardTitle className="font-serif">
                  {`${displayPages.length} ${displayPages.length === 1 ? 'page' : 'pages'}`}
                </CardTitle>
                <CardDescription>Click on a page to edit it</CardDescription>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="space-y-3">
                    {[...Array(5)].map((_, i) => (
                      <Skeleton key={i} className="h-16 w-full" />
                    ))}
                  </div>
                ) : displayPages.length === 0 ? (
                  <div className="text-center py-12">
                    <p className="text-muted-foreground mb-4">
                      {search || statusFilter !== 'all'
                        ? 'No pages match your search'
                        : 'No pages yet. Create your first page!'}
                    </p>
                    {!search && statusFilter === 'all' && (
                      <Button asChild>
                        <Link to="/admin/pages/new">
                          <Plus className="h-4 w-4 mr-2" />
                          Create Page
                        </Link>
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {displayPages.map((page) => (
                      <PageRow
                        key={page.id}
                        page={page}
                        staleTranslations={staleSiblings(page, pages ?? [])}
                        homepageSlug={homepageSlug}
                        isAdmin={isAdmin}
                        onDuplicate={handleDuplicate}
                        onDelete={setDeleteId}
                        onSetHomepage={handleSetAsHomepage}
                        onOpenTranslations={(p) => {
                          // The translation view in the editor, on the working language (or the
                          // first other one). The old dialog created a sibling ROW per language —
                          // the retired model — and its Edit links went to /admin/pages/<slug>,
                          // a route that takes an id.
                          const other = workingLang !== siteDefaultLanguage
                            ? workingLang
                            : declaredLanguages.find((l) => l !== siteDefaultLanguage);
                          navigate(`/admin/pages/${p.id}${other ? `?translations=${other}` : ''}`);
                        }}
                        inLanguage={languages.length > 1 ? rowInWorkingLanguage(page, workingLang, siteDefaultLanguage, overlays, pages ?? []) : null}
                        languageChips={isMultilingual
                          ? <LanguageChips page={page} languages={declaredLanguages} defaultLanguage={siteDefaultLanguage} overlays={overlays} pages={pages ?? []} />
                          : null}
                      />
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="header" className="mt-0">
            <HeaderTab />
          </TabsContent>

          <TabsContent value="footer" className="mt-0">
            <FooterTab />
          </TabsContent>

          <TabsContent value="redirects" className="mt-0">
            <RedirectsTab />
          </TabsContent>

          <TabsContent value="experiments" className="mt-0">
            <PageExperimentsTab />
          </TabsContent>

          <TabsContent value="trash" className="mt-0">
            <PagesTrashTab />
          </TabsContent>
        </Tabs>

      </AdminPageContainer>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              The page will be moved to trash. You can restore it later from the trash.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Move to Trash
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
