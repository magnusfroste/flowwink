/**
 * Contracts Module — Unified Definition
 *
 * SCOPE NOTE (2026-04-20): Currently a "legal contract archive" — agreements with
 * counterparties, status flow, renewal alerts, linked documents (via documents
 * module + related_entity_type='contract').
 *
 * FUTURE SCOPE (planned, not implemented):
 *   - Recurring/subscription contracts that auto-generate invoices (Odoo-style sale.subscription)
 *   - MRR/ARR tracking + churn signals
 *   - "Convert quote → contract" flow when a deal closes
 *   - E-signature integration (DocuSign / Scrive)
 *
 * Documents are linked via the documents table:
 *   related_entity_type='contract', related_entity_id=<contract.id>
 * Use the `list_contract_documents` skill from MCP to enumerate them.
 */

import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import { z } from 'zod';
import { defineModule } from '@/lib/module-def';
import type { SkillSeed, AutomationSeed } from '@/lib/module-bootstrap';

const contractsInputSchema = z.object({
  action: z.enum(['create', 'update', 'list', 'get']),
  id: z.guid().optional(),
  title: z.string().optional(),
  counterparty_name: z.string().optional(),
  counterparty_email: z.string().email().optional(),
  contract_type: z.enum(['service', 'nda', 'employment', 'lease', 'other']).optional(),
  status: z.enum(['draft', 'pending_signature', 'active', 'expired', 'terminated']).optional(),
  start_date: z.string().optional(),
  end_date: z.string().optional(),
  value_cents: z.number().int().optional(),
  notes: z.string().optional(),
});

const contractsOutputSchema = z.object({
  success: z.boolean(),
  contract_id: z.string().optional(),
  message: z.string().optional(),
});

type ContractsInput = z.infer<typeof contractsInputSchema>;
type ContractsOutput = z.infer<typeof contractsOutputSchema>;

