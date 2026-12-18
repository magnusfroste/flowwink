import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Pencil, Plus, Trash2, FileText, Languages, Copy, Loader2, Download, FileDown, FileUp, AlertTriangle, Search, Link2 } from 'lucide-react';
import {
  buildBundle, toTransferable, parseBundle, planImport, openBrackets, resolveAttachments, type ImportPlanItem,
  TOKEN_GROUPS,
  sectionProducts,
} from '@/lib/contract-template-transfer';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { logger } from '@/lib/logger';
import { useAITextGeneration } from '@/hooks/useAITextGeneration';
import { homeCurrency, businessToday } from '@/lib/platform-fallbacks';
import { liveFormat } from '@/lib/live-format';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';

type ContractType = 'service' | 'nda' | 'employment' | 'lease' | 'other';
type RenewalType = 'none' | 'auto' | 'manual';

interface ContractTemplate {
  id: string;
  name: string;
  description: string | null;
  contract_type: ContractType;
  language: string;
  body_markdown: string;
  default_currency: string;
  default_renewal_type: RenewalType;
  default_renewal_notice_days: number | null;
  default_value_cents: number | null;
  is_default: boolean;
  is_active: boolean;
  is_public: boolean;
  attached_template_ids: string[];
  product_ids: string[];
  updated_at: string;
}

const EMPTY: Partial<ContractTemplate> = {
  name: '',
  description: '',
  contract_type: 'service',
  language: 'en',
  body_markdown: '',
  // A getter: the business's currency when the form opens, not at import.
  get default_currency() { return homeCurrency(); },
  default_renewal_type: 'none',
  default_renewal_notice_days: 30,
  default_value_cents: 0,
  is_default: false,
  is_active: true,
  is_public: false,
  attached_template_ids: [],
  product_ids: [],
};

const TYPE_LABELS: Record<ContractType, string> = {
  service: 'Service',
  nda: 'NDA',
  employment: 'Employment',
  lease: 'Lease',
  other: 'Other',
};

