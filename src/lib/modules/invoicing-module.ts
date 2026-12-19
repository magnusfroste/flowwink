/**
 * Invoicing Module — Unified Definition
 */

import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import { z } from 'zod';
import { defineModule } from '@/lib/module-def';
import type { SkillSeed, AutomationSeed } from '@/lib/module-bootstrap';
import { getActivePack } from '@/lib/locale-packs';

const invoicingInputSchema = z.object({
  action: z.enum(['create', 'update', 'list']),
  customer_email: z.string().email().optional(),
  customer_name: z.string().optional(),
  deal_id: z.guid().optional(),
  line_items: z.array(z.object({
    description: z.string(),
    qty: z.number().int().positive(),
    unit_price_cents: z.number().int(),
  })).optional(),
  invoice_id: z.guid().optional(),
  status: z.enum(['draft', 'sent', 'paid', 'cancelled']).optional(),
});

const invoicingOutputSchema = z.object({
  success: z.boolean(),
  invoice_id: z.string().optional(),
  message: z.string().optional(),
});

type InvoicingInput = z.infer<typeof invoicingInputSchema>;
type InvoicingOutput = z.infer<typeof invoicingOutputSchema>;

const INVOICING_SKILLS: SkillSeed[] = [
  {
    name: 'manage_invoice',
    description: 'Create, update, list, or send invoices. Use when: user wants to create an invoice, change status (draft→sent→paid), update line items, or look up invoice details. NOT for: quotes (use manage_quote), accounting entries (use manage_journal_entry), timesheets (use log_time).',
    category: 'commerce',
    handler: 'db:invoices',
    scope: 'internal',
    tool_definition: {
      "risk":"medium", "reversible":true, "reversal":"create_credit_note, or cancel a draft",
      type: 'function',
      function: {
        name: 'manage_invoice',
        description: 'CRUD for invoices with status lifecycle management',
        parameters: {
          type: 'object',
          properties: {
            action: { type: 'string', enum: ['create', 'list', 'get', 'update', 'send', 'mark_paid', 'cancel'] },
            invoice_id: { type: 'string' },
            lead_id: { type: 'string' },
            deal_id: { type: 'string' },
            project_id: { type: 'string' },
            line_items: { type: 'array', items: { type: 'object', properties: { description: { type: 'string' }, qty: { type: 'number' }, unit_price_cents: { type: 'number' } } } },
            tax_rate: { type: 'number', description: 'Decimal e.g. 0.25 for 25%' },
            currency: { type: 'string', description: `ISO currency code, default ${getActivePack().currency.code}` },
            due_date: { type: 'string', description: 'YYYY-MM-DD' },
            payment_terms: { type: 'string' },
            company_id: { type: 'string', format: 'uuid', description: 'The company the invoice goes to (manage_company). Needed for an e-invoice (UBL/Peppol): the buyer\'s org number and address come from it.' },
            buyer_reference: { type: 'string', description: "'Er referens' — the buyer's own reference (EN 16931 BT-10). Peppol requires it; without it export_invoice_ubl reports PEPPOL-EN16931-R003 and send_einvoice refuses." },
            notes: { type: 'string' },
            status_filter: { type: 'string', enum: ['draft', 'sent', 'paid', 'overdue', 'cancelled'] },
            email: { type: 'boolean', description: 'send only. Default true: the customer is e-mailed the invoice (PDF attached, link to the invoice page). false issues the invoice without mailing anyone.' },
          },
          required: ['action'],
        },
      },
    },
    instructions: `Invoice lifecycle: draft → sent → paid (or cancelled).
CREATE: line_items MUST use the field names \`qty\` and \`unit_price_cents\` — NOT quantity/unit_price. unit_price_cents is integer cents (15000 = 150.00 kr). subtotal_cents/tax_cents/total_cents are computed automatically from line_items × tax_rate — do NOT pass them yourself. tax_rate is a decimal (0.25 = 25%). The INV-YYYY-NNNNN number is auto-generated. Returns invoice_id + total_cents.
SEND: issues the invoice (draft → sent) AND e-mails the customer the invoice with its PDF and the link to its page. Read the answer: \`email_sent: true\` + \`emailed_to\`, or \`email_sent: false\` + \`email_error\` saying why (no customer_email, no Public Site URL, the provider) — then the invoice is issued but the customer has NOT been told; fix the cause and send again, or pass \`url\` on yourself. \`email: false\` issues without mailing. Sending again mails again.
UPDATE: pass invoice_id + only the fields to change; totals recompute automatically when line_items or tax_rate change.
To RECORD A PAYMENT use record_invoice_payment (not update/mark_paid — mark_paid only flips status, it does not register a paid amount). To credit/refund use create_credit_note.
Locale-specific: ${getActivePack().ai_instructions.invoicing}`,
  },
  {
    name: 'invoice_from_timesheets',
    description: 'Generate invoice draft from billable time entries. Use when: user wants to invoice a client for logged hours, "fakturera timmar", "invoice project X for last month". NOT for: manual invoices (use manage_invoice), logging time (use log_time). Requires one of: project_id or project_name.',
    category: 'commerce',
    handler: 'internal:invoice_from_timesheets',
    scope: 'internal',
    tool_definition: {
      "risk":"medium", "reversible":true, "reversal":"cancel the draft invoice",
      type: 'function',
      function: {
        name: 'invoice_from_timesheets',
        description: 'Create invoice draft from billable time entries for a project/period',
        parameters: {
          type: 'object',
          properties: {
            project_id: { type: 'string' },
            project_name: { type: 'string' },
            period: { type: 'string', enum: ['this_month', 'last_month', 'custom'] },
            start_date: { type: 'string' },
            end_date: { type: 'string' },
            group_by: { type: 'string', enum: ['entry', 'user', 'week'] },
            tax_rate: { type: 'number', description: 'VAT rate for the invoice, as a fraction (0.25, 0.06) or a percent (25, 6). Omit for the instance default.' },
            due_days: { type: 'number' },
          },
          // project_id OR project_name — the handler resolves a matching name, so
          // marking project_id required made a name-only call look invalid.
          required: [],
        },
      },
    },
    instructions: 'Aggregate billable hours from time_entries for the given project and period. Each entry becomes a line item with hours × project hourly rate. Group options: "entry" (one line per entry), "user" (sum per user), "week" (sum per week). Auto-set due_date to issue_date + due_days. The customer is the PROJECT\'s partner (manage_project partner_id): the draft carries their name, e-mail and partner_id — a project without a partner gives an invoice with no recipient, so set it first. VAT is tax_rate, else the instance default; never assumed.',
  },
  {
    name: 'bulk_invoice_from_timesheets',
    description: 'Bulk-generate invoice draft from billable, uninvoiced time entries for a project + period. Use when: month-end billing run, "create monthly invoice from hours". NOT for: single manual invoices (use manage_invoice).',
    category: 'commerce',
    handler: 'rpc:bulk_invoice_from_timesheets',
    scope: 'external',
    tool_definition: {
      "risk":"medium", "reversible":true, "reversal":"cancel the draft invoices",
      type: 'function',
      function: {
        name: 'bulk_invoice_from_timesheets',
        description: 'Aggregate billable hours into one invoice draft for a project + period',
        parameters: {
          type: 'object',
          properties: {
            project_id: { type: 'string' },
            start_date: { type: 'string', description: 'YYYY-MM-DD' },
            end_date: { type: 'string', description: 'YYYY-MM-DD' },
            group_by: { type: 'string', enum: ['entry', 'user', 'week'] },
            due_days: { type: 'integer', description: 'Default 30' },
            tax_rate: { type: 'number', description: 'VAT rate as a fraction (0.25, 0.06) or a percent (25, 6). Omit for the instance default.' },
          },
          required: ['project_id', 'start_date', 'end_date'],
        },
      },
    },
    instructions: 'Calls RPC bulk_invoice_from_timesheets. Marks each used time_entry as invoiced. Creates invoice in draft status — admin reviews before sending.',
  },
  {
    name: 'send_dunning_reminders',
    description: 'E-mail the payment reminders that are due on invoices that belong to no agreement: an invoice that was e-mailed to the customer, is unpaid, and has reached a day of the business\'s reminder plan (7 and 14 days after the due date unless Invoices → Aging Report says otherwise). One reminder per invoice and day in the plan, in the customer\'s language, with the PDF and the link. Runs by itself every morning (automation "Payment reminders on invoices"). Use when: "send the payment reminders", "send overdue reminders", "run the dunning", "who is due a reminder" (dry_run), or the morning run was missed. NOT for: an agreement\'s invoices (send_contract_invoice_reminders, the agreement\'s own plan), listing what is overdue (invoice_overdue_check), failed card payments on a subscription (dunning sequences), or changing the plan (the setting invoice_reminders, a person\'s to change).',
    category: 'commerce',
    handler: 'edge:comms-send',
    scope: 'external',
    tool_definition: {
      // Low: the call decides nothing. Who is reminded and when is the plan's
      // (a person's setting); no argument names a recipient, and a second call
      // the same day sends nothing. So the morning automation runs it alone.
      "risk":"low",
      type: 'function',
      function: {
        name: 'send_dunning_reminders',
        description: 'E-mail the payment reminders that are due on invoices with no agreement.',
        parameters: {
          type: 'object',
          properties: {
            dry_run: { type: 'boolean', description: 'true = answer which reminders are due and which are held back, and send nothing. Default false.' },
          },
        },
      },
    },
    instructions: 'The answer says per invoice whether the mail went (results: invoice_number, to, days_from_due, sent, error) and which invoices were held back (held, with why: never_mailed = the invoice was never e-mailed to the customer, so it is not reminded: send it first with manage_invoice action=send; no_email = the invoice has no customer e-mail). dry_run answers due and held and sends nothing; switched_off: true means the business has switched its reminders off. Three things it never does: remind for a day of the plan that passed more than three days ago (an old debt is a person\'s matter: call or write), send more than one reminder per invoice in a run, or remind an invoice twice within two days, whoever sent the last one. A second run the same day therefore sends nothing. An invoice of a subscription whose failed payment is being chased by a dunning sequence is left to that sequence. Without an e-mail provider the send is logged as simulated and reaches nobody (check_integrations tells). The plan is the setting invoice_reminders { enabled, days }; a person changes it under Invoices → Aging Report. Refused, with the cause in hint, when the Public Site URL is not set.',
  },
  {
    name: 'invoice_overdue_check',
    description: 'List the invoices that are genuinely overdue — issued (status sent/overdue), unpaid, and past due_date — with days overdue and outstanding amount, and flag sent→overdue. Drafts, paid and cancelled invoices are never counted. Use when: FlowPilot runs the daily overdue check, admin asks "any overdue invoices?", "which invoices are overdue", AR follow-up. NOT for: listing invoices generally (manage_invoice action=list); sending the reminder emails (send_dunning_reminders); creating invoices (manage_invoice).',
    category: 'commerce',
    handler: 'db:invoices',
    scope: 'internal',
    tool_definition: {
      "risk":"low",
      type: 'function',
      function: {
        name: 'invoice_overdue_check',
        description: 'Find issued, unpaid invoices past their due date and flag them as overdue',
        parameters: {
          type: 'object',
          properties: {
            auto_flag: { type: 'boolean', description: 'Flip status sent→overdue for the matches (default: true). Pass false for a read-only check.' },
            limit: { type: 'number', description: 'Max rows to return (default 200, max 500)' },
          },
        },
      },
    },
    instructions: 'Overdue means all three at once: status in (sent, overdue) AND due_date < today AND paid_at IS NULL. Drafts are not overdue (never issued), paid and cancelled invoices are not overdue either — the returned `criteria` field states the filter that was applied. Each row carries days_overdue and outstanding_cents (total − paid_amount), plus overdue_count and total_outstanding_cents for the whole set. auto_flag (default true) flips matching sent invoices to overdue and reports flagged_overdue. This skill only REPORTS and flags — the reminder e-mails are send_dunning_reminders, which runs by itself every morning.',
  },
  {
    name: 'create_credit_note',
    description: 'Issue a credit note against an invoice — full (negates the invoice) or partial (a given amount). Use when: a customer returns goods, an invoice was over-billed, or a refund needs a credit document. NOT for: editing the original invoice (manage_invoice) or recording payment. A partial credit carries its share of the invoice VAT (invoice ratio); the last part reverses whatever VAT remains.',
    category: 'commerce',
    handler: 'rpc:create_credit_note',
    scope: 'internal',
    tool_definition: {
      "risk":"medium", "reversible":true, "reversal":"a credit note is itself the reversal; a wrong one is voided with a debit note",
      type: 'function',
      function: {
        name: 'create_credit_note',
        description: 'Creates a credit_note invoice linked to the original (credited_invoice_id), with negative totals. Omit p_amount_cents for a full credit; pass it (≤ invoice total) for a partial credit. Numbered CN-<invoice>-<n>.',
        parameters: {
          type: 'object',
          required: ['p_invoice_id'],
          properties: {
            p_invoice_id: { type: 'string', format: 'uuid' },
            p_reason: { type: 'string' },
            p_amount_cents: { type: 'number', description: 'Partial credit amount; omit for full credit' },
          },
        },
      },
    },
    instructions: 'Parameters: p_invoice_id (uuid, required), p_reason (optional text), p_amount_cents (optional integer cents — omit for a FULL credit, or pass a positive amount for a PARTIAL credit). Full credit negates subtotal/tax/total of the original; partial credit creates a -p_amount_cents credit. Over-crediting (> invoice total) and crediting a credit note are rejected. Admin/service-role only.',
  },
  {
    name: 'record_invoice_payment',
    description: 'Record a manual payment (cash/Swish/card, no bank transaction) against an invoice; tracks paid_amount_cents and marks the invoice paid when fully settled. Use when: logging a payment received outside the bank feed. NOT for: bank-feed matching (reconcile via reconciliation) or refunds/credit notes (create_credit_note).',
    category: 'commerce',
    handler: 'rpc:record_invoice_payment',
    scope: 'internal',
    tool_definition: {
      "risk":"medium", "reversible":true, "reversal":"manage_journal_entry action=void on the payment entry and correct the invoice",
      type: 'function',
      function: {
        name: 'record_invoice_payment',
        description: 'Adds a payment to an invoice (partial allowed). Increments paid_amount_cents, rejects overpayment, sets status=paid + paid_at when the balance reaches zero. Returns remaining_cents.',
        parameters: {
          type: 'object',
          required: ['p_invoice_id', 'p_amount_cents'],
          properties: {
            p_invoice_id: { type: 'string', format: 'uuid' },
            p_amount_cents: { type: 'number', description: 'In the INVOICE\'s currency (hundredths). The ledger converts to the business currency at the payment-date rate; the difference against the booked receivable is realised exchange gain/loss.' },
            p_method: { type: 'string', description: 'cash|swish|card|manual|…' },
            p_paid_at: { type: 'string', description: 'ISO timestamp (default now)' },
            p_reference: { type: 'string', description: 'Idempotency key / external payment id (e.g. Stripe PI id, or a stable uuid you generate). If a payment with the same reference was already recorded for this invoice, the call is a safe no-op (returns idempotent:true) — pass it to make retries safe.' },
          },
        },
      },
    },
    instructions: 'Parameters: p_invoice_id (uuid), p_amount_cents (integer cents), p_method (one of cash|swish|card|manual), p_paid_at (optional ISO timestamp), p_reference (optional idempotency key). ALWAYS pass a stable p_reference when there is any chance of a retry/double-submit — a repeat call with the same reference is a no-op (idempotent:true), preventing double-counted payments. Partial payments accumulate in paid_amount_cents; the invoice flips to paid only when fully settled (partially_paid in between). Overpayment is rejected (use create_credit_note for corrections). Complements the bank-reconciliation payment path. Admin/approver/service-role only.',
  },
  {
    name: 'list_invoice_basis',
    description: 'The invoices that are basis for an EXTERNAL ledger (Fortnox, Visma …): every issued invoice in a period with its lines, totals, the buyer\'s org/VAT number and where it stands — ready (not handed over), exported (handed over) or confirmed (the other system\'s number is written back). Read-only. Use when: the books are kept in another system and its invoices must be created there; a bridge or an accountant asks "what is to be invoiced/booked this month"; checking which invoices never reached the books. NOT for: booking in FlowWink\'s own ledger (book_unbooked_invoices); who owes money (ar_aging_report); one invoice\'s details (manage_invoice get).',
    category: 'commerce',
    handler: 'rpc:list_invoice_basis',
    scope: 'internal',
    tool_definition: {
      "risk":"low",
      type: 'function',
      function: {
        name: 'list_invoice_basis',
        description: 'Issued invoices as basis for an external ledger. Returns { counts: {ready, exported, confirmed}, invoices: [{invoice_id, invoice_number, issue_date, due_date, currency, customer_name, org_number, vat_number, lines, subtotal_cents, tax_cents, total_cents, contract_id, subscription_id, export_status, external_ref}], next }.',
        parameters: {
          type: 'object',
          properties: {
            p_from: { type: 'string', description: 'Issue date from, YYYY-MM-DD (omit for no lower bound)' },
            p_to: { type: 'string', description: 'Issue date to, YYYY-MM-DD (omit for no upper bound)' },
            p_status: { type: 'string', enum: ['ready', 'exported', 'confirmed', 'all'], description: 'Default ready: what has not been handed over yet.' },
            p_limit: { type: 'number', description: 'Default 500, max 2000. `truncated: true` means there is more — narrow the period.' },
          },
        },
      },
    },
    instructions: 'Drafts and cancelled invoices are never basis. `org_number` / `vat_number` come from the invoice\'s company and are the join key to the other system; they are null when the invoice has no company — ask before inventing one. Amounts are in hundredths of `currency`; a credit note is a row with negative totals and `credited_invoice_id`. The flow: list ready → create them in the other system → mark_invoice_basis_exported(p_invoice_ids) → confirm_invoice_export(p_external_ref, p_invoice_id) with the number the other system gave each. Reading changes nothing: the same call answers the same rows until they are marked.',
  },
  {
    name: 'mark_invoice_basis_exported',
    description: 'Mark invoices as handed over to the external ledger (ready → exported), so the next list_invoice_basis no longer offers them. Idempotent: an invoice already marked stays as it was. Use when: a batch from list_invoice_basis has been taken by the other system (file imported, API call accepted). NOT for: writing the other system\'s invoice number (confirm_invoice_export); sending the invoice to the customer (manage_invoice send).',
    category: 'commerce',
    handler: 'rpc:mark_invoice_basis_exported',
    scope: 'internal',
    tool_definition: {
      "risk":"low", "reversible":true, "reversal":"an admin clears exported_at on the invoice; nothing leaves FlowWink by marking",
      type: 'function',
      function: {
        name: 'mark_invoice_basis_exported',
        description: 'Sets exported_at on issued invoices not yet marked. Returns { marked, already_exported, not_basis, invoice_ids }.',
        parameters: {
          type: 'object',
          required: ['p_invoice_ids'],
          properties: {
            p_invoice_ids: { type: 'array', items: { type: 'string', format: 'uuid' }, description: 'The invoice_id values list_invoice_basis answered.' },
          },
        },
      },
    },
    instructions: 'Pass the invoice_id values exactly as list_invoice_basis returned them (uuids, not invoice numbers). `not_basis` counts ids that are drafts, cancelled or unknown — nothing was marked for those. Mark only what the other system actually took: an invoice marked exported disappears from the ready list.',
  },
  {
    name: 'confirm_invoice_export',
    description: 'Write the external ledger\'s own invoice number back on a FlowWink invoice (→ confirmed). This is what makes the hand-over idempotent: the same reference again is a no-op, and a reference another invoice carries is refused, so the same basis is never imported twice. Use when: the other system (Fortnox, Visma …) has created the invoice and answered with its number. NOT for: marking a batch as handed over without a number yet (mark_invoice_basis_exported); recording a payment (record_invoice_payment). Requires one of: p_invoice_id or p_invoice_number.',
    category: 'commerce',
    handler: 'rpc:confirm_invoice_export',
    scope: 'internal',
    tool_definition: {
      "risk":"low", "reversible":true, "reversal":"an admin clears external_ref on the invoice",
      type: 'function',
      function: {
        name: 'confirm_invoice_export',
        description: 'Sets external_ref on an issued invoice, by p_invoice_id or p_invoice_number. Returns { confirmed, idempotent, invoice_number, external_ref }, or a refusal (NOT_FOUND | INVALID_INPUT | ALREADY_EXISTS).',
        parameters: {
          type: 'object',
          required: ['p_external_ref'],
          properties: {
            p_external_ref: { type: 'string', description: 'The other system\'s number for this invoice, exactly as it gave it.' },
            p_invoice_id: { type: 'string', format: 'uuid', description: 'The invoice (or pass p_invoice_number).' },
            p_invoice_number: { type: 'string', description: 'FlowWink\'s invoice number, when the id is not at hand.' },
          },
        },
      },
    },
    instructions: 'One of p_invoice_id / p_invoice_number is required. Only what the other system SAID is written — never a number you made up. Refusals are answers, not errors: ALREADY_EXISTS means this invoice already has another reference, or this reference belongs to another invoice (the hint names it) — stop and ask a person. A draft or cancelled invoice is refused (INVALID_INPUT).',
  },
  {
    name: 'ar_aging_report',
    description: 'Accounts-receivable aging: open (not fully paid) invoices bucketed per customer into current / 1-30 / 31-60 / 61-90 / 90+ days overdue. Use when: "who owes us money", collections review, month-end AR review. NOT for: a single invoice balance (invoice_outstanding via manage_invoice get) or bank reconciliation status (reconciliation_report).',
    category: 'commerce',
    handler: 'rpc:ar_aging_report',
    scope: 'internal',
    tool_definition: {
      "risk":"low",
      type: 'function',
      function: {
        name: 'ar_aging_report',
        description: 'Buckets outstanding (total_cents - paid_amount_cents) of open invoices per customer by days overdue vs p_as_of. Returns { buckets: totals across all customers, customers: [{customer_name, customer_email, lead_id, current_cents, overdue_1_30_cents, overdue_31_60_cents, overdue_61_90_cents, overdue_90_plus_cents, total_outstanding_cents, invoice_count}] }.',
        parameters: {
          type: 'object',
          properties: {
            p_as_of: { type: 'string', description: 'YYYY-MM-DD, default today' },
          },
        },
      },
    },
    instructions: 'Omit p_as_of (or send null) for a report computed against today, on the business\'s clock; the answer\'s as_of says which day it counted on. Cancelled invoices and credit notes are excluded; fully-paid invoices (outstanding <= 0) are excluded. Sorted by total_outstanding_cents descending. Admin/approver/service-role only.',
  },
  {
    name: 'run_month_end_invoicing',
    description:
      'Run the WHOLE month-end billing run as one deterministic step: (a) every project with billable uninvoiced time in the period gets one invoice draft (bulk_invoice_from_timesheets per project); (b) every active subscription whose paid period has lapsed gets its renewal invoice. Idempotent — invoiced time entries and renewed periods drop out of the next run. Drafts are NOT sent (sending stays behind manage_invoice send / approval). Use when: month-end billing cron, "fakturera månaden", an agent asked to bill the period end-to-end. NOT for: a single project (bulk_invoice_from_timesheets) or a single renewal (generate_subscription_invoice).',
    category: 'commerce',
    handler: 'db:run_month_end_invoicing',
    scope: 'internal',
    tool_definition: {
      "risk":"high", "reversible":true, "reversal":"cancel the generated draft invoices",
      type: 'function',
      function: {
        name: 'run_month_end_invoicing',
        description: 'Composite: timesheets→invoice drafts per project + lapsed subscription renewals, for one period. Returns what was billed.',
        parameters: {
          type: 'object',
          properties: {
            start_date: { type: 'string', description: 'YYYY-MM-DD. Default: first day of the PREVIOUS month.' },
            end_date: { type: 'string', description: 'YYYY-MM-DD. Default: last day of the PREVIOUS month.' },
          },
        },
      },
    },
    instructions:
      'One call = the whole billing run; do NOT hand-walk per-project bulk_invoice_from_timesheets + per-subscription generate_subscription_invoice yourself. Defaults to the previous calendar month — pass start_date/end_date only for a different period. Creates DRAFTS; report invoice numbers + totals and leave sending to the approval flow. Safe to re-run (idempotent). Returns { period, timesheet_invoices: [{project_id, invoice_number, total_cents, hours}], projects_billed, subscription_renewals, *_failed? }.',
  },
  {
    name: 'export_invoice_ubl',
    description: 'Export an invoice or credit note as a UBL 2.1 e-invoice (Peppol BIS Billing 3.0 / EN 16931) and validate it: mandatory fields, the arithmetic, one VAT breakdown per rate, Swedish identifiers (organisationsnummer 0007, VAT 9955), bankgiro/IBAN payment means. Returns the XML, the validation report (errors in the words of the rule, e.g. PEPPOL-EN16931-R003), the totals and the Peppol recipient id. Use when: a customer requires an e-invoice, checking whether an invoice is Peppol-ready, "export INV-… as UBL", answering why an e-invoice would be refused. NOT for: sending it (send_einvoice); a PDF (the admin PDF button); creating or editing the invoice (manage_invoice).',
    category: 'commerce',
    handler: 'edge:einvoice',
    scope: 'internal',
    tool_definition: {
      "risk":"low",
      type: 'function',
      function: {
        name: 'export_invoice_ubl',
        description: 'Render + validate one invoice as Peppol BIS 3.0 UBL XML',
        parameters: {
          type: 'object',
          required: ['invoice_id'],
          properties: {
            invoice_id: { type: 'string', format: 'uuid' },
          },
        },
      },
    },
    instructions: 'Read validation.errors first: each names the EN 16931 / Peppol rule and the field to fill. The usual fixes: the buyer company needs org_number (or peppol_id) and an address with country (manage_company); the invoice needs buyer_reference (manage_invoice update); the seller profile needs org_number, vat_number, address, city, postal_code, country (update_company_profile); bank details live under Invoices → E-invoice (site_settings.einvoice: bankgiro or iban+bic). A credit note exports as a CreditNote (381) with the credited invoice as billing reference. The XML is also downloadable from the invoice in the admin.',
  },
  {
    name: 'send_einvoice',
    description: 'Send an invoice as a Peppol e-invoice through the configured access point and record the attempt in the dispatch ledger (einvoice_dispatches). Refuses a document that fails validation. Without an access point the attempt is recorded as "simulated" — never as sent — and says so. dry_run: true answers what would happen (recipient id, provider, validation) and writes nothing. Use when: the customer takes e-invoices and the invoice is issued; "send INV-… as e-invoice"; checking if an invoice CAN be sent. NOT for: e-mailing the invoice (manage_invoice action:send); the XML alone (export_invoice_ubl).',
    category: 'commerce',
    handler: 'edge:einvoice',
    scope: 'internal',
    tool_definition: {
      "risk":"medium", "reversible":false,
      type: 'function',
      function: {
        name: 'send_einvoice',
        description: 'Dispatch one invoice as Peppol BIS 3.0 via the access point; dry_run to preview',
        parameters: {
          type: 'object',
          required: ['invoice_id'],
          properties: {
            invoice_id: { type: 'string', format: 'uuid' },
            dry_run: { type: 'boolean', description: 'Report recipient, provider and validation without sending or recording (default false)' },
          },
        },
      },
    },
    instructions: 'Always dry_run first when unsure — the answer names the recipient id and whether an access point exists. A real send writes one einvoice_dispatches row: status sent (provider answered 2xx, provider_ref kept), failed (provider refused or unreachable, error_message kept) or simulated (no access point configured — Invoices → E-invoice). The access point is a generic HTTP endpoint that takes the UBL document; its token is the secret PEPPOL_AP_TOKEN. Issue the invoice (manage_invoice action:send) before sending it as an e-invoice.',
  },
];

