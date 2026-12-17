---
title: "Invoicing Module"
module_id: "invoicing"
version: "1.0.0"
category: "data"
autonomy: "agent-capable"
manual: true
generated_at: "2026-10-08"
description: Create and manage invoices with line items, tax computation, and status tracking
---

# Invoicing

> Create and manage invoices with line items, tax computation, and status tracking

Ships with **11 agent skills**.

## Quick Facts

| Property | Value |
|----------|-------|
| **Module ID** | `invoicing` |
| **Version** | 1.0.0 |
| **Category** | data |
| **Autonomy** | agent-capable |
| **Core** | No |
| **Capabilities** | `data:write`, `data:read` |
| **MCP-exposed skills** | 11 |
| **Owns tables** | — |

## Integrations

**Optional:** `stripe`, `resend`

<!-- generated:skills:start — written by scripts/generate-module-docs.ts, edits here are overwritten -->
## Skills

These skills are seeded into `agent_skills` when the module is enabled and exposed via MCP.
External operators (FlowPilot, OpenClaw, Claude Desktop, custom MCP clients) can call them directly.

| Skill | Scope | Description |
|-------|-------|-------------|
| `manage_invoice` | internal | Create, update, list, or send invoices. Use when: user wants to create an invoice, change status (draft→sent→paid), update line items, or look up invoice details. NOT for: quotes (use manage_quote)… |
| `invoice_from_timesheets` | internal | Generate invoice draft from billable time entries. Use when: user wants to invoice a client for logged hours, "fakturera timmar", "invoice project X for last month". NOT for: manual invoices (use m… |
| `bulk_invoice_from_timesheets` | external | Bulk-generate invoice draft from billable, uninvoiced time entries for a project + period. Use when: month-end billing run, "create monthly invoice from hours". NOT for: single manual invoices (use… |
| `send_dunning_reminders` | external | E-mail the payment reminders that are due on invoices with no agreement: mailed to the customer, unpaid, and on a day of the business's plan (7 and 14 days after the due date unless Invoices → Aging Report says otherwise). Runs by itself every morning. `dry_run` answers what is due and what is held back. NOT for: an agreement's invoices (`send_contract_invoice_reminders`). |
| `invoice_overdue_check` | internal | List the invoices that are genuinely overdue — issued (status sent/overdue), unpaid, and past due_date — with days overdue and outstanding amount, and flag sent→overdue. Drafts, paid and cancelled … |
| `create_credit_note` | internal | Issue a credit note against an invoice — full (negates the invoice) or partial (a given amount). Use when: a customer returns goods, an invoice was over-billed, or a refund needs a credit document.… |
| `record_invoice_payment` | internal | Record a manual payment (cash/Swish/card, no bank transaction) against an invoice; tracks paid_amount_cents and marks the invoice paid when fully settled. Use when: logging a payment received outsi… |
| `ar_aging_report` | internal | Accounts-receivable aging: open (not fully paid) invoices bucketed per customer into current / 1-30 / 31-60 / 61-90 / 90+ days overdue. Use when: "who owes us money", collections review, month-end … |
| `run_month_end_invoicing` | internal | Run the WHOLE month-end billing run as one deterministic step: (a) every project with billable uninvoiced time in the period gets one invoice draft (bulk_invoice_from_timesheets per project); (b) e… |
| `export_invoice_ubl` | internal | Export an invoice or credit note as a UBL 2.1 e-invoice (Peppol BIS Billing 3.0 / EN 16931) and validate it: mandatory fields, the arithmetic, one VAT breakdown per rate, Swedish identifiers (organ… |
| `send_einvoice` | internal | Send an invoice as a Peppol e-invoice through the configured access point and record the attempt in the dispatch ledger (einvoice_dispatches). Refuses a document that fails validation. Without an a… |

<!-- generated:skills:end -->

## An issued invoice stays

An issued invoice is a voucher, and its link lives in the customer's mail. Lines, amounts, currency, number and date are final (`issued_invoice_is_final`), and only a draft can be deleted: the admin write filters on `status = 'draft'` and the button is shown for drafts alone. Correct an issued invoice by cancelling or crediting it. A cancelled invoice keeps its page, which says so. The module's data wipe is the one path that still removes issued invoices.

## The receipt page

`/invoice/<token>` is public and goes through the visitor text layer (`invoice.*` in `ui_text`, English as the fallback). A paid invoice is headed **Receipt**, shows no due date and no Pay button. The PDF from `generate-invoice-pdf` is still in English and headed `INVOICE`. How a paid order gets its receipt: [order-to-delivery](../processes/order-to-delivery.md#the-receipt).

## Module API Contract

**Actions:** `create`, `update`, `list`

**Input fields:** `action`, `customer_email`, `customer_name`, `deal_id`, `line_items`, `description`, `qty`, `unit_price_cents`, `invoice_id`, `status`

**Output fields:** `success`, `invoice_id`, `message`

## Used in Processes

This module participates in the following end-to-end business processes:

- [quote-to-cash](../processes/quote-to-cash.md)

## File Map

| Purpose | Path |
|---------|------|
| Module definition | `src/lib/modules/invoicing-module.ts` |

## Contributing

To enhance this module, see [Contributing Guide](../contributing/contributing.md).

Key rules:
- Follow `ModuleDefinition<I, O>` contract pattern
- All schema changes require idempotent migrations
- Skills must be self-describing ([Law 2](../concepts/openclaw-law.md))
- Blocks are interfaces, not pipelines ([Law 3](../concepts/openclaw-law.md))
- New skills must pass the [Agent Contract Integrity](../../mem/architecture/agent-contract-integrity.md) checklist (`bun run lint:skills`)