export default function ContractTemplatesPage() {
  const { formatDateTime } = usePlatformFormat();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Partial<ContractTemplate> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importPlan, setImportPlan] = useState<ImportPlanItem[] | null>(null);

  // Library controls — a growing agreement library is only "one system" if it
  // stays findable. Search covers the body too: operators look for a clause,
  // not just a filename.
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [langFilter, setLangFilter] = useState<string>('all');
  const [activeOnly, setActiveOnly] = useState(false);


  // Export: the operator's templates as a portable, readable file. Data
  // sovereignty is a promise, not a feature — a self-hosting customer can
  // take their agreement library with them, or seed a second instance.
  const exportAll = () => {
    const bundle = buildBundle(
      templates.map((t) => toTransferable(
        t as unknown as Record<string, unknown>,
        (id) => templates.find((x) => x.id === id)?.name,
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
    e.target.value = ''; // same file can be re-picked after a fix
    if (!file) return;
    try {
      const bundle = parseBundle(await file.text());
      setImportPlan(planImport(bundle, templates.map((t) => t.name)));
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const importMut = useMutation({
    mutationFn: async (items: ImportPlanItem[]) => {
      // Collisions are skipped, never overwritten: an existing template may be
      // a version-frozen reference from signed agreements.
      const fresh = items.filter((i) => i.status === 'new').map((i) => i.template);
      if (fresh.length === 0) return { count: 0, missing: [] as string[] };
      const rows = fresh.map(({ attached_templates: _attached, ...t }) => ({ ...t, is_default: false }));
      const { error } = await supabase.from('contract_templates').insert(rows as never);
      if (error) throw error;
      if (!fresh.some((t) => t.attached_templates?.length)) return { count: rows.length, missing: [] as string[] };
      const { data: all, error: readError } = await supabase.from('contract_templates').select('id, name, is_active');
      if (readError) throw readError;
      const { updates, missing } = resolveAttachments(fresh, all ?? []);
      for (const { id, attached_template_ids } of updates) {
        const { error: attachError } = await supabase.from('contract_templates').update({ attached_template_ids }).eq('id', id);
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
  // Read view: legal source text must have reading as the default posture —
  // the edit dialog's raw-markdown textarea is one stray keystroke from
  // changing agreement wording.
  const [reading, setReading] = useState<ContractTemplate | null>(null);

  // Läskopia: the customer's lawyers get THE TEMPLATE, stamped as such.
  // The print window copies the sheet's already-rendered HTML — one renderer,
  // zero chance the exported copy differs from what the screen shows.
  const printTemplate = (t: ContractTemplate) => {
    const body = document.querySelector('[data-template-body]')?.innerHTML ?? '';
    const w = window.open('', '_blank', 'noopener,width=800,height=1000');
    if (!w) return;
    w.document.write(`<!doctype html><html><head><meta charset="utf-8">
      <title>${t.name} — läskopia</title>
      <style>
        body { font-family: Georgia, 'Times New Roman', serif; max-width: 44rem; margin: 2rem auto; padding: 0 1.5rem; color: #111; line-height: 1.55; }
        .stamp { border: 2px solid #111; padding: .6rem 1rem; font-family: system-ui, sans-serif; font-size: .8rem; font-weight: 600; letter-spacing: .03em; margin-bottom: 2rem; }
        .meta { font-family: system-ui, sans-serif; font-size: .75rem; color: #555; margin-top: 2.5rem; border-top: 1px solid #ccc; padding-top: .75rem; }
        h1 { font-size: 1.5rem; } h2 { font-size: 1.2rem; margin-top: 1.8em; } h3 { font-size: 1.05rem; }
        table { border-collapse: collapse; width: 100%; font-size: .85em; }
        th, td { border: 1px solid #bbb; padding: .35rem .5rem; text-align: left; }
        blockquote { border-left: 3px solid #999; margin-left: 0; padding-left: 1rem; color: #444; }
        code { background: #eee; padding: 0 .25em; }
      </style></head><body>
      <div class="stamp">TEMPLATE / READING COPY — THIS IS NOT AN AGREEMENT<br>
        <span style="font-weight:400">Placeholders like {{…}} and [BRACKETS] are filled in only when an agreement is drawn up from the template.</span>
      </div>
      ${body}
      <div class="meta">
        ${t.name} — last updated ${liveFormat().formatDateTime(t.updated_at, { hour: undefined, minute: undefined })} —
        reading copy rendered ${liveFormat().formatDateTime(new Date())} from the platform's live template.
      </div>
      </body></html>`);
    w.document.close();
    w.onload = () => w.print();
  };

  const { data: templates = [], isLoading } = useQuery({
    queryKey: ['contract-templates'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('contract_templates')
        .select('*')
        .order('contract_type', { ascending: true })
        .order('name', { ascending: true });
      if (error) throw error;
      return (data as ContractTemplate[]) || [];
    },
  });

  // What a document can come with, and what a section may name.
  const { data: products = [] } = useQuery({
    queryKey: ['contract-template-products'],
    queryFn: async () => {
      const { data, error } = await supabase.from('products').select('id, name').order('name');
      if (error) throw error;
      return (data ?? []) as { id: string; name: string }[];
    },
  });

  // Usage: a template nobody drafts from is either wrong or dead. Showing the
  // count makes retirement (is_active=false) an informed decision.
  const { data: usage = {} } = useQuery({
    queryKey: ['contract-template-usage'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('contracts')
        .select('template_id')
        .not('template_id', 'is', null);
      if (error) throw error;
      return (data as { template_id: string }[]).reduce<Record<string, number>>((acc, r) => {
        acc[r.template_id] = (acc[r.template_id] ?? 0) + 1;
        return acc;
      }, {});
    },
  });

  // Deep link: /admin/contracts/templates?template=<id> opens that template in the
  // read sheet (add &edit=1 for the editor). This is how a wiki page points at the
  // template it explains — one link, no copy of the text in the wiki, and the
  // reader lands on the live wording. The param is consumed so a refresh does not
  // reopen it, same as useOpenOnQueryParam.
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    const id = searchParams.get('template');
    if (!id || isLoading) return;
    const t = templates.find((x) => x.id === id);
    if (t) {
      if (searchParams.get('edit') === '1') setEditing(t);
      else setReading(t);
    } else {
      toast.error('That contract template no longer exists — the link may point at a deleted template');
    }
    const next = new URLSearchParams(searchParams);
    next.delete('template');
    next.delete('edit');
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, isLoading, templates]);

  const templateLink = (t: ContractTemplate) => `${window.location.origin}/admin/contracts/templates?template=${t.id}`;
  const copyTemplateLink = async (t: ContractTemplate) => {
    try {
      await navigator.clipboard.writeText(templateLink(t));
      toast.success('Link copied — paste it in a wiki page or a chat; it opens this template');
    } catch {
      toast.error('Could not copy — the link is ' + templateLink(t));
    }
  };



  const saveMut = useMutation({
    mutationFn: async (tpl: Partial<ContractTemplate>) => {
      const payload = {
        name: tpl.name,
        description: tpl.description || null,
        contract_type: tpl.contract_type,
        language: tpl.language,
        body_markdown: tpl.body_markdown,
        default_currency: tpl.default_currency,
        default_renewal_type: tpl.default_renewal_type,
        default_renewal_notice_days: tpl.default_renewal_notice_days,
        default_value_cents: tpl.default_value_cents,
        is_default: tpl.is_default,
        is_active: tpl.is_active,
        is_public: !!tpl.is_public,
        attached_template_ids: tpl.attached_template_ids ?? [],
        product_ids: tpl.product_ids ?? [],
      };
      if (tpl.id) {
        const { error } = await supabase.from('contract_templates').update(payload).eq('id', tpl.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('contract_templates').insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success('Template saved');
      qc.invalidateQueries({ queryKey: ['contract-templates'] });
      setEditing(null);
    },
    onError: (err) => {
      logger.error('[contract-templates] save failed', err);
      toast.error(`Save failed: ${(err as Error).message}`);
    },
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('contract_templates').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Template deleted');
      qc.invalidateQueries({ queryKey: ['contract-templates'] });
    },
    onError: (err) => toast.error(`Delete failed: ${(err as Error).message}`),
  });

  const languages = Array.from(new Set(templates.map((t) => t.language))).sort();

  const q = search.trim().toLowerCase();
  const filtered = templates.filter((t) => {
    if (typeFilter !== 'all' && t.contract_type !== typeFilter) return false;
    if (langFilter !== 'all' && t.language !== langFilter) return false;
    if (activeOnly && !t.is_active) return false;
    if (!q) return true;
    return (
      t.name.toLowerCase().includes(q) ||
      (t.description ?? '').toLowerCase().includes(q) ||
      t.body_markdown.toLowerCase().includes(q)
    );
  });

  const grouped = filtered.reduce<Record<string, ContractTemplate[]>>((acc, t) => {
    (acc[t.contract_type] ||= []).push(t);
    return acc;
  }, {});

  const hasFilters = !!q || typeFilter !== 'all' || langFilter !== 'all' || activeOnly;
  const activeCount = templates.filter((t) => t.is_active).length;


  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-4">
          <AdminPageHeader
            title="Contract Templates"
            description="Reusable contract bodies with tokens. Agents render these via list_contract_templates + manage_contract template_id."
          />
          <div className="flex gap-2">
            <Button variant="outline" onClick={exportAll} disabled={templates.length === 0}>
              <FileDown className="h-4 w-4 mr-2" /> Export
            </Button>
            <Button variant="outline" onClick={() => fileInputRef.current?.click()}>
              <FileUp className="h-4 w-4 mr-2" /> Import
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={onImportFile}
            />
            <Button onClick={() => setEditing({ ...EMPTY })}>
              <Plus className="h-4 w-4 mr-2" /> New template
            </Button>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">How templates work</CardTitle>
            <CardDescription>
              A template is the agreement's text. What the sale already knows is written as a token, such as{' '}
              <code>{'{{counterparty.name}}'}</code>, and is filled in when an agreement is drafted. What the seller
              must decide is written in [brackets]: the agreement is not sent while one is left. Open a template to
              see every token.
            </CardDescription>
          </CardHeader>
        </Card>

        {/* Library toolbar — the same shape as Modules and Integrations:
            search first, filters as narrow selects, a live result count. */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, description or clause text…"
              className="pl-9"
            />
          </div>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-full sm:w-[150px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              {(Object.keys(TYPE_LABELS) as ContractType[]).map((k) => (
                <SelectItem key={k} value={k}>{TYPE_LABELS[k]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={langFilter} onValueChange={setLangFilter}>
            <SelectTrigger className="w-full sm:w-[130px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All languages</SelectItem>
              {languages.map((l) => (
                <SelectItem key={l} value={l}>{l.toUpperCase()}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex items-center gap-2 shrink-0">
            <Switch id="active-only" checked={activeOnly} onCheckedChange={setActiveOnly} />
            <Label htmlFor="active-only" className="text-sm text-muted-foreground">Active only</Label>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {filtered.length} of {templates.length} template{templates.length === 1 ? '' : 's'}
            {' · '}{activeCount} active
          </span>
          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={() => { setSearch(''); setTypeFilter('all'); setLangFilter('all'); setActiveOnly(false); }}
            >
              Clear filters
            </Button>
          )}
        </div>

        {isLoading && <div className="text-sm text-muted-foreground">Loading…</div>}

        {Object.entries(grouped).map(([type, items]) => (
          <div key={type} className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              {TYPE_LABELS[type as ContractType] ?? type}
              <span className="ml-2 font-normal normal-case tracking-normal">({items.length})</span>
            </h2>
            <div className="grid gap-3 md:grid-cols-2">
              {items.map((t) => (
                <Card
                  key={t.id}
                  className={`transition-colors hover:border-primary/40 ${!t.is_active ? 'opacity-60' : ''}`}
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <CardTitle className="text-base flex items-center gap-2">
                          <FileText className="h-4 w-4 shrink-0" />
                          <button type="button" onClick={() => setReading(t)} className="hover:underline text-left truncate">
                            {t.name}
                          </button>
                        </CardTitle>
                        <div className="flex flex-wrap gap-1.5">
                          <Badge variant="outline" className="text-xs">{t.language.toUpperCase()}</Badge>
                          {t.is_default && <Badge className="text-xs">Default</Badge>}
                          {!t.is_active && <Badge variant="secondary" className="text-xs">Inactive</Badge>}
                          {t.is_public && t.is_active && <Badge className="text-xs">On the terms page</Badge>}
                          {(usage[t.id!] ?? 0) > 0 ? (
                            <Badge variant="secondary" className="text-xs">
                              {usage[t.id!]} contract{usage[t.id!] === 1 ? '' : 's'}
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-xs text-muted-foreground">Unused</Badge>
                          )}
                        </div>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <Button size="icon" variant="ghost" title="Copy link to this template" onClick={() => copyTemplateLink(t)}>
                          <Link2 className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => setEditing(t)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => confirm(`Delete "${t.name}"?`) && deleteMut.mutate(t.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    {t.description && (
                      <CardDescription className="text-xs">{t.description}</CardDescription>
                    )}
                  </CardHeader>
                  <CardContent className="text-xs text-muted-foreground space-y-1">
                    <div>{t.body_markdown.length} chars · {t.default_currency} · renewal: {t.default_renewal_type}</div>
                    {t.attached_template_ids?.length > 0 && (
                      <div>
                        Always attaches: {t.attached_template_ids.map((id) => templates.find((x) => x.id === id)?.name).filter(Boolean).join(', ')}
                      </div>
                    )}
                    {t.product_ids?.length > 0 && (
                      <div>Comes with: {t.product_ids.map((id) => products.find((p) => p.id === id)?.name).filter(Boolean).join(', ')}</div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        ))}

        {filtered.length === 0 && !isLoading && (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              {templates.length === 0
                ? 'No templates yet. Create one to give agents a starting point.'
                : 'No templates match these filters.'}
            </CardContent>
          </Card>
        )}

      </div>

      {editing && (
        <TemplateDialog
          library={templates}
          products={products}
          template={editing}
          onClose={() => setEditing(null)}
          onSave={(t) => saveMut.mutate(t)}
          saving={saveMut.isPending}
        />
      )}

      {/* Read view — the template rendered as the document it is. The läskopia
          export prints THE TEMPLATE, clearly stamped as not-an-agreement:
          unfilled {{tokens}} and [BRACKETS] are a feature here, they show the
          customer's lawyers exactly what is variable. */}
      <Sheet open={!!reading} onOpenChange={(o) => !o && setReading(null)}>
        <SheetContent className="w-full sm:max-w-2xl overflow-y-auto">
          {reading && (
            <>
              <SheetHeader>
                <div className="flex items-start justify-between gap-3 pr-8">
                  <SheetTitle className="text-left">{reading.name}</SheetTitle>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button variant="outline" size="sm" className="gap-1.5" onClick={() => printTemplate(reading)}>
                      <Download className="h-4 w-4" />
                      Läskopia (PDF)
                    </Button>
                    <Button variant="ghost" size="sm" title="Copy link to this template" onClick={() => copyTemplateLink(reading)}>
                      <Link2 className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => { setEditing(reading); setReading(null); }}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <Badge variant="outline" className="text-xs">{reading.contract_type}</Badge>
                  <Badge variant="outline" className="text-xs">{reading.language.toUpperCase()}</Badge>
                  <span className="text-xs text-muted-foreground self-center">
                    Updated {formatDateTime(reading.updated_at, { hour: undefined, minute: undefined })}
                  </span>
                </div>
              </SheetHeader>
              <article data-template-body className="prose prose-sm dark:prose-invert max-w-none mt-4 pb-8">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{reading.body_markdown}</ReactMarkdown>
              </article>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Import confirmation — the plan is shown BEFORE anything is written.
          Existing names are skipped, never overwritten: they may be
          version-frozen references from signed agreements. */}
      <Dialog open={!!importPlan} onOpenChange={(o) => !o && setImportPlan(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Import templates</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 max-h-[50vh] overflow-y-auto">
            {(importPlan ?? []).map((item) => (
              <div key={item.template.name} className="rounded-md border p-3 text-sm space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium truncate">{item.template.name}</span>
                  <Badge variant={item.status === 'new' ? 'default' : 'outline'}>
                    {item.status === 'new' ? 'will import' : 'exists — skipped'}
                  </Badge>
                </div>
                {item.unknownTokens.length > 0 && (
                  <p className="text-xs text-amber-600 dark:text-amber-500 flex items-start gap-1">
                    <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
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
              {importMut.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Import {(importPlan ?? []).filter((i) => i.status === 'new').length} new
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}

function TemplateDialog({
  template,
  library,
  products,
  onClose,
  onSave,
  saving,
}: {
  template: Partial<ContractTemplate>;
  library: ContractTemplate[];
  products: { id: string; name: string }[];
  onClose: () => void;
  onSave: (t: Partial<ContractTemplate>) => void;
  saving: boolean;
}) {
  const [t, setT] = useState(template);
  useEffect(() => setT(template), [template]);
  const set = <K extends keyof ContractTemplate>(k: K, v: ContractTemplate[K]) => setT((p) => ({ ...p, [k]: v }));
  const undecided = openBrackets(t.body_markdown || '');
  const attachedIds = t.attached_template_ids ?? [];
  const attachable = library.filter((x) => x.is_active && x.id !== t.id && !attachedIds.includes(x.id));
  const productIds = t.product_ids ?? [];
  const addable = products.filter((p) => !productIds.includes(p.id));
  const known = new Set(products.map((p) => p.name.trim().toLowerCase()));
  const unknownSections = products.length ? sectionProducts(t.body_markdown || '').filter((n) => !known.has(n.toLowerCase())) : [];

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t.id ? 'Edit template' : 'New contract template'}</DialogTitle>
        </DialogHeader>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Name *</Label>
            <Input value={t.name || ''} onChange={(e) => set('name', e.target.value)} placeholder="Mutual NDA (SV)" />
          </div>
          <div className="space-y-2">
            <Label>Language</Label>
            <Select value={t.language || 'sv'} onValueChange={(v) => set('language', v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="sv">Svenska (sv)</SelectItem>
                <SelectItem value="en">English (en)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2 md:col-span-2">
            <Label>Description</Label>
            <Input value={t.description || ''} onChange={(e) => set('description', e.target.value)} placeholder="When to use this template" />
          </div>

          <div className="space-y-2">
            <Label>Contract type</Label>
            <Select value={t.contract_type || 'service'} onValueChange={(v) => set('contract_type', v as ContractType)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="service">Service</SelectItem>
                <SelectItem value="nda">NDA</SelectItem>
                <SelectItem value="employment">Employment</SelectItem>
                <SelectItem value="lease">Lease</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Default currency</Label>
            <Input value={t.default_currency ?? ''} onChange={(e) => set('default_currency', e.target.value.toUpperCase())} />
          </div>

          <div className="space-y-2">
            <Label>Renewal</Label>
            <Select value={t.default_renewal_type || 'none'} onValueChange={(v) => set('default_renewal_type', v as RenewalType)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None</SelectItem>
                <SelectItem value="auto">Auto</SelectItem>
                <SelectItem value="manual">Manual</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Notice days</Label>
            <Input
              type="number"
              value={t.default_renewal_notice_days ?? 30}
              onChange={(e) => set('default_renewal_notice_days', Number(e.target.value))}
            />
          </div>

          <div className="md:col-span-2 space-y-2">
            <div className="flex items-center justify-between">
              <Label>Body (Markdown, with tokens)</Label>
              <TranslatePreviewButton text={t.body_markdown || ''} />
            </div>
            <Textarea
              rows={18}
              value={t.body_markdown || ''}
              onChange={(e) => set('body_markdown', e.target.value)}
              className="font-mono text-xs"
              placeholder="# Agreement&#10;&#10;Between [You] and {{counterparty.name}}..."
            />
            <details className="text-xs text-muted-foreground" data-testid="template-tokens">
              <summary className="cursor-pointer">Tokens the platform fills in</summary>
              <dl className="mt-2 space-y-2">
                {TOKEN_GROUPS.map((g) => (
                  <div key={g.label}>
                    <dt className="font-medium text-foreground">{g.label}</dt>
                    {g.hint && <dd>{g.hint}</dd>}
                    <dd className="flex flex-wrap gap-x-2 gap-y-1 pt-0.5">
                      {g.tokens.map((token) => <code key={token}>{`{{${token}}}`}</code>)}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 font-medium text-foreground">Parts that follow the products</p>
              <p>
                Put <code>{'{{#product Dedicated Fiber, Managed Dedicated Fiber}}'}</code> and <code>{'{{/product}}'}</code> on
                lines of their own around a part. It is in the agreement only when the deal has one of those products, and its
                rows are those products' lines. <code>{'{{^product Privat AI}}'}</code> does the opposite: only when the deal
                has none of them.
              </p>
            </details>
            {unknownSections.length > 0 && (
              <p className="text-xs text-destructive" data-testid="template-unknown-products">
                No product is called {unknownSections.map((n) => `"${n}"`).join(', ')}. That part is never in an agreement.
              </p>
            )}
          </div>

          <div className="space-y-2 md:col-span-2">
            <Label>Comes with these products</Label>
            <p className="text-xs text-muted-foreground">
              For a product specification and the like: an agreement on one of these products is drafted with this document
              attached, in the agreement's language where there is one.
            </p>
            {productIds.length > 0 && (
              <ul className="space-y-1">
                {productIds.map((id) => {
                  const name = products.find((p) => p.id === id)?.name ?? 'Deleted product';
                  return (
                    <li key={id} className="flex items-center gap-2 rounded-md border px-3 py-1 text-sm">
                      <span className="min-w-0 flex-1 truncate">{name}</span>
                      <Button
                        type="button" size="icon" variant="ghost" className="h-7 w-7" aria-label={`Not with ${name}`}
                        onClick={() => set('product_ids', productIds.filter((x) => x !== id))}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
            {addable.length > 0 && (
              <Select value="" onValueChange={(id) => set('product_ids', [...productIds, id])}>
                <SelectTrigger aria-label="Add a product"><SelectValue placeholder="Add a product…" /></SelectTrigger>
                <SelectContent>
                  {addable.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="space-y-2 md:col-span-2">
            <Label>Always attached</Label>
            <p className="text-xs text-muted-foreground">
              Documents that are part of every agreement from this template, such as the general terms. They are attached
              when the agreement is drafted, and it cannot be sent without them.
            </p>
            {attachedIds.length > 0 && (
              <ul className="space-y-1">
                {attachedIds.map((id) => {
                  const name = library.find((x) => x.id === id)?.name ?? 'Deleted template';
                  return (
                    <li key={id} className="flex items-center gap-2 rounded-md border px-3 py-1 text-sm">
                      <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate">{name}</span>
                      <Button
                        type="button" size="icon" variant="ghost" className="h-7 w-7" aria-label={`Stop attaching ${name}`}
                        onClick={() => set('attached_template_ids', attachedIds.filter((x) => x !== id))}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
            {attachable.length > 0 && (
              <Select value="" onValueChange={(id) => set('attached_template_ids', [...attachedIds, id])}>
                <SelectTrigger aria-label="Add a document"><SelectValue placeholder="Add a document…" /></SelectTrigger>
                <SelectContent>
                  {attachable.map((x) => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Switch checked={!!t.is_default} onCheckedChange={(v) => set('is_default', v)} />
            <Label className="cursor-pointer">Default for type</Label>
          </div>
          <div className="flex items-center gap-2">
            <Switch checked={t.is_active !== false} onCheckedChange={(v) => set('is_active', v)} />
            <Label className="cursor-pointer">Active</Label>
          </div>
          <div className="md:col-span-2 space-y-1">
            <div className="flex items-center gap-2">
              <Switch id="template-public" checked={!!t.is_public} onCheckedChange={(v) => set('is_public', v)} />
              <Label htmlFor="template-public" className="cursor-pointer">Show on the terms page</Label>
            </div>
            <p className="text-xs text-muted-foreground">
              Anyone can read the name and the text on your website. For terms and product specifications, not for agreements.
            </p>
            {t.is_public && t.is_active === false && (
              <p className="text-xs text-muted-foreground">Not shown while the template is inactive.</p>
            )}
            {t.is_public && undecided.length > 0 && (
              <p className="flex items-start gap-1 text-xs text-amber-600 dark:text-amber-500">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {undecided.length} undecided {undecided.length === 1 ? 'value' : 'values'} in the text, which visitors would see:{' '}
                  <span className="font-mono">{undecided.slice(0, 5).join(' ')}{undecided.length > 5 ? ' …' : ''}</span>
                </span>
              </p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            onClick={() => onSave(t)}
            disabled={saving || !t.name || !t.body_markdown || t.body_markdown.length < 50}
          >
            {saving ? 'Saving…' : 'Save template'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ----------------------------------------------------------------------
// Translate Preview — pure utility (per AI-Utility-vs-Skill).
// Calls chat-completion via useAITextGeneration. Read-only preview;
// the user can copy the translation but it never overwrites the source.
// This way the library stays English-only and any language is one click away.
// ----------------------------------------------------------------------
function TranslatePreviewButton({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState('Swedish');
  const [translated, setTranslated] = useState('');
  const { generate, isLoading } = useAITextGeneration();

  const run = async () => {
    if (!text || text.trim().length < 20) {
      toast.error('Add some body text first');
      return;
    }
    setTranslated('');
    const result = await generate({ text, action: 'translate', targetLanguage: language });
    if (result) setTranslated(result);
  };

  const copy = async () => {
    if (!translated) return;
    await navigator.clipboard.writeText(translated);
    toast.success('Copied translation');
  };

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Languages className="h-3.5 w-3.5 mr-1.5" />
        Translate preview
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Translate template preview</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Templates are stored in English. Use this to preview the same body in any language —
              the translation is generated on the fly and never overwrites the source.
            </p>
            <div className="flex gap-2 items-end">
              <div className="flex-1 space-y-1">
                <Label className="text-xs">Target language</Label>
                <Select value={language} onValueChange={setLanguage}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Swedish">Swedish</SelectItem>
                    <SelectItem value="Norwegian">Norwegian</SelectItem>
                    <SelectItem value="Danish">Danish</SelectItem>
                    <SelectItem value="Finnish">Finnish</SelectItem>
                    <SelectItem value="German">German</SelectItem>
                    <SelectItem value="French">French</SelectItem>
                    <SelectItem value="Spanish">Spanish</SelectItem>
                    <SelectItem value="Italian">Italian</SelectItem>
                    <SelectItem value="Dutch">Dutch</SelectItem>
                    <SelectItem value="Portuguese">Portuguese</SelectItem>
                    <SelectItem value="Polish">Polish</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button onClick={run} disabled={isLoading}>
                {isLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Languages className="h-4 w-4 mr-2" />}
                Translate
              </Button>
            </div>
            {translated && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs">Translated preview ({language})</Label>
                  <Button variant="ghost" size="sm" onClick={copy}>
                    <Copy className="h-3.5 w-3.5 mr-1.5" /> Copy
                  </Button>
                </div>
                <Textarea
                  rows={20}
                  value={translated}
                  readOnly
                  className="font-mono text-xs"
                />
                <p className="text-xs text-muted-foreground">
                  Tokens like <code>{'{{counterparty.name}}'}</code> are preserved and still rendered at contract creation.
                </p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