const INVOICING_AUTOMATIONS: AutomationSeed[] = [
  {
    name: 'Invoice Overdue Check',
    description: 'Every day at 08:00, FlowPilot checks for invoices past their due date and flags them as overdue.',
    trigger_type: 'cron',
    trigger_config: { cron: '0 8 * * *', expression: '0 8 * * *' },
    skill_name: 'invoice_overdue_check',
    skill_arguments: { auto_flag: true },
  },
  {
    name: 'Payment reminders on invoices',
    description: 'Every morning, e-mail a payment reminder for each invoice that belongs to no agreement, is unpaid and has reached a day of the reminder plan (7 and 14 days after the due date unless Invoices → Aging Report says otherwise). Once per invoice and day; never for a day that passed more than three days ago, and never for an invoice the customer was not e-mailed. An agreement\'s invoices follow the agreement\'s own plan. Switch the reminders off under Invoices → Aging Report, or this automation if reminders are sent from somewhere else.',
    trigger_type: 'cron',
    trigger_config: { cron: '20 7 * * *', expression: '20 7 * * *' },
    skill_name: 'send_dunning_reminders',
    skill_arguments: {},
  },
  {
    name: 'Month-End Billing Run',
    description: 'On the 1st of every month at 05:00 the previous month is billed as one step: timesheet invoice drafts per project + lapsed subscription renewals. Drafts only — sending stays behind approval.',
    trigger_type: 'cron',
    trigger_config: { cron: '0 5 1 * *', expression: '0 5 1 * *' },
    skill_name: 'run_month_end_invoicing',
    skill_arguments: {},
  },
];

