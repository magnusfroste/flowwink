/**
 * Quotes Module — Full scope (versioning, e-sign, templates, approvals).
 *
 * Skill exposed to FlowPilot: manage_quote (read/list/create/update/send/snapshot/convert).
 * Approval is auto-evaluated via the approvals module before send.
 */

import { supabase } from '@/integrations/supabase/client';
import { z } from 'zod';
import { defineModule } from '@/lib/module-def';
import type { SkillSeed, AutomationSeed } from '@/lib/module-bootstrap';
import { effectiveCents, type DealLine } from '@/lib/recurring-value';

const quotesInputSchema = z.object({
  action: z.enum([
    'list',
    'get',
    'create',
    'update',
    'add_item',
    'send',
    'request_approval',
    'list_templates',
    'use_template',
    'convert_to_invoice',
  ]),
  id: z.guid().optional(),
  lead_id: z.guid().optional(),
  deal_id: z.guid().optional(),
  template_id: z.guid().optional(),
  title: z.string().optional(),
  intro_text: z.string().optional(),
  terms_text: z.string().optional(),
  notes: z.string().optional(),
  currency: z.string().optional(),
  valid_until: z.string().optional(),
  prepayment_pct: z.number().min(1).max(100).optional(),
  // add_item
  description: z.string().optional(),
  quantity: z.number().optional(),
  unit_price_cents: z.number().int().optional(),
  tax_rate_pct: z.number().optional(),
  discount_pct: z.number().min(0).max(100).optional(),
  product_id: z.guid().optional(),
  variant_id: z.guid().optional(),
  status: z.string().optional(),
});

const quotesOutputSchema = z.object({
  success: z.boolean(),
  quote_id: z.string().optional(),
  quote_number: z.string().optional(),
  public_url: z.string().optional(),
  message: z.string().optional(),
  error: z.string().optional(),
  data: z.unknown().optional(),
});

type QuotesInput = z.infer<typeof quotesInputSchema>;
type QuotesOutput = z.infer<typeof quotesOutputSchema>;