const CONTRACT_SKILLS: SkillSeed[] = [
  {
    name: 'manage_contract_obligation',
    description: 'Track contract milestones/obligations (description, due date, status pending/met/overdue, responsible). Use when: adding or updating what a contract commits either party to. NOT for: the contract document itself (manage_contract).',
    category: 'commerce',
    handler: 'rpc:manage_contract_obligation',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'manage_contract_obligation',
        description: 'List/create/update/delete contract obligations (contract_obligations). Setting status=met stamps met_at.',
        parameters: {
          type: 'object',
          required: ['action'],
          properties: {
            action: { type: 'string', enum: ['list', 'create', 'update', 'delete'] },
            obligation_id: { type: 'string', description: 'Required for update/delete' },
            contract_id: { type: 'string', description: 'Required for create; filters list' },
            description: { type: 'string', description: 'Required for create' },
            due_date: { type: 'string', format: 'date' },
            status: { type: 'string', enum: ['pending', 'met', 'overdue'] },
            responsible: { type: 'string' },
            notes: { type: 'string' },
          },
        },
      },
    },
  },
  {
    name: 'manage_contract',
    description: 'Create, list, get, update, or search contracts. Use when: admin wants to create an agreement, read one agreement, find a contract by counterparty, change status, or update terms. NOT for: invoicing (use manage_invoice), project management (use manage_project).',
    category: 'commerce',
    handler: 'db:contracts',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'manage_contract',
        description: 'CRUD for contracts and agreements (get reads one whole), and decide_renewal (renew | terminate | renegotiate — the recorded answer to a renewal window; a decided contract leaves the renewal radar). NOTE: action=create needs counterparty_name, unless it drafts from a template with quote_id or deal_id: then the customer\'s name and e-mail are the sale\'s.',
        parameters: {
          type: 'object',
          properties: {
            action: { type: 'string', enum: ['create', 'list', 'get', 'update', 'search', 'decide_renewal'], description: 'get = one agreement whole: its text, deal, quote, facts per line and billing.' },
            contract_id: { type: 'string', description: 'Required for action=get, update and decide_renewal' },
            decision: { type: 'string', enum: ['renew', 'terminate', 'renegotiate'], description: 'decide_renewal: what was decided for the coming renewal. Recorded on the contract; a decided contract leaves the renewal radar (contract_renewal_check, check_operations).' },
            decision_note: { type: 'string', description: 'decide_renewal: who decided and why (one line).' },
            template_id: { type: 'string', description: 'PREFERRED for action=create — UUID of a contract_templates row. Run list_contract_templates first to discover available templates. Renders tokens ({{counterparty.name}}, {{start_date}}, {{value}} etc) into a full agreement body automatically.' },
            title: { type: 'string', description: 'Optional override — defaults to "<template name> — <counterparty_name>" or "Contract — <counterparty_name>"' },
            contract_type: { type: 'string', enum: ['service', 'nda', 'employment', 'lease', 'other'], description: 'Ignored when template_id is set (template defines type).' },
            status: { type: 'string', enum: ['draft', 'pending_signature', 'active', 'expired', 'terminated'] },
            counterparty_name: { type: 'string', description: 'For action=create — leave it out when drafting from a template with quote_id or deal_id (the quote\'s company, else its person, is taken). Otherwise required: the party that enters the agreement: the COMPANY when the customer is one (the quote\'s company), never its contact person; a person only for a private customer. The org number and address in the text are the company\'s.' },
            counterparty_email: { type: 'string' },
            start_date: { type: 'string', description: 'YYYY-MM-DD. Defaults to today when using template_id.' },
            end_date: { type: 'string', description: 'YYYY-MM-DD' },
            renewal_type: { type: 'string', enum: ['none', 'auto', 'manual'] },
            renewal_notice_days: { type: 'number' },
            value_cents: { type: 'number' },
            currency: { type: 'string', description: 'ISO 4217. Defaults to the business currency (get_business_home)' },
            notes: { type: 'string', description: 'Short internal note / metadata. NOT the agreement text.' },
            body_markdown: { type: 'string', description: 'Only used when template_id is NOT provided AND no file_url. Must be >=200 chars of real agreement text — DB trigger rejects empty contracts.' },
            file_url: { type: 'string', description: 'Optional URL to an attached PDF/DOCX. Alternative to template_id and body_markdown.' },
            billing_enabled: { type: 'boolean', description: 'Recurring billing. Switched on by the first delivery (mark_service_delivered); set it yourself only for a contract without services, with billing_next_date.' },
            billing_amount_cents: { type: 'number', description: 'Amount to invoice each billing period (integer cents, excl. VAT). With quote_id, omit it: the quote\'s recurring fee and its interval are taken from the quote.' },
            billing_interval: { type: 'string', enum: ['week', 'month', 'quarter', 'year'], description: 'Billing period unit (with billing_interval_count).' },
            billing_interval_count: { type: 'number', description: 'Number of intervals per period, e.g. 3 with month = quarterly.' },
            billing_next_date: { type: 'string', description: 'YYYY-MM-DD of the next invoice; generate_contract_invoice bills when this is due.' },
            billing_due_in_days: { type: 'number', description: 'Payment terms in days for generated invoices (default 30).' },
            billing_tax_rate: { type: 'number', description: 'Tax rate as a fraction, e.g. 0.25.' },
            billing_reminders_enabled: { type: 'boolean', description: 'Payment reminders on this agreement\'s invoices, e-mailed by themselves every morning. Default true.' },
            billing_reminder_offsets: { type: 'array', items: { type: 'number' }, description: 'The reminder plan: days from the invoice\'s due date, negative = before it. Default [7, 14].' },
            quote_id: { type: 'string', description: 'On create: UUID of the accepted quote this contract follows. Carries the quoted lines into the pricing section ({{quote_lines}}) and links quote → contract. Without it a template renders the pricing placeholder.' },
            deal_id: { type: 'string', description: 'On create: UUID of the deal this agreement is drafted straight from, with no quote. The agreement takes a copy of the deal\'s lines: they are its price table ({{quote.lines}}), its recurring fee and interval, its services and the one-off fees on the first invoice; currency, value, term and the customer\'s company are the deal\'s. Refused when the deal has no lines. With quote_id, omit it: the quote\'s deal is found by itself.' },
            company_id: { type: 'string', description: 'On create from a template: UUID of the customer\'s company, when there is no quote_id or deal_id to find it by.' },
            line_facts: { type: 'object', description: 'On create from a template: what is known at the order of each agreed line, {"<line number>": {field key: value}} — the fields are the line product\'s delivery_fields with known_at "order". Added to what the deal\'s lines already carry (facts), checked by type, printed in the text ({{service.<key>}}) and the service starts with them. The answer\'s order_facts lists each such line with what is still missing. Never guess a value.' },
            org_number: { type: 'string', description: 'On create from a template: the customer\'s organisation number, as the person gave it. Written into the text and kept on the company where it had none. Never guess one.' },
            counterparty_address: { type: 'string', description: 'On create from a template: the customer\'s address on one line (street, postal code, city). Written into the text and kept on the company where it had none.' },
            search_query: { type: 'string', description: 'Free-text search in title/counterparty' },
          },
          required: ['action'],
        },
      },
    },
    instructions: 'Contracts track agreements with external parties. Status flow: draft → pending_signature → active → expired/terminated.\n\nFOR action=create: ALWAYS prefer template_id — run list_contract_templates first to find a matching template (NDA, Service, MSA, SOW). The template renders the full agreement body via tokens automatically. Only fall back to body_markdown (>=200 chars) or file_url when no template fits — never create contracts with empty or fabricated bodies. The DB rejects empty contracts.\n\nTHE CUSTOMER\'S ORG NUMBER AND ADDRESS: an agreement text usually prints both. The company\'s own are used when it has them. When it does not, ask the person and pass org_number and counterparty_address on create: they go into the text and are kept on the company, so they are asked for once. Never guess one. WHAT THE ORDER KNOWS PER LINE: a product\'s delivery_fields with known_at "order" (a hand-over point, a site) are asked for before the agreement: on the deal line (facts) or here (line_facts); the answer\'s `order_facts` names each such line and what is `missing`. The answer\'s `undecided` lists every value the text still leaves open in [brackets]; the agreement is not sent while there is one.\n\nRECURRING SERVICE from a quote (the recurring-value model): the dimension travels, never re-invent it. Pass quote_id and the agreement takes the quote\'s recurring per-period sum and its cadence by itself (a 10 000/month line stays month, NOT the annual figure); the answer\'s `billing` says what it took. STRAIGHT FROM A DEAL (no quote, the order is the offer): pass deal_id instead. The agreement takes a copy of the deal\'s lines (manage_deal line_items) — price table, recurring fee, services, the one-off fees on the first invoice — and what the customer signs is that copy: editing the deal afterwards does not change it. A deal without lines is refused: say what is sold on the deal first. Sent for signature moves the deal to Negotiation; signed wins it. With neither a quote nor a deal, set billing_amount_cents and billing_interval yourself. Set start_date + end_date from the binding term (end = start + term months) — create_subscription_from_contract reads these dates to compute the born service\'s commitment_months. value_cents = the TOTAL contract value (per-period × term + one-time items), not one period\'s total. Leave billing_enabled alone: seed WHAT to bill, and billing starts by itself when the first service is marked as delivered (mark_service_delivered). One-time items belong on the first invoice, and the platform puts the quote\'s there by itself: never in billing_amount_cents.\n\nDefault currency: SEK.',
  },
  {
    name: 'list_contract_templates',
    description: 'List available contract templates (NDA, Service, MSA, SOW, etc) before creating a contract. Use when: agent or admin needs to create a contract and wants to discover existing templates instead of writing from scratch. Returns template id, name, contract_type, language, and defaults. NOT for: viewing contract content (use get_contract_content) or listing actual contracts (use manage_contract action=list).',
    category: 'commerce',
    handler: 'db:contracts',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'list_contract_templates',
        description: 'Discover available contract templates. Filter by contract_type and/or language.',
        parameters: {
          type: 'object',
          properties: {
            contract_type: { type: 'string', enum: ['service', 'nda', 'employment', 'lease', 'other'] },
            language: { type: 'string', description: 'ISO 639-1, e.g. "sv" or "en"' },
          },
        },
      },
    },
    instructions: 'Returns active templates from contract_templates ordered by is_default DESC, contract_type, name. Pass the returned id as template_id to manage_contract action=create.',
  },
  {
    name: 'manage_contract_template',
    description: 'Author the organisation\'s own contract templates: get, create, update or archive the reusable agreement bodies that manage_contract renders into real contracts. IMPORTANT: load this skill\'s full instructions (read_skill / skill_read) BEFORE authoring — they carry the token list ({{counterparty.*}}, {{supplier.*}}, {{contract.number}}, dates/value, {{terms_url}}, {{quote.lines}}, …), the party-block pattern, the per-type checklists, and the process couplings a FlowWink template must honour. Any {{...}} outside the rendered set survives into the signed agreement as a defect; what a human must decide is written as [BRACKETS]. Use when: the business changes its terms, adds a product that needs its own agreement, or asks you to draft a new contract type. NOT for: creating a contract for a specific customer (manage_contract action=create with template_id), or reading the templates that exist (list_contract_templates).',
    category: 'commerce',
    handler: 'rpc:manage_contract_template',
    scope: 'internal',
    trust_level: 'notify',
    tool_definition: {
      type: 'function',
      function: {
        name: 'manage_contract_template',
        description: 'Get, create, update or archive a reusable contract template.',
        parameters: {
          type: 'object',
          properties: {
            action: { type: 'string', enum: ['get', 'create', 'update', 'archive'], description: 'archive deactivates the template; templates are never deleted because they are the provenance of every contract signed from them.' },
            template: { type: 'string', description: 'REQUIRED for get/update/archive — the template\'s exact name or its UUID. A unique name prefix also resolves; an ambiguous one errors with the candidates listed.' },
            name: { type: 'string', description: 'REQUIRED for create. On update, renames the template.' },
            description: { type: 'string', description: 'One line on when to use this template — this is what a salesperson reads in the picker.' },
            contract_type: { type: 'string', enum: ['service', 'nda', 'employment', 'lease', 'other'], description: 'Defaults to service on create.' },
            language: { type: 'string', description: 'ISO 639-1, the language body_markdown is written in. Defaults to the site language. The signing page, the mails and the price table follow it.' },
            body_markdown: { type: 'string', description: 'REQUIRED for create — the full agreement text in Markdown. On update, omit to leave unchanged; an empty string is rejected rather than blanking the template.' },
            currency: { type: 'string', description: 'ISO 4217. Defaults to the business currency (get_business_home)' },
            renewal_type: { type: 'string', enum: ['none', 'auto', 'manual'] },
            renewal_notice_days: { type: 'number', description: 'Default notice period in days (90 if omitted on create).' },
            value_cents: { type: 'number', description: 'Default contract value in integer cents.' },
            is_default: { type: 'boolean' },
            is_active: { type: 'boolean' },
            attached_templates: { type: 'array', items: { type: 'string' }, description: 'Names or ids of the templates that are part of EVERY agreement drafted from this one, in order, e.g. the general terms and the support guide. They are attached when the agreement is drafted, and it is not sent without them. Replaces the whole list; [] clears it; omit to leave it unchanged.' },
            products: { type: 'array', items: { type: 'string' }, description: 'Names or ids of the products this document belongs to, for a product specification and the like: an agreement on one of them is drafted with it attached, in the agreement\'s language where one exists. Replaces the whole list; [] clears it; omit to leave it unchanged.' },
            is_public: { type: 'boolean', description: 'true = customers read this document on the website\'s terms page (name and text; the description stays internal). Only for terms, product specifications and other documents agreements refer to — never an agreement template, and only when the person asked for it to be published. Refused while the text has undecided [brackets]. false = take it off the page.' },
          },
          required: ['action'],
        },
      },
    },
    instructions: 'THE CONTRACT AUTHORING GUIDE — FlowWink owns this framework; the INSTANCE owns the legal content.\n\nSTEP 0, GATHER INSTANCE CONTEXT FIRST (never author from a blank page):\n1. list_contract_templates — the existing templates ARE the house style; mirror their structure, numbering and voice.\n2. search_kb / search_wiki for the instance\'s contract policy, standard terms and legal notes.\n3. The supplier\'s own identity (name, org.nr, address, signatory) renders from company master data via {{supplier.*}} — NEVER hardcode it into a body.\nThe platform supplies structure and process; the instance\'s own documents supply clause content and jurisdiction specifics. Do not fabricate jurisdiction-specific legal text the instance\'s materials do not support — generic professional clauses plus [BRACKETS] beat invented law.\n\nRENDERED TOKENS (substituted at contract creation): {{counterparty.name}} {{counterparty.email}} {{counterparty.org_number}} {{counterparty.address}} {{counterparty.contact}} {{supplier.name}} {{supplier.org_number}} {{supplier.address}} {{supplier.phone}} {{supplier.email}} {{supplier.signatory}} {{contract.number}} {{today}} {{start_date}} {{end_date}} {{value}} {{currency}} {{title}} {{terms_url}} {{site_url}} {{quote.lines}} {{counterparty.phone}} {{supplier.contact}} {{supplier.contact_email}} (the seller who holds the deal) {{term}} ("36 months", from the agreement\'s dates) {{billing_interval}} ("Monthly"). ROW TOKENS: a text line that carries {{line.number}} {{line.name}} {{line.quantity}} {{line.one_time_fee}} {{line.recurring_fee}} is written once per agreed line, one that carries {{service.*}} (the same five) once per recurring line; a line\'s delivery field known at the order is {{service.<key>}} / {{line.<key>}} (the field\'s key, manage_product get → delivery_fields), and {{service.details}} prints all of them as "Label: value" — empty and required it prints [Label], which keeps the agreement from being sent until it is decided; a line whose product has no such field prints "–"; write the table row ONCE, with your own columns beside them, e.g. "| {{service.number}} | {{service.name}} | [Delivery date] |". What the sale knows is a token, never a [bracket]: nobody types it twice. PARTS THAT FOLLOW THE PRODUCTS: one order serves every product — put {{#product Dedicated Fiber, Managed Dedicated Fiber}} and {{/product}} on lines of their own around a part that only some products need (a route table, a model choice); it is in the agreement only when an agreed line is one of those products (by product name, case ignored), and its row tokens are those products\' lines with the numbers they carry everywhere else. {{^product Privat AI}} … {{/product}} is the opposite. create/update return unknown_products: a name no product has, whose part is never in an agreement. A product specification is ONE template per product and language, with products: [its product]; an agreement on that product is born with it attached, in the agreement\'s language where there is one — never list it in an order\'s attached_templates. Anything else in {{...}} ships literally — create returns unrendered_tokens; a non-empty list means fix the body and update before shipping. Use [BRACKETS] for what a human must decide (leasing counterparties, per-deal line specifics, choice of court). An appendix or a product specification references its parent as {{contract.number}} — the MAIN agreement\'s number (an appendix has none of its own): it is rendered with the agreement\'s own facts when it is attached, and the public terms page leaves out the line that names it. NOTES: {{!-- … --}} is a note for whoever edits the template next — why a clause is worded so, where a token\'s value comes from, what the seller decides in a bracket; on its own lines (they go with it, so a note between table rows keeps the table) or inside a line, over several lines. It never reaches the agreement, its documents or the terms page, and a token or [bracket] inside it is not read; an unclosed one is named in unrendered_tokens. Write one where a choice is not obvious from the text. {{…}} is always the platform\'s, [BRACKETS] always a person\'s; the older [HUVUDAVTALETS NUMMER] still works but is not written in new texts. An agreement is not sent for signature while it or an appendix still carries a {{token}} or a [bracket] — any bracket, "[36]" and "[x.x]" too; only a link, a checkbox and a footnote are not.\n\nPARTY BLOCK (open every template with it):\n**Avtalsnummer:** {{contract.number}} · **Upprättat:** {{today}}\n**Leverantör:** {{supplier.name}}, org.nr {{supplier.org_number}}, {{supplier.address}}\n**Kund:** {{counterparty.name}}, org.nr {{counterparty.org_number}} · {{counterparty.email}}\n\nPROCESS COUPLINGS (what makes it a FlowWink template rather than prose):\n- Price: when agreements are born from quotes, the price clause references {{quote.lines}} — the accepted quote\'s lines render as the agreed table. It is written in the TEMPLATE\'s language (set language), amounts excl. VAT, with per month / per year and any discount on the line, and one sum per cadence when one-off and recurring fees are mixed. Do not add a second price table for the same figures: an agreement with its own fee table uses the {{line.*}} row tokens INSTEAD of {{quote.lines}}. {{counterparty.contact}} is the customer\'s contact person (the contact with the agreement\'s e-mail address, else the quote\'s); it belongs in the party block, beside {{counterparty.name}}, which is the company. A recurring service states price PER PERIOD plus a binding term; the term becomes the contract\'s start/end dates and the born subscription\'s commitment (the agreement IS the order; delivery is a status).\n- Billing: the recurring fee is executed by contract billing (billing_amount/interval on the contract, CTR- invoice series) — write payment terms in the clause, not invoice mechanics.\n- Standard terms: shared terms live on the public terms page — link {{terms_url}}, never duplicate them per template. is_public: true puts a finished document on that page (the name is shown, so it carries the version, not "draft"). A published version that agreements refer to is never rewritten: create the next version beside it, publish that one, and take the old off the page only when no running agreement names it.\n- Obligations: commitments with deadlines (delivery day, SLA reviews, notice windows) are numbered discrete clauses so manage_contract_obligation can track each one.\n- Signing: close with the e-signature block — issued by {{supplier.signatory}}; the customer signs electronically via the public link (name, e-mail, time and IP are recorded).\n- Renewal: set renewal_type/renewal_notice_days METADATA to match the renewal clause — contract_renewal_check reads the metadata, not the prose.\n\nPER-TYPE CHECKLIST:\n- service: parties · background/scope · service description (own § or Bilaga 1) · price WITH cadence ({{quote.lines}} or explicit) · term + binding + renewal · delivery/acceptance · SLA/support reference · liability cap · termination · {{terms_url}} · signature block.\n- nda: parties · definition of confidential information · permitted use · exclusions · confidentiality duration (survives termination) · return/destruction · no licence granted · signature block. No billing metadata.\n- employment: parties · role and duties · start {{start_date}} · salary · working hours · vacation · notice periods · confidentiality/IP · collective-agreement reference as [BRACKETS] if any.\n- lease: parties · leased object (Bilaga) · term · fee with cadence · care/insurance/risk · return condition · ownership marking and retention rights.\n- appendix (bilaga): references its main agreement as {{contract.number}} · states its precedence vs the main agreement · covers exactly ONE concern (data processing, third-party acknowledgement, power of attorney).\n\nDOCUMENTS THAT ALWAYS FOLLOW: when the body says that the general terms, a support guide or another fixed document is part of the agreement, list it in attached_templates — every agreement from the template is then born with it, labelled with the document\'s own name. A new version of such a document: create it beside the old one, then set attached_templates to the new one; an attached template cannot be archived before that. What differs per customer (a product specification) is attached to the agreement itself.\n\nWHEN A BODY REFERENCES A BILAGA, ATTACH IT. A main agreement that says "enligt Bilaga 1" and defines a precedence order is incomplete until that appendix exists on the contract — the customer would sign a reference to nothing. Author the appendix as a template here, then attach it to the actual agreement with manage_contract_appendix (action=create, template=<this template>, label matching the body\'s wording). The counterparty sees appendices in full on the signing page and the signature covers their content.\n\nMECHANICS: create is idempotent on name — an existing name returns already_existed = true; use action=update to change a body. description = the one line a salesperson reads in the picker (when to use this template). Write the body as the finished agreement, not a form: numbered clauses, a signature block.',
  },
  {
    name: 'get_contract_template_mapping',
    description: 'Map a contract document onto the platform: every open [bracket] in a template (or in a document\'s text a customer sent), where it stands (section, a row written once per line, the products of its part), and the existing customer fields and product delivery fields its words name — plus every token, field and product the platform knows, and the five places a value can live (token, delivery field, customer field, template text, bracket) with the skill that writes each. Reads; writes nothing. Use when: a business brings its own order form, terms or guide and asks you to make it a FlowWink template; a template still has brackets and you are deciding what each one becomes; before proposing new delivery fields or customer fields. NOT for: writing the template (manage_contract_template), why one agreement cannot be sent (manage_contract send answers CONTRACT_NOT_READY with the list), or listing templates (list_contract_templates).',
    category: 'commerce',
    handler: 'rpc:contract_template_mapping',
    scope: 'internal',
    trust_level: 'auto',
    tool_definition: {
      type: 'function',
      function: {
        name: 'get_contract_template_mapping',
        description: 'Inventory of a contract document\'s open values with candidate fields, and the vocabulary to map them with.',
        parameters: {
          type: 'object',
          properties: {
            p_template_id: { type: 'string', description: 'The saved template\'s UUID (list_contract_templates). Give this or p_text.' },
            p_text: { type: 'string', description: 'A document\'s text in Markdown, e.g. extracted from the Word file a customer sent, before it is a template. Give this or p_template_id.' },
          },
        },
      },
    },
    instructions: 'THE CONFIGURATOR PLAYBOOK — turn a business\'s own document into configuration, never into hand-typed agreements.\n\n1. READ the source: the template (p_template_id) or the document\'s text (p_text; upload_document / extract-pdf-text first for a file). The answer\'s open_values is every [bracket] once, with occurrences, sections, per_line (it sits in a row written once per agreed line) and products (the {{#product}} part it is in).\n2. DECIDE each value\'s home, using homes[] and the evidence:\n   · token — the sale already knows it (vocabulary.tokens): write the token, never a bracket.\n   · candidates[] non-empty — an existing customer field or delivery field already names it: use its token. Prefer this to a new field.\n   · delivery_field — per_line is true, or it differs per delivered service (a site, a route, a date, a service level): propose a field on THOSE products (key in English snake_case, label in the site language, known_at order when the agreement needs it, required when the agreement must not go without it).\n   · customer_field — it is about the customer and the same in every agreement with them (an invoice address, a contact): propose an own field or making a standard one required.\n   · template_text — the same for every customer (a response time, a version, a notice period): ask the person who owns the terms for the value; never invent one.\n   · bracket — only what the seller decides per agreement and nothing else knows.\n3. PROPOSE before you write: one table — value, home, token, and for a new field its key, label, type and products — and say which values need the owner\'s answer. A person approves; configuration is the business\'s, not yours.\n4. WRITE what was approved, in this order: fields first (manage_product update delivery_fields; manage_site_settings update key customer_fields), then the template text with the tokens (manage_contract_template update), then run this skill again: open_values should be only the approved brackets, unknown_tokens and unknown_products empty.\n5. PROVE it: draft an agreement from a test deal (manage_contract create, nothing is sent) and read what the tokens became.\nWrite a {{!-- note --}} in the template where a choice is not obvious, so the next editor knows where a value comes from. Field labels are the site\'s language; keys and the template\'s structure are English ids.',
  },
  {
    name: 'contract_renewal_check',
    description: 'Check for contracts expiring soon and alert. Use when: autonomous heartbeat checks for renewal deadlines, or admin asks "which contracts are expiring soon?". NOT for: creating contracts (use manage_contract).',
    category: 'commerce',
    handler: 'db:contracts',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'contract_renewal_check',
        description: 'Find contracts expiring within a given number of days. Contracts with a recorded decision (manage_contract decide_renewal) are listed under `decided`, not as alarms.',
        parameters: {
          type: 'object',
          properties: {
            days_ahead: { type: 'number', description: 'Days to look ahead (default 30)' },
            include_auto_renew: { type: 'boolean', description: 'Include auto-renewing contracts' },
            include_decided: { type: 'boolean', description: 'Also put contracts with a recorded renewal decision in the urgency buckets (default false — they are listed under `decided`).' },
          },
        },
      },
    },
    instructions: 'Query active contracts where end_date is within the specified window. Group by urgency: critical (<7 days), warning (<30 days), notice (<90 days). For auto-renew contracts, check if renewal_notice_days has passed.',
  },
  {
    name: 'set_contract_line_facts',
    description: 'Fill in or change what a DRAFT agreement knows per line at the order — the fields its products define with known_at "order" (a hand-over point, a site, a model) — and write them into the agreement\'s text and its documents. Use when: a value is decided after the draft was made ("the hand-over point is ODF 3"), or manage_contract create answered order_facts with missing fields. NOT for: a sent or signed agreement (refused — give the service its details with set_service_delivery_facts), values known only at delivery such as an assigned IP (set_service_delivery_facts), defining the fields (manage_product delivery_fields).',
    category: 'commerce',
    handler: 'rpc:set_contract_line_facts',
    scope: 'internal',
    trust_level: 'notify',
    tool_definition: {
      type: 'function',
      risk: 'low',
      reversible: true,
      reversal: 'set_contract_line_facts with the earlier value, or an empty value to clear the field',
      function: {
        name: 'set_contract_line_facts',
        description: 'Merge order facts into a draft agreement\'s lines, by line number and field key; an empty value clears. Rewrites the texts that were not edited by hand.',
        parameters: {
          type: 'object',
          properties: {
            p_contract_id: { type: 'string', description: 'UUID of the draft agreement' },
            p_line_facts: { type: 'object', description: '{"<agreed line number>": {field key: value}}, e.g. {"1": {"handover_point": "ODF 3, rack 2"}}. contract_order_facts lists the lines and their fields.' },
          },
          required: ['p_contract_id', 'p_line_facts'],
        },
      },
    },
    instructions: 'Read contract_order_facts first: it lists each agreed line whose product has fields known at the order, with each field\'s key, label, type and value, and what is missing. Pass only values a person gave; never guess one. Each value is checked by its type (an IP address, a date, a choice from the options). The answer says which texts were rewritten (rewritten) and which were left as written because a person had edited them since the draft was made (left_as_written): write the values into those by hand where they show [Label]. The services born from the signed agreement start with the values.',
  },
  {
    name: 'contract_order_facts',
    description: 'Read what an agreement knows per line at the order: each line whose product has delivery fields known at the order, with each field\'s value and what is still missing. Use when: before sending an agreement for signature, after manage_contract create, or to see what to ask the customer for. NOT for: a service\'s delivery details (service_delivery_facts), the agreement\'s text (get_contract_content).',
    category: 'commerce',
    handler: 'rpc:contract_order_facts',
    scope: 'internal',
    trust_level: 'auto',
    tool_definition: {
      type: 'function',
      function: {
        name: 'contract_order_facts',
        description: 'The order facts of an agreement\'s lines: fields, values and what is missing.',
        parameters: {
          type: 'object',
          properties: {
            p_contract_id: { type: 'string', description: 'UUID of the agreement' },
          },
          required: ['p_contract_id'],
        },
      },
    },
  },
  {
    name: 'create_service_from_contract',
    description: 'Create the service (subscription, provider "contract") that a SIGNED, active contract should have — the repair door for a contract whose signing did not produce one. Use when: a signed contract is missing from the customer\'s services/portal; after the 2026-09 fix, for contracts signed while service creation was failing. NOT for: unsigned or terminated contracts (refused), creating a subscription without a contract (create_manual_subscription), billing (generate_contract_invoice bills; the service never invoices itself). Idempotent: one service per recurring line of the contract\'s quote, made once; a second call returns the existing ones.',
    category: 'commerce',
    handler: 'rpc:create_service_from_signed_contract',
    scope: 'internal',
    trust_level: 'notify',
    tool_definition: {
      type: 'function',
      function: {
        name: 'create_service_from_contract',
        description: 'Create the services a signed, active contract should have (idempotent, one per recurring line the agreement was signed with: the lines of its quote, or its own from a deal).',
        parameters: {
          type: 'object',
          properties: {
            p_contract_id: { type: 'string', description: 'UUID of the signed, active contract' },
          },
          required: ['p_contract_id'],
        },
      },
    },
    instructions: 'Signing a contract creates its services automatically: one per recurring line of the quote it came from, with that line\'s product, variant and price — or one for the whole contract when it has no quote, or bills another amount than several lines add up to. The answer lists them under services. This skill exists for the contract that has none. It refuses a contract that is not both signed and active. The service is provider "contract": the CONTRACT invoices it (generate_contract_invoice), the subscription billing run skips it — never switch it to provider "manual", that would give one service two invoicers. Creating the service emits the usual subscription events (portal invite, automations), so run it deliberately, one contract at a time.',
  },
  {
    name: 'generate_contract_invoice',
    description: 'Generate a customer invoice for a contract (the running CTR-YYYY-NNNNN series). Use when: a service/retainer agreement is due for billing (its recurring fee), after the contract is active. NOT for: subscriptions (generate_subscription_invoice), quotes (manage_quote convert_to_invoice), or ad-hoc invoices (manage_invoice).',
    category: 'commerce',
    handler: 'rpc:generate_contract_invoice',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'generate_contract_invoice',
        description: 'Bill a contract — creates an invoice from the contract value/schedule',
        parameters: {
          type: 'object',
          properties: {
            contract_id: { type: 'string', description: 'UUID of the active contract to bill' },
          },
          required: ['contract_id'],
        },
      },
    },
    instructions: 'Billing starts by itself when the first service of the contract is marked as delivered (mark_service_delivered), and the due invoices are then made every morning: run this only to invoice now. One line per delivered service, from its delivery day (part of a period by the day); a service awaiting delivery is not invoiced. The one-off fees of the quote are on the first invoice. Answers lines, total_cents and next_invoice_date. Refused before the next invoice date ("not due until") and when nothing is delivered. Numbered in the CTR- series. The customer is e-mailed the invoice by the automation "Agreement invoice to the customer": do not send it again yourself.',
  },
  {
    name: 'send_contract_invoice',
    description: 'E-mail the customer ONE invoice an agreement has made, with its PDF and the link to its page, in their language. Sent once per invoice: a second call answers skipped: "already_mailed" unless resend is true. Runs by itself on every agreement invoice (automation "Agreement invoice to the customer"). Use when: a customer says the agreement\'s invoice never arrived (resend: true); the automatic mail was refused and its cause is fixed. NOT for: making the invoice (generate_contract_invoice), issuing an invoice written by hand (manage_invoice send).',
    category: 'commerce',
    handler: 'edge:comms-send',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'send_contract_invoice',
        description: 'E-mail the customer one agreement invoice, once.',
        parameters: {
          type: 'object',
          properties: {
            invoice_id: { type: 'string', description: 'UUID of the invoice' },
            resend: { type: 'boolean', description: 'true = send it again although it was already mailed. Default false.' },
          },
          required: ['invoice_id'],
        },
      },
    },
    instructions: 'generate_contract_invoice answers invoice_id; manage_invoice list finds it too. A draft or cancelled invoice is skipped. Refused, with the cause in hint, when the invoice has no customer e-mail or the Public Site URL is not set. Without an e-mail provider the send is logged as simulated and reaches nobody (check_integrations tells). The stamp is invoices.emailed_at.',
  },
  {
    name: 'send_contract_invoice_reminders',
    description: 'E-mail the payment reminders that are due on agreement invoices: an invoice that was mailed, is unpaid, and has reached a day of its agreement\'s reminder plan (7 and 14 days after the due date unless the agreement says otherwise). One reminder per invoice and day in the plan, in the customer\'s language, with the PDF and the link. Runs by itself every morning (automation "Payment reminders on agreement invoices"). Use when: "send the payment reminders", "who is due a reminder" (dry_run), or the morning run was missed. NOT for: one invoice a person wants reminded now (the invoice page\'s Send reminder), invoices that belong to no agreement (send_dunning_reminders), or failed card payments on a subscription (dunning).',
    category: 'commerce',
    handler: 'edge:comms-send',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'send_contract_invoice_reminders',
        description: 'E-mail the payment reminders that are due on agreement invoices.',
        parameters: {
          type: 'object',
          properties: {
            dry_run: { type: 'boolean', description: 'true = answer which reminders are due and which are held back, and send nothing. Default false.' },
          },
        },
      },
    },
    instructions: 'Which invoice is due is the agreement\'s own plan: manage_contract billing_reminders_enabled (the switch) and billing_reminder_offsets (days from the due date; negative = before it). Rules the answer follows: only the newest day of the plan that has come is sent (never a burst); a day that passed more than three days ago is never sent in hindsight; nobody is reminded twice within two days, whoever sent the last one. The answer: reminders_sent, reminders_failed, results [{invoice_number, to, days_from_due, sent, error}], and held [{invoice_number, why}] — never_mailed (the customer was never e-mailed the invoice: send it first, send_contract_invoice) or no_email (give the agreement a counterparty e-mail). Refused, with the cause in hint, when the Public Site URL is not set. Without an e-mail provider the send is logged as simulated and reaches nobody (see check_integrations).',
  },
  {
    name: 'get_contract_content',
    description: 'Fetch the full markdown body of a contract for LLM consumption. Use when: external operator (ClawWink) or agent needs to read, summarize, or analyze the actual agreement text — not just metadata. Returns title, counterparty, status, value and the entire body_markdown. NOT for: listing contracts (use manage_contract action=list) or attached PDFs (use list_contract_documents).',
    category: 'commerce',
    handler: 'db:contracts',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'get_contract_content',
        description: 'Return contract metadata + full markdown body — LLM-friendly, no parsing required.',
        parameters: {
          type: 'object',
          properties: {
            contract_id: { type: 'string', description: 'UUID of the contract' },
          },
          required: ['contract_id'],
        },
      },
    },
    instructions: 'Query public.contracts by id. Return id, title, counterparty_name, counterparty_email, status, contract_type, value_cents, currency, start_date, end_date, signed_at, version and body_markdown. The body_markdown field is the source of truth for the agreement text — pass it directly to the LLM context, do not summarize unless asked.',
  },
  {
    name: 'search_contracts',
    description: 'Free-text search across contracts (title, counterparty, body content). Use when: admin or operator asks "find the contract with X", "which contracts mention the Y clause?", "search NDA with ACME". Uses pg_trgm for fuzzy matching. NOT for: filtering by status only (use manage_contract action=list with status).',
    category: 'commerce',
    handler: 'db:contracts',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'search_contracts',
        description: 'Trigram + ILIKE search across title, counterparty_name and body_markdown. Returns matching contracts with score.',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Search terms — fuzzy matching on title, counterparty and body content' },
            limit: { type: 'number', description: 'Max results (default 10)' },
            status: { type: 'string', enum: ['draft', 'pending_signature', 'active', 'expired', 'terminated'], description: 'Optional status filter' },
          },
          required: ['query'],
        },
      },
    },
    instructions: 'Use pg_trgm similarity + ILIKE on title, counterparty_name and body_markdown. Sort by similarity DESC. Return id, title, counterparty_name, status, snippet (first 200 chars of matching body section). For exact clause lookup, fall back to ILIKE on body_markdown.',
  },
  {
    name: 'send_contract_for_signature',
    description: 'Send a contract for signature: mark it pending_signature, issue the public signing link and E-MAIL it to the counterparty (counterparty_email) in the agreement\'s language — the answer says email_sent and, when nothing went out, why (email_error). Use when: admin or operator wants to send a finished contract to the counterparty for signing. Snapshots the current version, returns a /contract/:token URL the counterparty can visit to accept/reject without logging in. Refused while the agreement or an appendix still carries an unrendered {{token}} or an unresolved [BRACKET] — the error lists each one per part; fill them in and send again. An appendix the text names but nothing carries comes back as a warning. NOT for: creating contracts (use manage_contract) or signing on behalf of someone (signing must be done by the actual signer).',
    category: 'commerce',
    handler: 'db:contracts',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'send_contract_for_signature',
        description: 'Send a finished contract for signature: issue the signing link and e-mail it to the counterparty.',
        parameters: {
          type: 'object',
          properties: {
            contract_id: { type: 'string', description: 'UUID of the contract' },
            email: { type: 'boolean', description: 'false = issue the link without e-mailing the counterparty (you pass it on yourself). Default true.' },
          },
          required: ['contract_id'],
        },
      },
    },
    instructions: 'Verify contract.body_markdown is non-empty (refuse if blank — "write the agreement first"). Snapshot to contract_versions, generate accept_token if missing, set status=pending_signature, sent_at=now(). Return { url, token, version }. The URL pattern is {site_origin}/contract/{token}. SIGNING EVIDENCE: when the counterparty accepts or declines on the public page (typed name or drawn signature), contract-sign records signer, timestamp, IP, user-agent, optional signature_image, and a SHA-256 content_hash of the agreement body in contract_signatures; a printable signature certificate is available at {site_origin}/contract/{token}/certificate once the contract is active or terminated.',
  },
  {
    name: 'manage_contract_appendix',
    description: 'Manage the APPENDICES of one agreement — the numbered parts its own text references ("enligt Bilaga 1") and that the counterparty sees, and signs, on the public signing page. Two kinds in one numbered list: pass `template` to render an appendix contract_template into the agreement — its {{tokens}} filled from this agreement ({{contract.number}} is this agreement\'s number), or `file_url` to attach a spec/drawing/price list. The `label` must match what the agreement text says. Use when: an agreement body mentions a Bilaga, or you are asked to attach a data-processing agreement, service description or similar to a specific contract. NOT for: correspondence and the countersigned PDF filed against the contract (list_contract_documents / manage_document), and NOT for writing the reusable template itself (manage_contract_template).',
    category: 'commerce',
    handler: 'rpc:manage_contract_appendix',
    scope: 'internal',
    trust_level: 'notify',
    tool_definition: {
      type: 'function',
      function: {
        name: 'manage_contract_appendix',
        description: 'List, add, update or remove the appendices attached to one contract.',
        parameters: {
          type: 'object',
          properties: {
            action: { type: 'string', enum: ['list', 'create', 'update', 'delete'] },
            contract_id: { type: 'string', description: 'REQUIRED for list and create — UUID of the contract.' },
            appendix_id: { type: 'string', description: 'REQUIRED for update and delete.' },
            template: { type: 'string', description: 'Appendix template name or UUID — renders it into the agreement as a document appendix. Run list_contract_templates first.' },
            body_markdown: { type: 'string', description: 'Alternative to template: the appendix text written inline.' },
            file_url: { type: 'string', description: 'Alternative to template/body_markdown: attach a file (spec, drawing, price list).' },
            file_name: { type: 'string' },
            file_type: { type: 'string', description: 'MIME type of the attached file.' },
            label: { type: 'string', description: 'What the agreement text calls it, e.g. "Bilaga 1". Auto-numbered when omitted.' },
            title: { type: 'string', description: 'What the appendix is, e.g. "Tjänstebeskrivning".' },
            sort_order: { type: 'number', description: 'Position in the numbered list. Defaults to next.' },
          },
          required: ['action'],
          'x-action-required': {
            list: ['contract_id'],
            create: ['contract_id'],
            update: ['appendix_id'],
            delete: ['appendix_id'],
          },
        },
      },
    },
    instructions: 'Run action=list first: an agreement from a template may already carry the documents that template always attaches (general terms, support guide), under their own names — do not attach them twice. An appendix is PART of the agreement, not a file beside it: the body references it, it carries a precedence order, the customer reads it on the signing page, and the signature covers it (its content is folded into the signature\'s content hash and the frozen version snapshot).\n\nWORKFLOW for action=create: pass exactly ONE content source — `template` (preferred: run list_contract_templates first and pick the appendix template, e.g. a data-processing agreement or third-party acknowledgement), `body_markdown`, or `file_url`. Passing none is rejected.\n\nTHE LABEL IS THE JOIN. The agreement body says "enligt Bilaga 1"; the appendix must carry that exact wording or the customer cannot match the reference to the attachment. When the body mentions a Bilaga that does not exist yet, creating it is the fix — never edit the reference away.\n\nORDER MATTERS: appendices are numbered in creation order unless sort_order says otherwise, and the customer sees them in that order.\n\nAFTER SIGNING: do not edit or delete an appendix on a signed agreement. The signature hash covers the appendix content as it was; changing it makes the certificate fail verification. Add an amendment as a new appendix instead.',
  },

  {
    name: 'list_contract_documents',
    description: 'List archive documents FILED AGAINST a contract — correspondence, the countersigned PDF, supporting material. Use when: admin or agent asks "which documents are attached to contract X?", or wants to verify that a signed PDF is on file. NOT for: the agreement\'s own appendices, which are part of what the customer signs (manage_contract_appendix); NOT for uploading new documents (use manage_document with related_entity_type=contract).',
    category: 'commerce',
    handler: 'db:contracts',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'list_contract_documents',
        description: 'Return documents from the central archive that are linked to a contract via related_entity_type=contract.',
        parameters: {
          type: 'object',
          properties: {
            contract_id: { type: 'string', description: 'UUID of the contract' },
          },
          required: ['contract_id'],
        },
      },
    },
    instructions: 'Query public.documents WHERE related_entity_type=\'contract\' AND related_entity_id=<contract_id>. Return id, title, file_name, category, created_at. Files themselves live in the private "documents" storage bucket — generate a signed URL only on explicit request.',
  },

  {
    name: 'run_contract_billing',
    description: 'Invoice every active billing-enabled contract whose billing date has arrived. Use when: running the daily contract billing sweep — the Contract Billing automation calls this. Takes no arguments. NOT for: invoicing one contract (generate_contract_invoice); payment reminder emails, which the contract-billing-cron function still sends.',
    category: 'commerce',
    handler: 'rpc:run_contract_billing',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: { name: 'run_contract_billing', parameters: { type: 'object', properties: {} } },
    },
    instructions: 'Sweep RPC, capped at 500 contracts per run. Invoicing only — reminder emails keep running from the edge function because they render HTML templates. Idempotent: generate_contract_invoice rolls billing_next_date forward, so a second run the same day invoices nobody twice. A failing contract is reported in results[] without stopping the sweep.',
  },
];

