import { homeCurrency } from '@/lib/platform-fallbacks';
import { hasUnclosedNote, stripTemplateComments } from '@/lib/template-comments';
/**
 * Contract template import/export — templates as portable files.
 *
 * Why this exists: data sovereignty is the platform's selling point, and a
 * self-hosting operator must be able to take their agreement templates OUT in
 * a readable format — and move them between instances (author on one, import
 * on the fleet) without SQL access or an agent copying rows over MCP.
 *
 * The bundle is plain JSON with the authorable fields only. No ids, no
 * timestamps, no is_default: identity and defaults belong to the receiving
 * instance, not the file.
 */

export const BUNDLE_FORMAT = 'flowwink-contract-templates';
/** 2 (2026-12-15): `attached_templates`, the documents a template always brings. A version 1 file still imports. */
export const BUNDLE_VERSION = 2;

export interface TransferableTemplate {
  name: string;
  description: string | null;
  contract_type: string;
  language: string;
  body_markdown: string;
  default_currency: string;
  default_renewal_type: string;
  default_renewal_notice_days: number | null;
  default_value_cents: number | null;
  is_public: boolean;
  is_active: boolean;
  /** Names, never ids: the receiving instance finds its own rows by name. */
  attached_templates?: string[];
}

export interface TemplateBundle {
  format: typeof BUNDLE_FORMAT;
  version: number;
  exported_at: string;
  templates: TransferableTemplate[];
}

/**
 * The tokens the renderer fills. MUST match the allowlist in
 * `_contract_template_unrendered_tokens` (latest migration) — a guardrail
 * test compares this list against the migration file, so the two cannot
 * drift silently. An imported template using a token outside this list would
 * render it as literal {{text}} in a legal document.
 */
export const KNOWN_TOKENS = [
  'counterparty.name', 'counterparty.email', 'today', 'start_date', 'end_date',
  'value', 'currency', 'title', 'counterparty.org_number', 'counterparty.address',
  'counterparty.contact', 'counterparty.phone', 'contract.number', 'term', 'billing_interval',
  'supplier.name', 'supplier.org_number', 'supplier.address', 'supplier.phone',
  'supplier.email', 'supplier.signatory', 'supplier.contact', 'supplier.contact_email',
  'terms_url', 'site_url', 'quote.lines',
  'line.number', 'line.name', 'line.quantity', 'line.one_time_fee', 'line.recurring_fee', 'line.details',
  'service.number', 'service.name', 'service.quantity', 'service.one_time_fee', 'service.recurring_fee', 'service.details',
] as const;

type Token = (typeof KNOWN_TOKENS)[number];

/** The same tokens as a person writing a template looks for them. A guard holds that none is left out. */
export const TOKEN_GROUPS: { label: string; hint?: string; tokens: Token[] }[] = [
  { label: 'The customer', tokens: ['counterparty.name', 'counterparty.org_number', 'counterparty.address', 'counterparty.contact', 'counterparty.email', 'counterparty.phone'] },
  { label: 'Your business', hint: 'From Business Identity. The contact is the seller who holds the deal.',
    tokens: ['supplier.name', 'supplier.org_number', 'supplier.address', 'supplier.email', 'supplier.phone', 'supplier.signatory', 'supplier.contact', 'supplier.contact_email'] },
  { label: 'The agreement', tokens: ['contract.number', 'title', 'today', 'start_date', 'end_date', 'term', 'value', 'currency', 'billing_interval', 'terms_url', 'site_url'] },
  { label: 'A finished price table', hint: 'Every agreed line, with sums.', tokens: ['quote.lines'] },
  { label: 'Your own table, one row per agreed line',
    hint: 'Write the row once; it is repeated for each line. Details prints the line\'s order fields ("Label: value"); one field is {{line.<its key>}}, the key as the product names it.',
    tokens: ['line.number', 'line.name', 'line.quantity', 'line.one_time_fee', 'line.recurring_fee', 'line.details'] },
  { label: 'The same, for recurring services only', tokens: ['service.number', 'service.name', 'service.quantity', 'service.one_time_fee', 'service.recurring_fee', 'service.details'] },
];

export function buildBundle(templates: TransferableTemplate[]): TemplateBundle {
  return {
    format: BUNDLE_FORMAT,
    version: BUNDLE_VERSION,
    exported_at: new Date().toISOString(),
    templates,
  };
}

export function toTransferable(
  row: Record<string, unknown>,
  nameOf: (id: string) => string | undefined = () => undefined,
): TransferableTemplate {
  const attached = ((row.attached_template_ids as string[] | null) ?? [])
    .map(nameOf).filter((n): n is string => !!n);
  return {
    name: String(row.name ?? ''),
    description: (row.description as string) ?? null,
    contract_type: String(row.contract_type ?? 'service'),
    language: String(row.language ?? 'en'),
    body_markdown: String(row.body_markdown ?? ''),
    // A template without one takes the business's (String(undefined) wrote the
    // word "undefined" as the currency — introduced and fixed 2026-10-26).
    default_currency: String(row.default_currency ?? homeCurrency()),
    default_renewal_type: String(row.default_renewal_type ?? 'none'),
    default_renewal_notice_days: (row.default_renewal_notice_days as number) ?? null,
    default_value_cents: (row.default_value_cents as number) ?? null,
    is_public: Boolean(row.is_public),
    is_active: Boolean(row.is_active),
    ...(attached.length ? { attached_templates: attached } : {}),
  };
}

