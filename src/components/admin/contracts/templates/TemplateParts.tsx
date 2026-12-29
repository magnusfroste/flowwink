import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Copy, FileText, Languages, Loader2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAITextGeneration } from '@/hooks/useAITextGeneration';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { cn } from '@/lib/utils';
import { openBrackets, TOKEN_GROUPS } from '@/lib/contract-template-transfer';
import { useCustomerFields } from '@/hooks/useCustomerFields';
import { customerFieldToken } from '@/lib/customer-fields';
import {
  TYPE_LABELS,
  type ContractTemplate, type ContractType, type RenewalType, type TemplateAgreement, type TemplateVersion,
} from '@/hooks/useContractTemplates';

/*
 * The parts of the contract-template page (ContractTemplatesPage). Each one
 * lives in a panel section, so none draws a card or a title of its own — the
 * section names it (docs/contributing/admin-surfaces.md).
 */

type Draft = Partial<ContractTemplate>;
type SetField = <K extends keyof ContractTemplate>(k: K, v: ContractTemplate[K]) => void;

/** What the template is: description, language, type, currency, renewal, and the three switches. */
export function TemplateSettings({ t, set }: { t: Draft; set: SetField }) {
  const undecided = openBrackets(t.body_markdown || '');
  return (
    <div className="space-y-4 text-[13px]">
      <div className="space-y-1.5">
        <Label>Name</Label>
        <Input value={t.name || ''} onChange={(e) => set('name', e.target.value)} placeholder="Order — Internet services" />
        <p className="text-xs text-muted-foreground">The template's name in the library. The customer reads the text's own heading.</p>
      </div>
      <div className="space-y-1.5">
        <Label>Description</Label>
        <Textarea
          rows={2}
          value={t.description || ''}
          onChange={(e) => set('description', e.target.value)}
          placeholder="When to use this template"
        />
        <p className="text-xs text-muted-foreground">For your colleagues and agents. Never shown to a customer.</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Language</Label>
          <Select value={t.language || 'sv'} onValueChange={(v) => set('language', v)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="sv">Svenska (sv)</SelectItem>
              <SelectItem value="en">English (en)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Type</Label>
          <Select value={t.contract_type || 'service'} onValueChange={(v) => set('contract_type', v as ContractType)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {(Object.keys(TYPE_LABELS) as ContractType[]).map((k) => (
                <SelectItem key={k} value={k}>{TYPE_LABELS[k]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Currency</Label>
          <Input value={t.default_currency ?? ''} onChange={(e) => set('default_currency', e.target.value.toUpperCase())} />
        </div>
        <div className="space-y-1.5">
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
        <div className="space-y-1.5">
          <Label>Notice days</Label>
          <Input
            type="number"
            value={t.default_renewal_notice_days ?? 30}
            onChange={(e) => set('default_renewal_notice_days', Number(e.target.value))}
          />
        </div>
      </div>

      <label className="flex items-center justify-between gap-3">
        <span>
          <span className="block font-medium">Active</span>
          <span className="block text-xs text-muted-foreground">An inactive template is not offered when an agreement is drafted.</span>
        </span>
        <Switch checked={t.is_active !== false} onCheckedChange={(v) => set('is_active', v)} />
      </label>
      <label className="flex items-center justify-between gap-3">
        <span>
          <span className="block font-medium">Default for its type</span>
          <span className="block text-xs text-muted-foreground">Picked first for a new {TYPE_LABELS[t.contract_type ?? 'service'].toLowerCase()} agreement.</span>
        </span>
        <Switch checked={!!t.is_default} onCheckedChange={(v) => set('is_default', v)} />
      </label>
      <div className="space-y-1">
        <label className="flex items-center justify-between gap-3">
          <span>
            <span className="block font-medium">Show on the terms page</span>
            <span className="block text-xs text-muted-foreground">
              Anyone can read the name and the text on your website. For terms and product specifications, not for agreements.
            </span>
          </span>
          <Switch checked={!!t.is_public} onCheckedChange={(v) => set('is_public', v)} />
        </label>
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
  );
}

/** The products this document comes with. */
export function TemplateProducts({ t, set, products }: { t: Draft; set: SetField; products: { id: string; name: string }[] }) {
  const productIds = t.product_ids ?? [];
  const addable = products.filter((p) => !productIds.includes(p.id));
  return (
    <div className="space-y-2 text-[13px]">
      <p className="text-xs text-muted-foreground">
        For a product specification and the like: an agreement on one of these products is drafted with this document
        attached, in the agreement's language where there is one.
      </p>
      <PickedList
        ids={productIds}
        nameOf={(id) => products.find((p) => p.id === id)?.name ?? 'Deleted product'}
        removeLabel={(name) => `Not with ${name}`}
        onRemove={(id) => set('product_ids', productIds.filter((x) => x !== id))}
      />
      {addable.length > 0 && (
        <Select value="" onValueChange={(id) => set('product_ids', [...productIds, id])}>
          <SelectTrigger aria-label="Add a product"><SelectValue placeholder="Add a product…" /></SelectTrigger>
          <SelectContent>
            {addable.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}

/** The documents every agreement from this template carries. */
export function TemplateAttachments({ t, set, library }: { t: Draft; set: SetField; library: ContractTemplate[] }) {
  const attachedIds = t.attached_template_ids ?? [];
  const attachable = library.filter((x) => x.is_active && x.id !== t.id && !attachedIds.includes(x.id));
  return (
    <div className="space-y-2 text-[13px]">
      <p className="text-xs text-muted-foreground">
        Documents that are part of every agreement from this template, such as the general terms. They are attached when
        the agreement is drafted, and it cannot be sent without them.
      </p>
      <PickedList
        ids={attachedIds}
        nameOf={(id) => library.find((x) => x.id === id)?.name ?? 'Deleted template'}
        hrefOf={(id) => (library.some((x) => x.id === id) ? `/admin/contracts/templates/${id}` : undefined)}
        removeLabel={(name) => `Stop attaching ${name}`}
        onRemove={(id) => set('attached_template_ids', attachedIds.filter((x) => x !== id))}
      />
      {attachable.length > 0 && (
        <Select value="" onValueChange={(id) => set('attached_template_ids', [...attachedIds, id])}>
          <SelectTrigger aria-label="Add a document"><SelectValue placeholder="Add a document…" /></SelectTrigger>
          <SelectContent>
            {attachable.map((x) => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}

function PickedList({ ids, nameOf, hrefOf, removeLabel, onRemove }: {
  ids: string[];
  nameOf: (id: string) => string;
  hrefOf?: (id: string) => string | undefined;
  removeLabel: (name: string) => string;
  onRemove: (id: string) => void;
}) {
  if (ids.length === 0) return null;
  return (
    <ul className="space-y-1">
      {ids.map((id) => {
        const name = nameOf(id);
        const href = hrefOf?.(id);
        return (
          <li key={id} className="flex items-center gap-2 rounded-md border px-2 py-1">
            <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            {href
              ? <Link to={href} className="min-w-0 flex-1 truncate hover:underline">{name}</Link>
              : <span className="min-w-0 flex-1 truncate">{name}</span>}
            <Button
              type="button" size="icon" variant="ghost" className="h-7 w-7" aria-label={removeLabel(name)}
              onClick={() => onRemove(id)}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

/** The tokens the platform fills in, and how a part follows the products. */
export function TemplateTokens() {
  const { data: customerFields = [] } = useCustomerFields();
  return (
    <div className="space-y-3 text-xs text-muted-foreground" data-testid="template-tokens">
      <p>
        What the sale already knows is written as a token and filled in when an agreement is drafted. What the seller must
        decide is written in [brackets]: the agreement is not sent while one is left.
      </p>
      <dl className="space-y-2">
        {TOKEN_GROUPS.map((g) => (
          <div key={g.label}>
            <dt className="font-medium text-foreground">{g.label}</dt>
            {g.hint && <dd>{g.hint}</dd>}
            <dd className="flex flex-wrap gap-x-2 gap-y-1 pt-0.5">
              {g.tokens.map((token) => <code key={token}>{`{{${token}}}`}</code>)}
            </dd>
          </div>
        ))}
        {customerFields.length > 0 && (
          <div>
            <dt className="font-medium text-foreground">The customer&apos;s fields</dt>
            <dd>
              Set on each company (Companies → the company → Fields). The platform&apos;s and your own; an admin adds
              fields there. A required one left empty stays [its label].
            </dd>
            <dd className="flex flex-wrap gap-x-2 gap-y-1 pt-0.5">
              {customerFields.map((f) => <code key={f.key} title={f.label}>{customerFieldToken(f.key)}</code>)}
            </dd>
          </div>
        )}
      </dl>
      <p className="font-medium text-foreground">In an appendix or a product specification</p>
      <p>
        <code>{'{{contract.number}}'}</code> is the main agreement's number: an appendix has none of its own. On the terms
        page, where there is no agreement, the line that names it is left out.
      </p>
      <p className="font-medium text-foreground">Parts that follow the products</p>
      <p>
        Put <code>{'{{#product Product A, Product B}}'}</code> and <code>{'{{/product}}'}</code> on lines of their own
        around a part. It is in the agreement only when the deal has one of those products, and its rows are those
        products' lines. <code>{'{{^product Product C}}'}</code> does the opposite: only when the deal has none of them.
      </p>
      <p className="font-medium text-foreground">Notes for colleagues</p>
      <p>
        <code>{'{{!-- … --}}'}</code> is a note: why a clause is worded so, where a value comes from, what to decide. It
        may stand on its own lines or inside one, and run over several lines. It is never in the agreement, its
        documents or the terms page; here it is shown dimmed. A token or a [bracket] inside a note is not read.
      </p>
    </div>
  );
}

/** Every saved wording, newest first. Reading one shows it in the middle. */
export function TemplateVersions({ versions, reading, onRead }: {
  versions: TemplateVersion[];
  reading: number | null;
  onRead: (v: number | null) => void;
}) {
  const { formatDateTime } = usePlatformFormat();
  if (versions.length === 0) return <p className="text-[13px] text-muted-foreground">No versions yet.</p>;
  const newest = versions[0].version_no;
  return (
    <ul className="-mx-2 space-y-0.5">
      {versions.map((v) => {
        const current = (reading ?? newest) === v.version_no;
        return (
          <li key={v.id}>
            <button
              type="button"
              onClick={() => onRead(v.version_no === newest ? null : v.version_no)}
              aria-current={current ? 'true' : undefined}
              className={cn('block w-full rounded-md px-2 py-1.5 text-left transition-colors hover:bg-muted', current && 'bg-muted')}
            >
              <span className="block text-[13px]">
                Version {v.version_no}{v.version_no === newest ? ' · current' : ''}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {formatDateTime(v.created_at)} · {v.changed_by_name ?? 'the platform or an agent'}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** The agreements drafted from the template. Their own text is theirs: a change here never reaches them. */
export function TemplateAgreements({ agreements }: { agreements: TemplateAgreement[] }) {
  const { formatDate } = usePlatformFormat();
  if (agreements.length === 0) {
    return <p className="text-[13px] text-muted-foreground">No agreement has been drafted from this template yet.</p>;
  }
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">Each agreement keeps the text it was drafted with. A change here reaches only new ones.</p>
      <ul className="-mx-2 space-y-0.5">
        {agreements.map((a) => (
          <li key={a.id}>
            <Link to={`/admin/contracts/${a.id}`} className="block rounded-md px-2 py-1.5 transition-colors hover:bg-muted">
              <span className="block truncate text-[13px]">{a.counterparty_name || a.title}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {a.contract_number ? `${a.contract_number} · ` : ''}{a.status} · {formatDate(a.created_at)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ----------------------------------------------------------------------
// Translate preview — a pure utility (AI utility vs skill): chat-completion
// through useAITextGeneration. Read-only; it never overwrites the source.
// ----------------------------------------------------------------------
const TARGETS = ['Swedish', 'English', 'Norwegian', 'Danish', 'Finnish', 'German', 'French', 'Spanish', 'Italian', 'Dutch', 'Portuguese', 'Polish'];

export function TranslatePreviewButton({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState('Swedish');
  const [translated, setTranslated] = useState('');
  const { generate, isLoading } = useAITextGeneration();

  const run = async () => {
    if (!text || text.trim().length < 20) {
      toast.error('Add some text first');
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
      <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setOpen(true)}>
        <Languages className="mr-1.5 h-3.5 w-3.5" />
        Translate preview
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Translate preview</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              The same text in another language, generated on the fly. It never overwrites the template.
            </p>
            <div className="flex items-end gap-2">
              <div className="flex-1 space-y-1">
                <Label className="text-xs">Target language</Label>
                <Select value={language} onValueChange={setLanguage}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TARGETS.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <Button onClick={run} disabled={isLoading}>
                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Languages className="mr-2 h-4 w-4" />}
                Translate
              </Button>
            </div>
            {translated && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs">Translated preview ({language})</Label>
                  <Button variant="ghost" size="sm" onClick={copy}>
                    <Copy className="mr-1.5 h-3.5 w-3.5" /> Copy
                  </Button>
                </div>
                <Textarea rows={20} value={translated} readOnly className="font-mono text-xs" />
                <p className="text-xs text-muted-foreground">
                  Tokens like <code>{'{{counterparty.name}}'}</code> are kept and still filled in when an agreement is drafted.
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