const QUOTES_SKILLS: SkillSeed[] = [
  {
    name: 'list_quote_revisions',
    description: 'Read-only: version history of a quote (revision number, reason, prev/new totals, delta). Use when: reviewing how a quote changed before acceptance. NOT for: creating quotes (manage_quote).',
    category: 'commerce',
    handler: 'rpc:list_quote_revisions',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'list_quote_revisions',
        description: 'List the revision history for a quote (quote_revisions), newest first.',
        parameters: {
          type: 'object',
          required: ['quote_id'],
          properties: {
            quote_id: { type: 'string', description: 'The quote id' },
          },
        },
      },
    },
  },
  {
    name: 'manage_quote',
    description:
      'Manage sales quotes end-to-end: list pending/sent quotes, create new from a lead or template, add line items, send for approval (if above threshold) and then to the customer with a public e-sign link, and convert an accepted quote into an invoice (convert_to_invoice) or into an order for fulfilment (convert_to_order — copies the accepted lines and tax exactly and links orders.quote_id; never rebuild an order by hand). Line items resolve against the product catalogue: an unknown product_id/product_name is an error, never a blank 0 kr line. update with items[] REPLACES all lines and validates them before deleting the old ones. Use when: creating a quote (an offer, a price proposal) for a customer or a lead; a deal needs formal quoting; an accepted quote should become an invoice or an order. NOT for: managing the underlying invoice (use manage_invoice) or the lead/deal itself.',
    category: 'commerce',
    handler: 'db:quotes',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'manage_quote',
        description:
          'Manage sales quotes end-to-end: list pending/sent quotes, create new from a lead or template, add line items, send for approval (if above threshold) and then to the customer with a public e-sign link, and convert an accepted quote into an invoice (convert_to_invoice) or into an order for fulfilment (convert_to_order — copies the accepted lines and tax exactly and links orders.quote_id; never rebuild an order by hand). Line items resolve against the product catalogue: an unknown product_id/product_name is an error, never a blank 0 kr line. update with items[] REPLACES all lines and validates them before deleting the old ones. Use when: creating a quote (an offer, a price proposal) for a customer or a lead; a deal needs formal quoting; an accepted quote should become an invoice or an order. NOT for: managing the underlying invoice (use manage_invoice) or the lead/deal itself.',
        parameters: {
          type: 'object',
          properties: {
            action: {
              type: 'string',
              enum: ['list', 'get', 'create', 'update', 'add_item', 'send', 'request_approval', 'list_templates', 'use_template', 'convert_to_invoice', 'convert_to_order'],
            },
            id: { type: 'string', description: 'Quote ID (uuid)' },
            lead_id: { type: 'string', description: 'Create: link the quote to a CRM lead. One of lead_id / deal_id / customer_email is required on create.' },
            deal_id: { type: 'string', description: 'Optional — link the quote to an existing CRM deal/opportunity (Deal → Quote)' },
            customer_name: { type: 'string', description: 'Create: customer display name for a standalone quote (no lead/deal)' },
            customer_email: { type: 'string', description: 'Create: customer email. Satisfies the create requirement without a lead/deal.' },
            email: { type: 'boolean', description: 'send only. Default true: the customer is e-mailed the quote with its accept link. false marks it sent and issues the link without mailing anyone.' },
            items: {
              type: 'array',
              description: 'Create/update: line items in one call — [{description, quantity, unit_price_cents, tax_rate_pct?, discount_pct?, product_id?, variant_id?}]. A line may instead reference the catalogue with product_id (preferred) or product_name, and the description and price are taken from the product; variant_id (manage_variant list) says which of the product\'s variants is sold and adds its price; a product that cannot be found is an ERROR, never a blank line. On UPDATE, items[] REPLACES every existing line — all lines are validated before any are deleted, so a bad line leaves the quote untouched. Alternative to calling add_item repeatedly. On create you may instead pass a single line via the flat description/quantity/unit_price_cents fields below.',
              items: { type: 'object' },
            },
            template_id: { type: 'string', description: 'Optional template to seed the quote with' },
            title: { type: 'string' },
            intro_text: { type: 'string' },
            terms_text: { type: 'string' },
            notes: { type: 'string' },
            currency: { type: 'string', description: 'Defaults to the business currency (get_business_home)' },
            valid_until: { type: 'string', description: 'YYYY-MM-DD' },
            default_term_months: { type: 'integer', description: 'Contract term in months for the recurring lines (36 = three years). The customer reads it on the quote, in the mail and in the signature. Set it whenever something is sold per month or year.' },
            prepayment_pct: {
              type: 'number',
              description:
                'Optional prepayment percentage (1-100) for the sign-and-pay flow: after the customer accepts online, "Pay now" charges only this share of the auto-created invoice as a deposit (invoice stays partially paid, balance open). Omit/null = Pay now charges the full amount. Settable on create and update.',
            },
            description: { type: 'string', description: 'For add_item' },
            product_id: { type: 'string', description: 'For add_item — the catalogue product; description and price are read from it when omitted' },
            variant_id: { type: 'string', description: 'For add_item — which of the product\'s variants is sold (manage_variant list). Its product is implied.' },
            quantity: { type: 'number', description: 'For add_item' },
            unit_price_cents: { type: 'number', description: 'For add_item' },
            tax_rate_pct: { type: 'number', description: 'For add_item — defaults to 25' },
            discount_pct: { type: 'number', description: 'For add_item — per-line discount percent (0-100), applied to the line before tax. Defaults to 0' },
            status: { type: 'string' },
          },
          required: ['action'],
        },
      },
    },
    instructions:
      'WHAT THE PRICE IS: a line whose product is sold per month or year is shown to the customer as "/ month" or "/ year", and sums are told per period and once; state the contract term with default_term_months. When you quote a figure, read price_split from get, and term_total for the whole contract term: total_cents adds a monthly and a one-time amount together. Workflow: 1) create with lead_id (and optionally deal_id to link to a CRM opportunity) → returns draft quote. 2) add_item one or more times. 3) request_approval puts the quote up for sign-off. With an approval CHAIN for quotes (manage_approval_chain, entity_type "quote") the request enters the chain and the answer says chain:true and chain_steps — decide each step with advance_approval_step({p_request_id, p_decision}); without a chain it is one request for the role the approval rule names, decided in /admin/approvals. The decision lands on the quote: approved OR rejected returns it to draft (ready to send, or ready to rework). 4) send generates the public accept_token and emails the customer the link (`email: false` issues the link without mailing; the answer says `email_sent`). THE TABLE ENFORCES THE RULE: when a chain or an approval rule applies to the amount, a send is refused until an APPROVED request COVERS the quote\'s current total — raising a quote after approval means asking again, lowering it back does not. The refusal names the next call. 5) convert_to_invoice once the customer accepts — or convert_to_order when the sale needs fulfilling first. LINE ITEMS: a line is either free text (description + unit_price_cents) or a catalogue reference (product_id, or product_name matched against products) whose description and price are read from the product; an unresolvable product raises an error instead of writing an empty 0 kr line. update with items[] replaces the whole set and validates every new line BEFORE removing the old ones, so a rejected line leaves the quote exactly as it was. CONVERT_TO_ORDER: copies each accepted line (unit price, quantity, product link) into order_items, stamps orders.quote_id, and carries the accepted total INCLUDING tax plus the effective tax rate on the order — send_invoice_for_order then reads that rate, so quote, order and invoice all state the same amount. It is idempotent (one order per quote) and refuses rejected/cancelled/expired quotes. Never rebuild an order by hand from the product catalogue: that is how a quote total loses its VAT on the way to the invoice. EXPIRY: the public signing endpoint (quote-sign) rejects acceptance after valid_until with HTTP 410 code=quote_expired — an expired quote can no longer be accepted online (declining still works). To revive an expired offer, update valid_until to a future date (or create a new version) and send again. EVIDENCE: on accept/decline the signer, timestamp, IP, user-agent, optional drawn signature image, and a SHA-256 content_hash of the quote body are stored in quote_signatures; a printable signature certificate is available at /quote/{accept_token}/certificate. SIGN-AND-PAY: accepting auto-creates a draft invoice, and the public quote page then offers "Pay now" (Stripe Checkout via the quote-pay edge function, resolved from the accept_token — no invoice id is ever taken from the client). Payment is confirmed by stripe-webhook through record_invoice_payment (partial-payment semantics: paid_amount_cents accumulates, status flips to paid only at full balance) and stamps quotes.paid_at. PREPAYMENT: set prepayment_pct (1-100, nullable) on create/update to charge only that share as a deposit — e.g. prepayment_pct=20 means the customer confirms with a 20% down payment and the invoice stays partially paid with the balance visible; NULL means Pay now charges the full amount. If Stripe is not configured on the instance, the page shows a graceful "payment not configured" notice and the invoice is handled manually — explain this to customers when relevant.',
  },
  {
    name: 'send_quote_expiry_reminders',
    description:
      'Scan sent quotes whose valid_until is within the next 48 hours or up to 3 days past (grace window) and email the customer a reminder, reusing the existing quote reminder email pipeline (send-quote-email). Skips quotes already reminded (expiry_reminder_sent_at set) or not in status=sent. Use when: running the periodic quote-expiry sweep (cron). NOT for: sending an ad-hoc reminder for a single quote (use the quote\'s Send Reminder action / manage_quote) or invoice dunning (use dunning-processor).',
    category: 'commerce',
    handler: 'edge:quote-expiry-reminders',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'send_quote_expiry_reminders',
        description: 'Send expiry reminder emails for quotes nearing or just past their valid_until date',
        parameters: {
          type: 'object',
          properties: {},
        },
      },
    },
    instructions:
      'Runs as a scheduled sweep, no arguments needed. Finds quotes with status=sent, valid_until within [now-3d, now+48h], and expiry_reminder_sent_at IS NULL. Sends one reminder email per quote via send-quote-email (reminder=true) and stamps expiry_reminder_sent_at so it is never sent twice. Scheduled via the "Quote Expiry Reminders" cron automation (every 6 hours) — see migration 20260703130500_quote-expiry-reminders.sql.',
  },

  {
    name: 'run_recurring_quotes',
    description: 'Generate the next quote for every recurring-quote schedule that is due. Use when: running the periodic recurring-quote sweep (the Recurring Quotes automation calls this daily). Takes no arguments — the RPC finds what is due. NOT for: creating a single quote (manage_quote).',
    category: 'commerce',
    handler: 'rpc:run_recurring_quotes',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'run_recurring_quotes',
        parameters: { type: 'object', properties: {} },
      },
    },
    instructions: 'Sweep RPC — idempotent per schedule: a quote already generated for the current period is skipped, so re-running is safe. Returns counts of what was generated.',
  },
  {
    name: 'manage_quote_template',
    description: 'Quote templates: a named starting point for a new quote — intro and terms text, default currency, how many days it is valid, and preset lines. Use when: setting up quoting for a business; adding, renaming or retiring a template; reading what a new quote starts from. NOT for: writing or sending a quote (manage_quote); contract templates (manage_contract_template).',
    category: 'commerce',
    handler: 'db:quote_templates',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'manage_quote_template',
        description: 'CRUD on quote_templates.',
        parameters: {
          type: 'object',
          properties: {
            action: { type: 'string', enum: ['list', 'get', 'create', 'update', 'delete'] },
            quote_template_id: { type: 'string', format: 'uuid', description: 'The row (get, update, delete).' },
            name: { type: 'string' },
            description: { type: 'string' },
            currency: { type: 'string', description: 'ISO 4217; defaults to the business currency.' },
            default_valid_days: { type: 'integer', description: 'Days a quote made from it is valid.' },
            intro_text: { type: 'string', description: 'Shown above the lines on the customer\'s page.' },
            terms_text: { type: 'string', description: 'The terms the customer accepts.' },
            items: { type: 'array', items: { type: 'object' }, description: 'Preset lines: [{description, quantity, unit_price_cents, tax_rate?, product_id?}].' },
            is_active: { type: 'boolean', description: 'false hides it from New Quote without deleting it.' },
          },
          required: ['action'],
          'x-action-required': { create: ['name'], update: ['quote_template_id'] },
        },
      },
    },
    instructions: 'A template is what New Quote starts from — retire one with is_active false rather than deleting it.',
  },
];

