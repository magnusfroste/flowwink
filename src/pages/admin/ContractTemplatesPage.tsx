import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Activity, AlertTriangle, FileText, FileDown, FileUp, Loader2, PanelLeft, PanelRight, Plus, Search, Share,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { toast } from 'sonner';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { AdminPageContainer } from '@/components/admin/AdminPageContainer';
import { WikiSourceEditor } from '@/components/admin/wiki/WikiSourceEditor';
import { caretTop, lineStartOffset, rehypeSourceLines, scrollParent } from '@/lib/source-lines';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { SidePanel, type SidePanelSection } from '@/components/admin/side-panel/SidePanel';
import { RecordTitleMenu } from '@/components/admin/side-panel/RecordTitleMenu';
import { ReadingColumn } from '@/components/admin/side-panel/ReadingColumn';
import { DocumentSheet } from '@/components/documents/DocumentSheet';
import { useDocumentPage } from '@/hooks/useSiteSettings';
import { ListColumn } from '@/components/admin/side-panel/ListColumn';
import { ReadingTextSize } from '@/components/admin/side-panel/ReadingTextSize';
import { AskTab } from '@/components/admin/side-panel/AskTab';
import { useSidePanelState } from '@/hooks/useSidePanelState';
import { useIsMobile } from '@/hooks/use-mobile';
import { useMinWidth } from '@/hooks/use-min-width';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { READING_TEXT } from '@/hooks/useReadingTextSize';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import { cn } from '@/lib/utils';
import { businessToday } from '@/lib/platform-fallbacks';
import {
  buildBundle, toTransferable, parseBundle, planImport, resolveAttachments, sectionProducts, type ImportPlanItem,
} from '@/lib/contract-template-transfer';
import {
  TYPE_LABELS, emptyTemplate, useContractTemplates, useDeleteTemplate, useSaveTemplate, useTemplateAgreements,
  useTemplateProducts, useTemplateUsage, useTemplateVersions,
  type ContractTemplate, type ContractType,
} from '@/hooks/useContractTemplates';
import {
  TemplateAgreements, TemplateAttachments, TemplateProducts, TemplateSettings, TemplateTokens, TemplateVersions,
  TranslatePreviewButton,
} from '@/components/admin/contracts/templates/TemplateParts';
import { printTemplate } from '@/lib/contract-template-print';
import { notesForPreview, noteText, stripTemplateComments } from '@/lib/template-comments';
import { confirmAction } from "@/lib/confirm-action";

/*
 * Contract templates on the admin-surface rule (docs/contributing/admin-surfaces.md,
 * 2026-12-20, Magnus: "fokusera på content — vad som står i texten"). Each
 * template is a record at /admin/contracts/templates/:id:
 *   left   — the library, each template once: its name and one line; search
 *            first, type, language and active filter it, never group it;
 *   middle — the text, read by default (legal wording is one stray keystroke
 *            from changing), Edit turns it into the editor;
 *   panels — Details: settings, products, attached documents, tokens, Ask;
 *            Activity: the versions (contract_template_versions, written by the
 *            row's trigger whoever saves) and the agreements drafted from it.
 * No popup: the dialog is gone. The name in the breadcrumb is the menu, delete last.
 */

const LIST_KEY = 'contract-templates:list-open';
const LIST_DOCKS_AT = 1024;
const LIST_DOCKS_WITH_PANEL_AT = 1440;
/** Both panels beside the text and the list: below this, one at a time. */
const BOTH_FIT = 1800;
const ALL = '__all__';

/** The fields a person edits; what "unsaved" compares. */
const EDITED: (keyof ContractTemplate)[] = [
  'name', 'description', 'contract_type', 'language', 'body_markdown', 'default_currency', 'default_renewal_type',
  'default_renewal_notice_days', 'is_default', 'is_active', 'is_public', 'attached_template_ids', 'product_ids',
];
const sameFields = (a: Partial<ContractTemplate>, b: Partial<ContractTemplate>) =>
  EDITED.every((k) => JSON.stringify(a[k] ?? null) === JSON.stringify(b[k] ?? null));