export const invoicingModule = defineModule<InvoicingInput, InvoicingOutput>({
  id: 'invoicing',
  name: 'Invoicing',
  version: '1.0.0',
  processes: ['quote-to-cash', 'procure-to-pay', 'record-to-report', 'sign-to-serve'],
  maturity: 'L4',
  description: 'Create and manage invoices with line items, tax computation, and status tracking',
  capabilities: ['data:write', 'data:read'],
  tier: 'standard',
  inputSchema: invoicingInputSchema,
  outputSchema: invoicingOutputSchema,

  skills: ['manage_invoice', 'invoice_from_timesheets', 'invoice_overdue_check', 'bulk_invoice_from_timesheets', 'send_dunning_reminders', 'create_credit_note', 'record_invoice_payment', 'ar_aging_report', 'run_month_end_invoicing'],
  data: {
    tables: ['dunning_actions', 'dunning_sequences', 'invoices'],
  },
  skillSeeds: INVOICING_SKILLS,
  automations: INVOICING_AUTOMATIONS,

  async publish(input: InvoicingInput): Promise<InvoicingOutput> {
    const validated = invoicingInputSchema.parse(input);

    if (validated.action === 'create') {
      if (!validated.customer_email) return { success: false, message: 'customer_email is required' };
      const lineItems = validated.line_items || [];
      const subtotal = lineItems.reduce((s, i) => s + i.qty * i.unit_price_cents, 0);
      const taxRate = 0.25;
      const taxCents = Math.round(subtotal * taxRate);
      // One series, the database's counter — this path counted every invoice row and added one.
      const { data: num, error: numErr } = await supabase.rpc('next_document_number', { p_kind: 'invoice', p_prefix: 'INV' });
      if (numErr || !num) return { success: false, message: `Could not allocate an invoice number: ${numErr?.message ?? 'no number returned'}` };
      const { data, error } = await supabase
        .from('invoices')
        .insert({
          invoice_number: num, customer_email: validated.customer_email,
          customer_name: validated.customer_name || '', deal_id: validated.deal_id || null,
          line_items: lineItems as any, subtotal_cents: subtotal,
          tax_rate: taxRate, tax_cents: taxCents, total_cents: subtotal + taxCents,
        })
        .select('id')
        .single();
      if (error) { logger.error('[invoicing] create failed', error); return { success: false, message: error.message }; }
      return { success: true, invoice_id: data.id, message: `Invoice ${num} created` };
    }

    return { success: false, message: 'Unsupported action' };
  },
});