const QUOTES_AUTOMATIONS: AutomationSeed[] = [
  {
    name: 'Recurring Quotes',
    description: 'Every day at 06:00, generate the next quote for every recurring-quote schedule that is due.',
    trigger_type: 'cron',
    trigger_config: { cron: '0 6 * * *', expression: '0 6 * * *' },
    skill_name: 'run_recurring_quotes',
    skill_arguments: {},
  },
];

export const quotesModule = defineModule<QuotesInput, QuotesOutput>({
  id: 'quotes' as never, // 'quotes' may not yet be in ModulesSettings — treated as opt-in
  name: 'Quotes',
  version: '1.0.0',
  processes: ['quote-to-cash', 'sign-to-serve'],
  maturity: 'L3',
  description:
    'Sales quotes with line items, versioning, customer e-sign via public link, reusable templates, and approval workflow before sending high-value offers.',
  capabilities: ['data:read', 'data:write'],
  tier: 'standard',
  inputSchema: quotesInputSchema,
  outputSchema: quotesOutputSchema,
  skills: [ 'manage_quote_template','manage_quote', 'send_quote_expiry_reminders', 'run_recurring_quotes'],
  data: {
    tables: ['quote_items', 'quote_signatures', 'quote_versions', 'quotes', 'quote_templates'],
  },
  skillSeeds: QUOTES_SKILLS,
  automations: QUOTES_AUTOMATIONS,

  async publish(input: QuotesInput): Promise<QuotesOutput> {
    const v = quotesInputSchema.parse(input);

    if (v.action === 'list') {
      const { data, error } = await supabase
        .from('quotes')
        .select('id, quote_number, status, total_cents, currency, valid_until, created_at')
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) return { success: false, error: error.message };
      return { success: true, data, message: `${data.length} quotes` };
    }

    if (v.action === 'get') {
      if (!v.id) return { success: false, error: 'id required' };
      const { data, error } = await supabase.from('quotes').select('*').eq('id', v.id).single();
      if (error) return { success: false, error: error.message };
      return { success: true, quote_id: data.id, quote_number: data.quote_number, data };
    }

    if (v.action === 'list_templates') {
      const { data, error } = await supabase.from('quote_templates').select('*').eq('is_active', true);
      if (error) return { success: false, error: error.message };
      return { success: true, data, message: `${data.length} templates` };
    }

    if (v.action === 'create' || v.action === 'use_template') {
      if (!v.lead_id) return { success: false, error: 'lead_id required' };
      const { data: { user } } = await supabase.auth.getUser();
      let templateData: { intro_text?: string; terms_text?: string; currency?: string; items?: unknown[] } | null = null;
      if (v.action === 'use_template' && v.template_id) {
        const { data } = await supabase.from('quote_templates').select('*').eq('id', v.template_id).single();
        templateData = data as never;
      }
      const { data, error } = await supabase
        .from('quotes')
        .insert({
          lead_id: v.lead_id,
          deal_id: v.deal_id ?? null,
          title: v.title ?? null,
          intro_text: v.intro_text ?? templateData?.intro_text ?? null,
          terms_text: v.terms_text ?? templateData?.terms_text ?? null,
          notes: v.notes ?? null,
          currency: v.currency ?? templateData?.currency ?? undefined,
          valid_until: v.valid_until ?? null,
          prepayment_pct: v.prepayment_pct ?? null,
          template_id: v.template_id ?? null,
          line_items: [] as never,
          tax_rate: 0.25,
          created_by: user?.id ?? null,
        } as never)
        .select('id, quote_number')
        .single();
      if (error) return { success: false, error: error.message };

      // Seed items: prefer template items; otherwise derive from deal (product + value)
      let seededItems = false;
      if (templateData?.items && Array.isArray(templateData.items) && templateData.items.length > 0) {
        const rows = templateData.items.map((it, idx) => {
          const item = it as { description?: string; qty?: number; unit_price_cents?: number; unit?: string };
          return {
            quote_id: (data as { id: string }).id,
            position: idx,
            description: item.description ?? '',
            quantity: item.qty ?? 1,
            unit: item.unit ?? null,
            unit_price_cents: item.unit_price_cents ?? 0,
          };
        });
        // A denied insert answers 200 with 0 rows — count them, or the caller
        // is told the template was applied to an empty quote.
        const { data: itemRows, error: itemErr } = await supabase
          .from('quote_items')
          .insert(rows as never)
          .select('id');
        if (itemErr) {
          return { success: false, quote_id: data.id, quote_number: data.quote_number, error: `Draft quote ${data.quote_number} was created, but the template items could not be added: ${itemErr.message}` };
        }
        if (!itemRows?.length) {
          return { success: false, quote_id: data.id, quote_number: data.quote_number, error: `Draft quote ${data.quote_number} was created, but no template items were added — you may not have permission to write quote items.` };
        }
        seededItems = true;
      }

      if (!seededItems && v.deal_id) {
        const { data: deal } = await supabase
          .from('deals')
          .select('value_cents, line_items, term_months, notes')
          .eq('id', v.deal_id)
          .single();
        const dealLines = (Array.isArray(deal?.line_items) ? deal.line_items : []) as unknown as DealLine[];
        if (deal && dealLines.length > 0) {
          // The quote starts as the deal: every line with its period, at the
          // price agreed on the deal, and the contract term (2026-12-16). The
          // lines go where the admin keeps them — a line written by hand has a
          // period only there.
          const lines = dealLines.map((l) => ({ ...l, unit_price_locked: l.unit_price_cents > 0 }));
          const subtotal = lines.reduce((sum, l) => sum + effectiveCents(l), 0);
          const tax = Math.round(subtotal * 0.25);
          const { error: seedErr } = await supabase
            .from('quotes')
            .update({
              line_items: lines as never,
              default_term_months: deal.term_months ?? null,
              subtotal_cents: subtotal,
              tax_cents: tax,
              total_cents: subtotal + tax,
            } as never)
            .eq('id', (data as { id: string }).id);
          if (seedErr) {
            return { success: false, quote_id: data.id, quote_number: data.quote_number, error: `Draft quote ${data.quote_number} was created, but the deal's lines could not be added: ${seedErr.message}` };
          }
        } else if (deal && deal.value_cents > 0) {
          // A deal that is only an estimate: one line to rewrite, at the figure.
          const { data: dealItemRows, error: dealItemErr } = await supabase
            .from('quote_items')
            .insert({
              quote_id: (data as { id: string }).id,
              position: 0,
              description: deal.notes || 'Service',
              quantity: 1,
              unit_price_cents: deal.value_cents,
              tax_rate_pct: 25,
            } as never)
            .select('id');
          if (dealItemErr) {
            return { success: false, quote_id: data.id, quote_number: data.quote_number, error: `Draft quote ${data.quote_number} was created, but the deal line could not be added: ${dealItemErr.message}` };
          }
          if (!dealItemRows?.length) {
            return { success: false, quote_id: data.id, quote_number: data.quote_number, error: `Draft quote ${data.quote_number} was created, but the deal line was not added — you may not have permission to write quote items.` };
          }
        }
      }

      return { success: true, quote_id: data.id, quote_number: data.quote_number, message: 'Draft quote created' };
    }

    if (v.action === 'add_item') {
      if (!v.id || !v.description) return { success: false, error: 'id + description required' };
      const { data: addedRows, error } = await supabase
        .from('quote_items')
        .insert({
          quote_id: v.id,
          description: v.description,
          quantity: v.quantity ?? 1,
          unit_price_cents: v.unit_price_cents ?? 0,
          tax_rate_pct: v.tax_rate_pct ?? 25,
          discount_pct: v.discount_pct ?? 0,
          product_id: v.product_id ?? null,
          variant_id: v.variant_id ?? null,
        } as never)
        .select('id');
      if (error) return { success: false, error: error.message };
      if (!addedRows?.length) {
        return { success: false, quote_id: v.id, error: 'Nothing was added — you may not have permission to write quote items.' };
      }
      return { success: true, quote_id: v.id, message: 'Item added' };
    }

    if (v.action === 'request_approval') {
      if (!v.id) return { success: false, error: 'id required' };
      const { data: q } = await supabase.from('quotes').select('total_cents, currency, quote_number').eq('id', v.id).single();
      if (!q) return { success: false, error: 'Quote not found' };
      const { data: ruleData } = await supabase.rpc('evaluate_approval_required', {
        p_entity_type: 'quote',
        p_amount_cents: q.total_cents,
        p_currency: q.currency,
      });
      const rule = Array.isArray(ruleData) && ruleData.length > 0 ? ruleData[0] : null;
      if (!rule) return { success: true, message: 'No approval required — ready to send', quote_id: v.id };
      const { data: { user } } = await supabase.auth.getUser();
      const { data: req, error: reqErr } = await supabase
        .from('approval_requests')
        .insert({
          rule_id: rule.rule_id,
          entity_type: 'quote',
          entity_id: v.id,
          amount_cents: q.total_cents,
          currency: q.currency,
          required_role: rule.required_role,
          requested_by: user?.id ?? null,
          reason: `Quote ${q.quote_number} pending review`,
        } as never)
        .select('id')
        .single();
      if (reqErr) return { success: false, error: reqErr.message };
      // A denied update answers 200 with 0 rows — count them, or the quote stays
      // sendable while an approval request sits open against it.
      const { data: flipped, error: flipErr } = await supabase
        .from('quotes')
        .update({ status: 'pending_approval' as never, approval_request_id: (req as { id: string }).id } as never)
        .eq('id', v.id)
        .select('id');
      if (flipErr) {
        return { success: false, quote_id: v.id, error: `Approval request was created, but the quote could not be put on hold: ${flipErr.message}` };
      }
      if (!flipped?.length) {
        return { success: false, quote_id: v.id, error: 'Approval request was created, but the quote was not put on hold — you may not have permission to update it. Do not send this quote until it is resolved.' };
      }
      return { success: true, quote_id: v.id, message: `Approval requested (${rule.required_role})` };
    }

    if (v.action === 'send') {
      if (!v.id) return { success: false, error: 'id required' };
      const { data: q } = await supabase.from('quotes').select('*').eq('id', v.id).single();
      if (!q) return { success: false, error: 'Quote not found' };
      if ((q as { status: string }).status === 'pending_approval') {
        return { success: false, error: 'Quote pending approval' };
      }
      // Generate token if missing
      const existingToken = (q as { accept_token?: string }).accept_token;
      const token = existingToken || crypto.randomUUID().replace(/-/g, '');
      await supabase.from('quote_versions').insert({
        quote_id: v.id,
        version_number: ((q as { version?: number }).version ?? 0) + 1,
        snapshot: q as never,
        reason: 'sent_to_customer',
      } as never);
      // The accept_token lives in this row and nowhere else — a denied update
      // answers 200 with 0 rows and the public_url we hand back would be dead.
      const { data: sentRows, error } = await supabase
        .from('quotes')
        .update({
          status: 'sent' as never,
          sent_at: new Date().toISOString(),
          accept_token: token,
        } as never)
        .eq('id', v.id)
        .select('id');
      if (error) return { success: false, error: error.message };
      if (!sentRows?.length) {
        return { success: false, quote_id: v.id, error: 'Nothing was sent — the quote could not be marked as sent, so the public link would be dead. You may not have permission to update this quote.' };
      }
      return {
        success: true,
        quote_id: v.id,
        public_url: `/quote/${token}`,
        message: 'Quote sent — share the public URL with the customer',
      };
    }

    if (v.action === 'convert_to_invoice') {
      return { success: false, error: 'Use the UI Convert button — server-side conversion not yet exposed via skill' };
    }

    return { success: false, error: `Unknown action: ${v.action}` };
  },
});