export default function ContractTemplatesPage() {
  const { id } = useParams<{ id?: string }>();
  const isNew = id === 'new';
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const isMobile = useIsMobile();
  const { formatDate } = usePlatformFormat();

  const { data: templates = [], isLoading } = useContractTemplates();
  const { page: documentPage } = useDocumentPage();
  const { data: products = [] } = useTemplateProducts();
  const { data: usage = {} } = useTemplateUsage();
  const current = id && !isNew ? templates.find((t) => t.id === id) ?? null : null;
  const { data: versions = [] } = useTemplateVersions(current?.id);
  const { data: agreements = [] } = useTemplateAgreements(current?.id);
  const saveMut = useSaveTemplate();
  const deleteMut = useDeleteTemplate();

  // ── Panels and the list ────────────────────────────────────────────────
  const panel = useSidePanelState('contract-template', 'settings');
  const activity = useSidePanelState('contract-template-activity', 'versions');
  useEffect(() => {
    if (panel.open && activity.open && window.innerWidth < BOTH_FIT) activity.setOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const togglePanel = (which: 'activity' | 'details') => {
    const [mine, other] = which === 'activity' ? [activity, panel] : [panel, activity];
    if (!mine.open && other.open && window.innerWidth < BOTH_FIT) other.setOpen(false);
    mine.toggle();
  };
  const showPanel = (which: 'activity' | 'details', section: string) => {
    const [mine, other] = which === 'activity' ? [activity, panel] : [panel, activity];
    if (other.open && window.innerWidth < BOTH_FIT) other.setOpen(false);
    mine.show(section);
  };
  const [listOpen, setListOpen] = useState(() => {
    try { return localStorage.getItem(LIST_KEY) !== 'false'; } catch { return true; }
  });
  const [mobileListOpen, setMobileListOpen] = useState(false);
  const anyPanelOpen = panel.open || activity.open;
  const roomForList = useMinWidth(anyPanelOpen && !isMobile ? LIST_DOCKS_WITH_PANEL_AT : LIST_DOCKS_AT);
  const listAsSheet = isMobile || !roomForList;
  const toggleList = () => {
    if (listAsSheet) { setMobileListOpen((o) => !o); return; }
    setListOpen((o) => {
      try { localStorage.setItem(LIST_KEY, String(!o)); } catch { /* ignore */ }
      return !o;
    });
  };

  // ── The old link: /admin/contracts/templates?template=<id> ─────────────
  // Wiki pages carry it (#1150). It now leads to the template's own address,
  // the editor with &edit=1, and is consumed so a refresh does not repeat it.
  useEffect(() => {
    const linked = searchParams.get('template');
    if (!linked || isLoading) return;
    const edit = searchParams.get('edit') === '1';
    const next = new URLSearchParams(searchParams);
    next.delete('template');
    next.delete('edit');
    if (templates.some((x) => x.id === linked)) {
      navigate(`/admin/contracts/templates/${linked}${edit ? '?edit=1' : ''}`, { replace: true });
    } else {
      toast.error('That contract template no longer exists — the link may point at a deleted template');
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, isLoading, templates]);

  // ── The record: a draft, read by default ───────────────────────────────
  const [draft, setDraft] = useState<Partial<ContractTemplate>>(emptyTemplate);
  const [editingText, setEditingText] = useState(false);
  const [readingVersion, setReadingVersion] = useState<number | null>(null);
  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    const key = isNew ? 'new' : current?.id ?? null;
    if (!key || loadedFor.current === key) return;
    loadedFor.current = key;
    setDraft(isNew ? emptyTemplate() : { ...current! });
    setReadingVersion(null);
    const edit = isNew || searchParams.get('edit') === '1';
    setEditingText(edit);
    if (searchParams.get('edit')) {
      const next = new URLSearchParams(searchParams);
      next.delete('edit');
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNew, current]);
  const set = <K extends keyof ContractTemplate>(k: K, v: ContractTemplate[K]) => setDraft((p) => ({ ...p, [k]: v }));
  /*
   * Edit where you are, as on a wiki page (WikiPage): the rendered blocks carry
   * the markdown line they came from (data-source-line); Edit finds that line in
   * the source and keeps it where it was on the screen. Save or Esc go back.
   */
  const readRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const anchorRef = useRef<{ line: number; top: number } | null>(null);
  const startEditing = (from?: HTMLElement | null) => {
    setReadingVersion(null);
    const root = readRef.current;
    let block = from?.closest<HTMLElement>('[data-source-line]') ?? null;
    if (!block && root) {
      const scroller = scrollParent(root);
      const viewTop = scroller === document.scrollingElement ? 0 : scroller.getBoundingClientRect().top;
      block = [...root.querySelectorAll<HTMLElement>('[data-source-line]')]
        .find((el) => el.getBoundingClientRect().bottom > viewTop + 8) ?? null;
    }
    anchorRef.current = block ? { line: Number(block.dataset.sourceLine), top: block.getBoundingClientRect().top } : null;
    setEditingText(true);
  };
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    anchorRef.current = null;
    const ta = editorRef.current;
    if (!editingText || !ta) return;
    if (!anchor) { ta.focus({ preventScroll: true }); return; }
    const offset = lineStartOffset(ta.value, anchor.line);
    ta.focus({ preventScroll: true });
    ta.setSelectionRange(offset, offset);
    const y = ta.getBoundingClientRect().top + caretTop(ta, offset);
    scrollParent(ta).scrollTop += y - anchor.top;
  }, [editingText]);

  const dirty = isNew ? !!(draft.name || draft.body_markdown) : !!current && !sameFields(draft, current);
  const confirmLeave = async () => !dirty || (await confirmAction(`Leave without saving your changes to "${draft.name || 'the new template'}"?`));

  const canSave = !!draft.name?.trim() && (draft.body_markdown ?? '').trim().length >= 50;
  const save = () => {
    if (!canSave) {
      toast.error('A template needs a name and at least 50 characters of text');
      return;
    }
    saveMut.mutate(draft, {
      onSuccess: (savedId) => {
        toast.success('Template saved');
        setEditingText(false);
        if (isNew) {
          loadedFor.current = null;
          navigate(`/admin/contracts/templates/${savedId}`, { replace: true });
        } else {
          // The saved row is the new baseline; the list query refetches it.
          loadedFor.current = null;
        }
      },
      onError: (err) => {
        logger.error('[contract-templates] save failed', err);
        toast.error(`Save failed: ${(err as Error).message}`);
      },
    });
  };
  const discard = () => {
    if (isNew) { navigate('/admin/contracts/templates'); return; }
    if (current) setDraft({ ...current });
    setEditingText(false);
  };
  // Keyboard, as on a wiki page: ⌘/Ctrl+S saves, Esc leaves the editor, "e" edits.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!isNew && !current) return;
      if (mod && e.key.toLowerCase() === 's' && (editingText || dirty)) {
        e.preventDefault();
        save();
      } else if (e.key === 'Escape' && editingText) {
        setEditingText(false);
      } else if (
        e.key === 'e' && !editingText && !mod &&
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
  const remove = async () => {
    if (!current) return;
    const used = usage[current.id] ?? 0;
    const why = used
      ? `${used} agreement${used === 1 ? ' was' : 's were'} drafted from it; they keep their own text.`
      : 'No agreement was drafted from it.';
    if (!(await confirmAction(`Delete "${current.name}"? ${why}`))) return;
    deleteMut.mutate(current.id, {
      onSuccess: () => { toast.success('Template deleted'); navigate('/admin/contracts/templates'); },
      onError: (err) => toast.error(`Delete failed: ${(err as Error).message}`),
    });
  };
  const shownVersion = readingVersion != null ? versions.find((v) => v.version_no === readingVersion) ?? null : null;
  const restoreVersion = () => {
    if (!current || !shownVersion) return;
    // Restoring writes the old wording as the newest version; nothing is lost.
    saveMut.mutate({ ...current, name: shownVersion.name, body_markdown: shownVersion.body_markdown }, {
      onSuccess: () => {
        toast.success(`Version ${shownVersion.version_no} restored as the newest version`);
        loadedFor.current = null;
        setReadingVersion(null);
      },
      onError: (err) => toast.error(`Restore failed: ${(err as Error).message}`),
    });
  };

  // ── Link, copy ─────────────────────────────────────────────────────────
  const templateLink = (t: ContractTemplate) => `${window.location.origin}/admin/contracts/templates/${t.id}`;
  const copyTemplateLink = async (t: ContractTemplate) => {
    try {
      await navigator.clipboard.writeText(templateLink(t));
      toast.success('Link copied — paste it in a wiki page or a chat; it opens this template');
    } catch {
      toast.error('Could not copy — the link is ' + templateLink(t));
    }
  };
  const copyText = (text: string) => navigator.clipboard.writeText(text).then(
    () => toast.success('Text copied'), () => toast.error('Could not copy the text'));

  // ── Export / import: the library as a portable file ────────────────────
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importPlan, setImportPlan] = useState<ImportPlanItem[] | null>(null);
  const exportAll = () => {
    const bundle = buildBundle(
      templates.map((t) => toTransferable(
        t as unknown as Record<string, unknown>,
        (x) => templates.find((y) => y.id === x)?.name,
      )),
    );
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `contract-templates-${businessToday()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const onImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setImportPlan(planImport(parseBundle(await file.text()), templates.map((t) => t.name)));
    } catch (err) {
      toast.error((err as Error).message);
    }
  };
  const importMut = useMutation({
    mutationFn: async (items: ImportPlanItem[]) => {
      // Collisions are skipped, never overwritten: an existing template may be
      // the reference of signed agreements.
      const fresh = items.filter((i) => i.status === 'new').map((i) => i.template);
      if (fresh.length === 0) return { count: 0, missing: [] as string[] };
      const rows = fresh.map(({ attached_templates: _attached, ...t }) => ({ ...t, is_default: false }));
      const { error } = await supabase.from('contract_templates').insert(rows as never);
      if (error) throw error;
      if (!fresh.some((t) => t.attached_templates?.length)) return { count: rows.length, missing: [] as string[] };
      const { data: all, error: readError } = await supabase.from('contract_templates').select('id, name, is_active');
      if (readError) throw readError;
      const { updates, missing } = resolveAttachments(fresh, all ?? []);
      for (const u of updates) {
        const { error: attachError } = await supabase.from('contract_templates')
          .update({ attached_template_ids: u.attached_template_ids }).eq('id', u.id);
        if (attachError) throw attachError;
      }
      return { count: rows.length, missing };
    },
    onSuccess: ({ count, missing }) => {
      toast.success(`Imported ${count} template${count === 1 ? '' : 's'}`);
      if (missing.length) toast.warning(`Not attached, no active template with that name here: ${missing.join(', ')}`);
      qc.invalidateQueries({ queryKey: ['contract-templates'] });
      setImportPlan(null);
    },
    onError: (err) => toast.error(`Import failed: ${(err as Error).message}`),
  });

  // ── The list ───────────────────────────────────────────────────────────
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>(ALL);
  const [langFilter, setLangFilter] = useState<string>(ALL);
  const [showInactive, setShowInactive] = useState(true);
  const languages = useMemo(() => [...new Set(templates.map((t) => t.language))].sort(), [templates]);
  const q = search.trim().toLowerCase();
  const shown = templates.filter((t) =>
    (typeFilter === ALL || t.contract_type === typeFilter) &&
    (langFilter === ALL || t.language === langFilter) &&
    (showInactive || t.is_active) &&
    (!q || `${t.name} ${t.description ?? ''} ${t.body_markdown}`.toLowerCase().includes(q)));

  // Leaving a template with unsaved changes asks first.
  // The link is held while the question is open, and followed on "Leave".
  const pick = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!dirty) { setMobileListOpen(false); return; }
    e.preventDefault();
    const to = e.currentTarget.getAttribute('href');
    if (!to || !(await confirmLeave())) return;
    setMobileListOpen(false);
    navigate(to);
  };

  const list = (
    <div className="space-y-3">
      <div className="flex items-center gap-1.5">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or clause" aria-label="Search templates" className="pl-8"
          />
        </div>
        <Button asChild variant="ghost" size="sm" className="h-9 w-9 shrink-0 p-0" title="New template">
          <Link to="/admin/contracts/templates/new" onClick={pick} aria-label="New template">
            <Plus className="h-4 w-4" />
          </Link>
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="h-7 w-auto gap-1 border-border/60 text-xs" aria-label="Type"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All types</SelectItem>
            {(Object.keys(TYPE_LABELS) as ContractType[]).map((k) => <SelectItem key={k} value={k}>{TYPE_LABELS[k]}</SelectItem>)}
          </SelectContent>
        </Select>
        {languages.length > 1 && (
          <Select value={langFilter} onValueChange={setLangFilter}>
            <SelectTrigger className="h-7 w-auto gap-1 border-border/60 text-xs" aria-label="Language"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All languages</SelectItem>
              {languages.map((l) => <SelectItem key={l} value={l}>{l.toUpperCase()}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <Switch checked={showInactive} onCheckedChange={setShowInactive} /> Show inactive
        </label>
      </div>
      {isLoading ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        : shown.length === 0 ? (
          <p className="px-2 text-[13px] text-muted-foreground">
            {templates.length === 0 ? 'No templates yet.' : 'No template matches.'}
          </p>
        ) : (
          <ul className="-mx-2">
            {shown.map((t) => {
              const href = `/admin/contracts/templates/${t.id}`;
              return (
                <li key={t.id}>
                  <Link
                    to={href}
                    onClick={pick}
                    aria-current={t.id === id ? 'page' : undefined}
                    className={cn('block rounded-md px-2 py-1.5 transition-colors hover:bg-muted',
                      t.id === id && 'bg-muted', !t.is_active && 'opacity-60')}
                  >
                    {/* Only the name, and it wraps: the text is read in the middle, the description is under Settings. */}
                    <span className={cn('block break-words text-sm leading-snug', t.id === id && 'font-medium')}>
                      {t.name}
                      {/* The language is the template's, not part of its name: "Order · SV" beside "Order · EN". */}
                      <span className="font-normal text-muted-foreground"> · {t.language.toUpperCase()}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
    </div>
  );

  // ── Panels' content ────────────────────────────────────────────────────
  const hasRecord = isNew || !!current;
  const detailSections: SidePanelSection[] = hasRecord ? [
    { id: 'settings', label: 'Settings', content: <TemplateSettings t={draft} set={set} /> },
    {
      id: 'products', label: 'Comes with these products', count: draft.product_ids?.length || undefined,
      content: <TemplateProducts t={draft} set={set} products={products} />,
    },
    {
      id: 'attached', label: 'Always attached', count: draft.attached_template_ids?.length || undefined,
      content: <TemplateAttachments t={draft} set={set} library={templates} />,
    },
    { id: 'tokens', label: 'Tokens', collapsed: true, content: <TemplateTokens /> },
  ] : [];
  const activitySections: SidePanelSection[] = current ? [
    {
      id: 'versions', label: 'Versions', count: versions.length || undefined,
      content: <TemplateVersions versions={versions} reading={readingVersion} onRead={setReadingVersion} />,
    },
    {
      id: 'agreements', label: 'Agreements from it', count: agreements.length || undefined,
      content: <TemplateAgreements agreements={agreements} />,
    },
  ] : [];
  const ask = current ? (
    <AskTab
      subject={`the contract template "${current.name}" (id ${current.id})`}
      intro="Ask FlowPilot about this template. Your question opens in FlowChat, where it reads the template and the agreements drafted from it."
      suggestions={[
        'Which parts apply only to some products?',
        'Which [brackets] does a seller have to decide?',
        'Is anything missing compared to our general terms?',
      ]}
    />
  ) : undefined;

  const name = isNew ? 'New template' : current?.name ?? 'Template';
  const used = current ? usage[current.id] ?? 0 : 0;
  const body = shownVersion ? shownVersion.body_markdown : draft.body_markdown ?? '';
  /** The text opens with its own `# heading`: that is the document's title, not the name. */
  const leadsWithHeading = /^\s*#\s+\S/.test(stripTemplateComments(body));
  const known = new Set(products.map((p) => p.name.trim().toLowerCase()));
  const unknownSections = products.length
    ? sectionProducts(draft.body_markdown || '').filter((n) => !known.has(n.toLowerCase()))
    : [];
  const iconBtn = 'h-8 w-8 p-0 text-muted-foreground hover:text-foreground';

  return (
    <AdminLayout>
      <AdminPageContainer>
        {/* The top bar: where you are on the left, what you can do on the right. */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <Button
              variant="ghost" size="sm" className={iconBtn} onClick={toggleList} title="Template list"
              aria-label={listAsSheet ? 'Show template list' : listOpen ? 'Hide template list' : 'Show template list'}
              aria-pressed={listAsSheet ? mobileListOpen : listOpen}
            >
              <PanelLeft className="h-4 w-4" />
            </Button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
              <Link to="/admin/contracts" className="shrink-0 hover:text-foreground">Contracts</Link>
              <span aria-hidden="true">/</span>
              <Link to="/admin/contracts/templates" className="shrink-0 hover:text-foreground">Templates</Link>
              {hasRecord && (
                <>
                  <span aria-hidden="true">/</span>
                  {/* The template's name is its menu (RecordTitleMenu), as a contact's is. */}
                  <RecordTitleMenu name={name} label={`${name} — actions`}>
                    {current && (
                      <>
                        <DropdownMenuItem onSelect={() => copyTemplateLink(current)}>Copy link</DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => copyText(current.body_markdown)}>Copy as Markdown</DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => printTemplate(current, documentPage)}>Läskopia (PDF)</DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => showPanel('activity', 'versions')}>Version history</DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => showPanel('activity', 'agreements')}>Agreements from it</DropdownMenuItem>
                      </>
                    )}
                    <DropdownMenuItem onSelect={() => showPanel('details', 'settings')}>Settings</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => showPanel('details', 'tokens')}>Tokens</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <ReadingTextSize />
                    {current && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="text-destructive" disabled={deleteMut.isPending} onSelect={remove}>
                          Delete template
                        </DropdownMenuItem>
                      </>
                    )}
                  </RecordTitleMenu>
                </>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-1">
            {hasRecord ? (
              <>
                {(dirty || editingText) && (
                  <Button variant="ghost" size="sm" onClick={discard} disabled={saveMut.isPending}>
                    {isNew ? 'Cancel' : 'Discard'}
                  </Button>
                )}
                {dirty || editingText ? (
                  <Button variant="ghost" size="sm" onClick={save} disabled={saveMut.isPending}>
                    {saveMut.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                    {saveMut.isPending ? 'Saving…' : 'Save'}
                  </Button>
                ) : (
                  <Button variant="ghost" size="sm" onClick={() => startEditing()} title="Edit (E, or double-click a paragraph)">Edit</Button>
                )}
                {current && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="sm" className="h-8 rounded-full px-3">
                        <Share className="mr-1.5 h-3.5 w-3.5" /> Share
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => copyTemplateLink(current)}>Copy link</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => copyText(current.body_markdown)}>Copy as Markdown</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => printTemplate(current, documentPage)}>Läskopia (PDF)</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
                <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
                {current && (
                  <Button
                    variant="ghost" size="sm" className={cn(iconBtn, activity.open && 'bg-muted text-foreground')}
                    onClick={() => togglePanel('activity')} title="Activity — versions and the agreements drafted from it"
                    aria-label={activity.open ? 'Hide activity' : 'Show activity'} aria-pressed={activity.open}
                  >
                    <Activity className="h-4 w-4" />
                  </Button>
                )}
                <Button
                  variant="ghost" size="sm" className={cn(iconBtn, panel.open && 'bg-muted text-foreground')}
                  onClick={() => togglePanel('details')} title="Details — settings, products, attachments, tokens, Ask"
                  aria-label={panel.open ? 'Hide template details' : 'Show template details'} aria-pressed={panel.open}
                >
                  <PanelRight className="h-4 w-4" />
                </Button>
              </>
            ) : (
              <>
                <Button variant="ghost" size="sm" onClick={() => fileInputRef.current?.click()}>
                  <FileUp className="mr-1.5 h-3.5 w-3.5" /> Import
                </Button>
                <Button variant="ghost" size="sm" onClick={exportAll} disabled={templates.length === 0}>
                  <FileDown className="mr-1.5 h-3.5 w-3.5" /> Export
                </Button>
              </>
            )}
            <input ref={fileInputRef} type="file" accept="application/json,.json" className="hidden" onChange={onImportFile} />
          </div>
        </div>

        <div className="mt-4 flex items-start gap-6">
          {!listAsSheet && listOpen && (
            <ListColumn surface="contract-templates" label="Contract templates">{list}</ListColumn>
          )}
          <main className="min-w-0 flex-1">
            {hasRecord ? (
              <ReadingColumn width="document" as="article" className="space-y-6 pb-24">
                <header>
                  {/* One heading. A text that opens with its own `# heading` is titled by it — that is
                      what the customer reads; the template's name (the library's label) is then said
                      in the line below and edited under Settings. Otherwise the name is the heading,
                      the same in both modes, as on a wiki page: Edit makes it writable where it stands. */}
                  {leadsWithHeading ? null : editingText ? (
                    <Input
                      value={draft.name ?? ''}
                      onChange={(e) => set('name', e.target.value)}
                      className="h-auto border-none px-0 text-3xl font-semibold leading-tight tracking-tight shadow-none focus-visible:ring-0"
                      placeholder="Order — Internet services"
                      aria-label="Name"
                    />
                  ) : (
                    <h1 className="text-balance break-words text-3xl font-semibold leading-tight tracking-tight">{shownVersion ? shownVersion.name : draft.name}</h1>
                  )}
                  {/* ONE line: what it is, whether it is in use, when it changed. */}
                  <p className={cn('flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground', !leadsWithHeading && 'mt-2')}>
                    {leadsWithHeading && (
                      <>
                        <button type="button" className="font-medium text-foreground/80 hover:text-foreground" onClick={() => showPanel('details', 'settings')}>
                          {(shownVersion ? shownVersion.name : draft.name) || 'Untitled'}
                        </button>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <button type="button" className="hover:text-foreground" onClick={() => showPanel('details', 'settings')}>
                      {TYPE_LABELS[draft.contract_type ?? 'service']} · {(draft.language ?? '').toUpperCase()}
                    </button>
                    {draft.is_active === false && <><span aria-hidden="true">·</span><span>Inactive</span></>}
                    {draft.is_public && draft.is_active !== false && <><span aria-hidden="true">·</span><span>On the terms page</span></>}
                    {current && (
                      <>
                        <span aria-hidden="true">·</span>
                        <button type="button" className="hover:text-foreground" onClick={() => showPanel('activity', 'agreements')}>
                          {used ? `${used} agreement${used === 1 ? '' : 's'}` : 'Unused'}
                        </button>
                        <span aria-hidden="true">·</span>
                        <button type="button" className="hover:text-foreground" onClick={() => showPanel('activity', 'versions')}>
                          Updated {formatDate(current.updated_at)}
                        </button>
                      </>
                    )}
                    {dirty && <><span aria-hidden="true">·</span><span className="text-foreground">Unsaved changes</span></>}
                  </p>
                </header>

                {shownVersion && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-[13px]">
                    <span>
                      Version {shownVersion.version_no}, {formatDate(shownVersion.created_at)}
                      {shownVersion.changed_by_name ? ` by ${shownVersion.changed_by_name}` : ''}. The current text is the newest version.
                    </span>
                    <span className="flex gap-1">
                      <Button variant="ghost" size="sm" onClick={() => setReadingVersion(null)}>Back to current</Button>
                      <Button variant="ghost" size="sm" disabled={saveMut.isPending || dirty} onClick={restoreVersion}
                        title={dirty ? 'Save or discard your changes first' : undefined}>
                        Restore this version
                      </Button>
                    </span>
                  </div>
                )}

                {editingText && !shownVersion ? (
                  // The text is written where it is read (WikiSourceEditor): on the sheet it is
                  // printed on, in its type, and the page scrolls, not the field.
                  <section>
                    <DocumentSheet>
                    <WikiSourceEditor
                      ref={editorRef}
                      value={draft.body_markdown || ''}
                      onChange={(v) => set('body_markdown', v)}
                      className={READING_TEXT}
                      placeholder={'# Agreement\n\nBetween [You] and {{counterparty.name}}...'}
                    />
                    </DocumentSheet>
                    {unknownSections.length > 0 && (
                      <p className="mt-4 flex items-start gap-1 text-xs text-destructive" data-testid="template-unknown-products">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        No product is called {unknownSections.map((n) => `"${n}"`).join(', ')}. That part is never in an agreement.
                      </p>
                    )}
                    <div className="mt-16 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-4 text-xs text-muted-foreground">
                      <span>
                        Markdown. <button type="button" className="underline-offset-2 hover:underline" onClick={() => showPanel('details', 'tokens')}>Tokens</button>{' '}
                        are filled in when an agreement is drafted. <kbd>⌘S</kbd> save · <kbd>Esc</kbd> back to reading (your changes stay until you save or discard).
                      </span>
                      <TranslatePreviewButton text={draft.body_markdown || ''} />
                    </div>
                  </section>
                ) : body.trim() ? (
                  // The paper it is printed on (Settings → Documents): what is seen is what prints.
                  <DocumentSheet>
                  <div
                    ref={readRef}
                    data-template-body
                    onDoubleClick={shownVersion ? undefined : (e) => startEditing(e.target as HTMLElement)}
                    title={shownVersion ? undefined : 'Double-click to edit (or press E)'}
                    className={cn(
                      'prose dark:prose-invert max-w-none prose-headings:text-balance prose-headings:break-words',
                      'prose-h1:text-[1.6em] prose-h2:text-[1.3em] prose-h3:text-[1.1em]',
                      !shownVersion && 'cursor-text',
                      READING_TEXT,
                    )}
                  >
                    {/* data-source-line on every block: Edit lands on the paragraph you were at. */}
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      rehypePlugins={[rehypeSourceLines]}
                      components={{
                        // A note ({{!-- … --}}) is drawn dimmed: it is the template's, never the agreement's.
                        code: ({ children, ...rest }) => {
                          const note = noteText(String(children ?? ''));
                          return note === null
                            ? <code {...rest}>{children}</code>
                            : <span data-template-note className="rounded bg-muted/60 px-1.5 py-0.5 text-[0.85em] italic text-muted-foreground">{note}</span>;
                        },
                      }}
                    >{notesForPreview(body)}</ReactMarkdown>
                  </div>
                  </DocumentSheet>
                ) : (
                  <p className="text-[13px] text-muted-foreground">No text yet. Edit to write it.</p>
                )}
              </ReadingColumn>
            ) : id && !isLoading ? (
              <ReadingColumn className="pt-16 text-center text-sm text-muted-foreground">
                That contract template no longer exists — the link may point at a deleted template.
              </ReadingColumn>
            ) : (
              <ReadingColumn width="document" className="space-y-6 pt-8">
                <FileText className="h-8 w-8 text-muted-foreground" />
                <div className="space-y-2 text-[15px]">
                  <h1 className="text-2xl font-semibold tracking-tight">Contract templates</h1>
                  <p className="text-muted-foreground">
                    A template is an agreement's text. What the sale already knows is written as a token, such as{' '}
                    <code>{'{{counterparty.name}}'}</code>, and is filled in when an agreement is drafted. What the seller must
                    decide is written in [brackets]: the agreement is not sent while one is left.
                  </p>
                  <p className="text-muted-foreground">
                    Every save is a version. An agreement keeps the text it was drafted with, so a change here reaches only new
                    agreements. Agents read and write the same templates through <code>manage_contract_template</code>.
                  </p>
                </div>
                <p className="text-[13px] text-muted-foreground">
                  {templates.length} template{templates.length === 1 ? '' : 's'} · {templates.filter((t) => t.is_active).length} active ·{' '}
                  <Link to="/admin/contracts/templates/new" className="underline-offset-2 hover:underline">New template</Link>
                </p>
                {(listAsSheet || !listOpen) && <div className="border-t pt-4">{list}</div>}
              </ReadingColumn>
            )}
          </main>
          {current && (
            <SidePanel
              label="Template activity" title="Activity" sections={activitySections}
              active={activity.tab} onActiveChange={activity.setTab} open={activity.open} onOpenChange={activity.setOpen}
            />
          )}
          {hasRecord && (
            <SidePanel
              label="Template details" title="Details" sections={detailSections} ask={ask}
              active={panel.tab} onActiveChange={panel.setTab} open={panel.open} onOpenChange={panel.setOpen}
            />
          )}
        </div>

        {listAsSheet && (
          <Sheet open={mobileListOpen} onOpenChange={setMobileListOpen}>
            <SheetContent side="left" className="w-[85vw] max-w-xs overflow-y-auto">
              <SheetHeader className="sr-only">
                <SheetTitle>Contract templates</SheetTitle>
                <SheetDescription>Search and every template.</SheetDescription>
              </SheetHeader>
              <div className="mt-6">{list}</div>
            </SheetContent>
          </Sheet>
        )}

        {/* Import confirmation — the plan is shown BEFORE anything is written.
            Existing names are skipped, never overwritten. */}
        <Dialog open={!!importPlan} onOpenChange={(o) => !o && setImportPlan(null)}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Import templates</DialogTitle>
            </DialogHeader>
            <div className="max-h-[50vh] space-y-2 overflow-y-auto">
              {(importPlan ?? []).map((item) => (
                <div key={item.template.name} className="space-y-1 rounded-md border p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium">{item.template.name}</span>
                    <Badge variant={item.status === 'new' ? 'default' : 'outline'}>
                      {item.status === 'new' ? 'will import' : 'exists — skipped'}
                    </Badge>
                  </div>
                  {item.unknownTokens.length > 0 && (
                    <p className="flex items-start gap-1 text-xs text-amber-600 dark:text-amber-500">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        Uses tokens this instance will not fill:{' '}
                        <span className="font-mono">{item.unknownTokens.map((t) => `{{${t}}}`).join(', ')}</span>
                        {' '}— they would appear as literal text in agreements.
                      </span>
                    </p>
                  )}
                </div>
              ))}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setImportPlan(null)}>Cancel</Button>
              <Button
                onClick={() => importPlan && importMut.mutate(importPlan)}
                disabled={importMut.isPending || !(importPlan ?? []).some((i) => i.status === 'new')}
              >
                {importMut.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Import {(importPlan ?? []).filter((i) => i.status === 'new').length} new
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </AdminPageContainer>
    </AdminLayout>
  );
}