const CONTRACT_AUTOMATIONS: AutomationSeed[] = [
  {
    name: 'Contract Renewal Alert',
    description: 'Every weekday at 08:00, FlowPilot checks for contracts expiring within 30 days and alerts the admin.',
    trigger_type: 'cron',
    trigger_config: { cron: '0 8 * * 1-5', expression: '0 8 * * 1-5' },
    skill_name: 'contract_renewal_check',
    skill_arguments: { days_ahead: 30 },
  },

  {
    name: 'Contract Billing',
    description: 'Every day at 06:30, invoice active contracts whose billing date has arrived.',
    trigger_type: 'cron',
    trigger_config: { cron: '30 6 * * *', expression: '30 6 * * *' },
    skill_name: 'run_contract_billing',
    skill_arguments: {},
  },
  {
    name: 'Agreement invoice to the customer',
    description: 'When an agreement makes an invoice (the morning billing, a person in the admin or an agent), e-mail it to the customer with its PDF and the link to its page. Once per invoice. Switch this off if invoices are sent from somewhere else.',
    trigger_type: 'event',
    trigger_config: { event: 'contract.invoiced' },
    skill_name: 'send_contract_invoice',
    skill_arguments: { invoice_id: '{{event.payload.invoice_id}}' },
  },
  {
    name: 'Payment reminders on agreement invoices',
    description: 'Every morning, e-mail a payment reminder for each agreement invoice that is unpaid and has reached a day of its agreement\'s reminder plan (7 and 14 days after the due date unless the agreement says otherwise). Once per invoice and day; never for a day that passed more than three days ago. The switch and the days are on each agreement, under Billing. Switch this off if reminders are sent from somewhere else.',
    trigger_type: 'cron',
    trigger_config: { cron: '15 7 * * *', expression: '15 7 * * *' },
    skill_name: 'send_contract_invoice_reminders',
    skill_arguments: {},
  },
];