/**
 * What each imported template attaches, as this instance's ids. Run after the
 * insert: a template may attach one that came in the same file.
 */
export function resolveAttachments(
  imported: TransferableTemplate[],
  rows: { id: string; name: string; is_active: boolean }[],
): { updates: { id: string; attached_template_ids: string[] }[]; missing: string[] } {
  const key = (n: string) => n.trim().toLowerCase();
  const byName = new Map(rows.map((r) => [key(r.name), r]));
  const missing = new Set<string>();
  const updates = imported.flatMap((t) => {
    const self = byName.get(key(t.name));
    if (!self || !t.attached_templates?.length) return [];
    const ids = t.attached_templates.flatMap((n) => {
      const row = byName.get(key(n));
      if (row?.is_active) return [row.id];
      missing.add(n);
      return [];
    });
    return ids.length ? [{ id: self.id, attached_template_ids: ids }] : [];
  });
  return { updates, missing: [...missing] };
}

/** Parse and validate an uploaded bundle. Throws with a human message. */
export function parseBundle(raw: string): TemplateBundle {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new Error('Not valid JSON.');
  }
  const b = json as Partial<TemplateBundle>;
  if (b.format !== BUNDLE_FORMAT) {
    throw new Error(`Not a contract template bundle (format: ${String(b.format ?? 'unknown')}).`);
  }
  if (typeof b.version !== 'number' || b.version > BUNDLE_VERSION) {
    throw new Error(`Bundle version ${String(b.version)} is newer than this instance supports (${BUNDLE_VERSION}).`);
  }
  if (!Array.isArray(b.templates) || b.templates.length === 0) {
    throw new Error('Bundle contains no templates.');
  }
  for (const t of b.templates) {
    if (!t || typeof t !== 'object' || !String((t as TransferableTemplate).name ?? '').trim()) {
      throw new Error('A template in the bundle is missing a name.');
    }
    if (!String((t as TransferableTemplate).body_markdown ?? '').trim()) {
      throw new Error(`Template "${(t as TransferableTemplate).name}" has an empty body.`);
    }
  }
  return b as TemplateBundle;
}

/**
 * The undecided [brackets] of a text — what a customer would read as unfinished
 * on the terms page. The SQL twin is `_contract_template_open_brackets`: not a
 * markdown link, a checkbox, a footnote, or [HUVUDAVTALETS NUMMER].
 */
export function openBrackets(body: string): string[] {
  const found = stripTemplateComments(body ?? '').match(/\[[^\][\n]{1,160}\](?!\()/g) ?? [];
  return [...new Set(found)].filter((b) => !/^\[(\s|x|X|\^.*)\]$/.test(b) && b !== '[HUVUDAVTALETS NUMMER]');
}

/** Every {{token}} in the body that the renderer will NOT fill. */
export function unknownTokens(body: string): string[] {
  const seen = new Set<string>();
  const text = stripTemplateComments(body ?? '');
  for (const m of text.matchAll(/\{\{\s*([\w.-]+)\s*\}\}/g)) {
    if (!(KNOWN_TOKENS as readonly string[]).includes(m[1])) seen.add(m[1]);
  }
  if (hasUnclosedNote(text)) seen.add('!-- (a note that is never closed with --}})');
  return [...seen];
}

/**
 * The product names a template's sections ask for: {{#product A, B}} … {{/product}}
 * is in the agreement only when an agreed line is A or B, {{^product A}} only when
 * none is. The SQL twin is `_contract_section_products`.
 */
export function sectionProducts(body: string): string[] {
  const names = new Set<string>();
  for (const m of stripTemplateComments(body ?? '').matchAll(/\{\{\s*[#^]\s*product\s+([^}]*)\}\}/gi)) {
    for (const n of m[1].split(/\s*[,|]\s*/)) if (n.trim()) names.add(n.trim());
  }
  return [...names];
}

export type ImportStatus = 'new' | 'exists';

export interface ImportPlanItem {
  template: TransferableTemplate;
  status: ImportStatus;
  unknownTokens: string[];
}

/**
 * Plan an import against existing names. Collisions are SKIPPED, never
 * overwritten: existing templates may be version-frozen references from
 * signed agreements — an import must not be able to rewrite them.
 */
export function planImport(
  bundle: TemplateBundle,
  existingNames: string[],
): ImportPlanItem[] {
  const existing = new Set(existingNames.map((n) => n.trim().toLowerCase()));
  return bundle.templates.map((t) => ({
    template: t,
    status: existing.has(t.name.trim().toLowerCase()) ? 'exists' : 'new',
    unknownTokens: unknownTokens(t.body_markdown),
  }));
}