export const contractsModule = defineModule<ContractsInput, ContractsOutput>({
  id: 'contracts',
  name: 'Contracts',
  version: '1.0.0',
  processes: ['quote-to-cash', 'hire-to-retire', 'sign-to-serve'],
  maturity: 'L3',
  description: 'Contract lifecycle management with renewal tracking and document storage',
  capabilities: ['data:write', 'data:read'],
  tier: 'standard',
  inputSchema: contractsInputSchema,
  outputSchema: contractsOutputSchema,

  skills: ['manage_contract', 'list_contract_templates', 'get_contract_template_mapping', 'contract_renewal_check', 'generate_contract_invoice', 'send_contract_invoice', 'send_contract_invoice_reminders', 'get_contract_content', 'search_contracts', 'send_contract_for_signature', 'list_contract_documents', 'run_contract_billing'],
  data: {
    tables: [
      'contract_signatures',
      'contract_versions',
      'contract_template_versions',
      'contract_documents',
      'contracts',
      'contract_templates',
      'employment_contracts',
      'employment_contract_templates',
    ],
  },
  skillSeeds: CONTRACT_SKILLS,
  automations: CONTRACT_AUTOMATIONS,

  async publish(input: ContractsInput): Promise<ContractsOutput> {
    const validated = contractsInputSchema.parse(input);

    if (validated.action === 'create') {
      if (!validated.counterparty_name) return { success: false, message: 'counterparty_name is required' };
      const { data, error } = await supabase
        .from('contracts')
        .insert({
          title: validated.title || `Contract — ${validated.counterparty_name}`,
          counterparty_name: validated.counterparty_name!,
          counterparty_email: validated.counterparty_email,
          contract_type: validated.contract_type || 'other',
          status: validated.status || 'draft',
          start_date: validated.start_date, end_date: validated.end_date,
          value_cents: validated.value_cents, notes: validated.notes,
        })
        .select('id')
        .single();
      if (error) { logger.error('[contracts] create failed', error); return { success: false, message: error.message }; }
      return { success: true, contract_id: data.id, message: 'Contract created' };
    }

    if (validated.action === 'list') {
      const { data, error } = await supabase.from('contracts').select('*').order('created_at', { ascending: false }).limit(50);
      if (error) return { success: false, message: error.message };
      return { success: true, message: `Found ${data.length} contracts` };
    }

    return { success: false, message: 'Unsupported action' };
  },
});
