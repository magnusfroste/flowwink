---
title: "Quote-to-Cash"
category: processes
description: An admin (or the agent) drafts a quote: line items, a validity date, optionally a prepayment percentage. 
---

# Quote-to-Cash

> From won deal to paid invoice. The bread and butter of consultancies.

**Problem it solves:** The offer is a PDF, the acceptance is an email, the invoice is re-typed by hand, and payment status is "check the bank account" — this process carries one set of data from signed quote to money in the bank, with reminders that send themselves.

**Maturity level:** L3 — Operational (parts L4)
**Status:** ✅ Works end-to-end for service businesses

---

## Modules involved

| Module | Role in the process |
|--------|---------------------|
| **Quotes** | Pre-deal offers / proposals — convert to deal on accept |
| **Deals** | Source — a won deal triggers project start |
| **Projects** | Projects + tasks (Kanban) |
| **Timesheets** | Time logging against projects/tasks |
| **Invoicing** | Invoice generation from timesheets |
| **Accounting** | Booking invoices against the chart of accounts (BAS 2024) + period lock |
| **Reconciliation** | Stripe payouts + bank file matching against AR |
| **Contracts** | Underlying agreements that govern price/terms |
| **Companies (B2B portal)** | Rung-3 self-service — a `company_contacts` member reviews/approves quotes and pays invoices for their own company, role-gated |

---

## Step-by-step flow

```mermaid
flowchart TD
    A["Quote drafted — above threshold: approval request<br/>manage_quote"]
    A --> B["Quote sent → customer views, signs → accepted"]
    B --> C["Draft invoice auto-created + Pay now (Stripe, optional deposit)"]
    C --> D["Deal won"]
    D --> E["Project created<br/>manage_project"]
    E --> F["Tasks defined<br/>manage_project_task"]
    F --> G["Consultants log time<br/>log_time"]
    G --> H["Month-end invoicing<br/>invoice_from_timesheets"]
    H --> I["Invoice created"]
    I --> J["Booking<br/>suggest_accounting_template"]
    J --> K["Payment → reconciliation"]
    K --> L["Overdue check → reminders<br/>invoice_overdue_check"]

    classDef agent fill:#eef2ff,stroke:#6366f1,color:#312e81;
    class E,F,G,H,I,J,L agent
```

*🟦 = agent-runnable step (see Agent coverage below)*

---

## How it works in practice — sign-and-pay (offer to money in the bank)

*The adopter lens (see [README](./README.md) § The adopter layer). This is the
canonical home for the quote and invoice state machines — module docs link
here and never restate them.*

### The work story

It usually starts on a deal. A deal carries what is being sold — lines (product
or free text, quantity, price, paid once / per month / per year) and, when
something recurs, the contract term — and its value is what they add up to over
that term (`deals.value_cents`, the order value; a deal without lines is a typed
estimate). The dialog shows the sum while the seller types: "24 000 kr per month
× 36 months = 864 000 kr". A quote made from the deal starts with those lines
and that term; once it is sent the deal says **Quoted** and follows the quote
(its lines are then changed on the quote), and if the customer declines or the
quote runs out the deal is the seller's **Estimate** again. The same holds
where the order is the offer: an agreement drafted straight from the deal and
sent for signature makes the deal **Quoted** with the agreement's lines, and a
declined or withdrawn one makes it an estimate again. The deals page counts the
open pipeline in two — "sent to customers" and "estimated" — so what customers
have in hand is not added to what sellers hope for without saying so.

The deal also moves by itself, so the board shows what has happened and not what
somebody remembered to drag. Sending a quote of the deal moves it to
**Proposal**. When the customer accepts, it moves to **Negotiation** where an
agreement follows (Quotes → Settings: "accept means a contract"), and to **Won**
where the accepted quote is the order. When the agreement is signed the deal is
**Won**, its figures say **Signed**, and the contact becomes a customer. A move
like this only goes forward and happens once: a seller who moves the deal
somewhere else afterwards is not moved back, and the deal page says why it
stands where it does ("Moved here by itself: Quote QUO-0001 was sent to the
customer."). A deal marked lost stays lost when a quote goes out; a signature
wins it.

An admin (or the agent) drafts a quote: line items, a validity date, optionally
a prepayment percentage. Above the approval threshold it first goes to a
manager for sign-off. Sending mints a personal link and emails the customer.
The mail and the page say what the price is: per month, per year or once, each
with its own total, and the contract term (`default_term_months`)
with what the whole deal costs over it.
The customer opens the link (the quote flips to *viewed*), reads the offer, and
signs — by drawing a signature or typing their name. Acceptance is stored with
tamper evidence (signer, IP, a hash of exactly what was signed) on a printable
certificate, and a draft invoice is created from the quote lines in the same
moment. The page then offers **Pay now**: Stripe Checkout for the full amount —
or only the deposit share if a prepayment percentage was set. The webhook
records the payment against the invoice; when the running total reaches the
invoice total, the invoice flips to *paid*. Nobody re-typed anything between
"yes" and the money arriving.

### State machines

**`quotes.status`**

| Status | Meaning | Moved forward by | What the transition does |
|---|---|---|---|
| `draft` | Being built | admin / agent | Line-item changes recalculate totals automatically |
| `pending_approval` | Above threshold, awaiting sign-off | admin / agent (request approval) | `request_quote_approval` — one door for the admin UI and the agent — creates the request and puts the quote on hold in one transaction. With an approval CHAIN for `quote` the request enters the chain (one `advance_approval_step` per step); otherwise the single approval rule. The decision lands on the quote: approved or rejected, it returns to `draft`. The TABLE refuses a send that no approved request covers, and an approval covers the amount it approved — raise the quote and it is asked again |
| `sent` | Customer has the link | admin / agent (send) | Mints the public accept token, stamps `sent_at`, snapshots a version, emails the customer; enters the 6-hourly expiry-reminder sweep (reminds ~48 h before `valid_until`) |
| `viewed` | Customer opened it | customer (opening the public page) | Stamps `viewed_at` and logs a view event |
| `accepted` | Customer signed yes | customer (public signing page) | Records the signature (name, optional drawn image, IP, user agent, SHA-256 content hash), **auto-creates a draft invoice** from the quote lines and links it, emails both sides. "Pay now" becomes available |
| `rejected` | Customer signed no | customer (or admin) | Records the same signature evidence + `rejected_at`; admin can revert to draft |
| `expired` | — | ⚠️ in schema, **no transition writes it** — expiry is enforced instead: signing after `valid_until` is refused (HTTP 410) and the reminder sweep pre-warns | — |
| `cancelled` | — | ⚠️ in schema, **transition not yet wired** | — |

**`invoices.status`** — plus `invoice_type` (`invoice` \| `credit_note`) and
the `paid_amount_cents` running total

| Status | Meaning | Moved forward by | What the transition does |
|---|---|---|---|
| `draft` | Created — from a quote acceptance, timesheets, or a subscription cycle | system / admin / agent | Numbered from one series, `INV-YYYY-NNNNN` (`next_document_number`, one counter per business year) whoever creates it; trigger `a_invoices_born_right` gives an invoice for a lead the lead's name and e-mail where it has none. New Quote / New Invoice take a new customer in place (`CustomerPicker` — the contact is made with the draft) |
| `sent` | Issued to the customer | admin / agent (`manage_invoice` `send`) | Stamps `sent_at`; a missing due date is counted from the payment terms (`a_invoices_born_right`); mails the customer and answers `email_sent` / `email_error` (`email: false` only issues). The invoice page and PDF name the seller (legal name, org/VAT number) and how to pay (bankgiro/IBAN/BIC, reference = invoice number); the customer also finds it under `/account/invoices`. The invoice is now watched by the overdue sweep |
| `overdue` | Past due date, unpaid | `invoice_overdue_check` (every morning) | Flips `sent` → `overdue`. The customer is reminded by the reminder run (`send_dunning_reminders`, every morning): on the days of the plan, 7 and 14 days after the due date unless Invoices → Aging Report says otherwise; an agreement's invoice on the agreement's own plan |
| `paid` | Fully settled | `record_invoice_payment` — called by the Stripe webhook, reconciliation, or manually | **Each payment ADDS to `paid_amount_cents`** (over-payment rejected); status flips to `paid` only when the total is reached — a prepayment deposit leaves the invoice partially paid and still open. Stamps `paid_at`; a sign-and-pay payment also stamps `paid_at` on the quote |
| `cancelled` | Voided | admin / agent (`manage_invoice` `cancel`) | Payments against a cancelled invoice are refused; an invoice with payments on it cannot be cancelled — credit it (`create_credit_note`) |

Credit notes: `create_credit_note` issues a negative invoice
(`invoice_type = credit_note`, numbered `{original}-CNn`, born `sent`) that
negates the original in full or by a given amount — a partial credit carries
its share of the invoice VAT, the last part whatever VAT remains. A credit note can be
neither paid nor credited again.

### Who does what

See the Agent coverage table below. Drafting, sending, and converting are
agent-runnable (`manage_quote`); signing and paying belong to the customer on
the public page; approval sign-off requires an admin/approver.

### Coming from spreadsheets

- The offert-PDF attached to an email → a personal signing link with draw/type signature and a certificate
- The "har kunden svarat?" follow-up → live statuses (`sent` → `viewed` → `accepted`) plus automatic expiry reminders
- Re-typing the accepted offer into an invoice → the draft invoice is created at the moment of acceptance
- "Kolla bankkontot" → Pay now + webhook: payments accumulate on the invoice, deposit and remaining balance always visible
- The påminnelse-mail you kept forgetting → the overdue sweep escalates by itself (friendly → formal → final notice)

---

## Agent coverage

| Step | 👤 Manual | 🤖 FlowPilot | 🔗 External agent |
|------|----------|-------------|-------------------|
| Project setup | ✅ | ✅ (`manage_project`) | — |
| Task management | ✅ | ✅ (`manage_project_task`) | — |
| Time logging | ✅ | ✅ (`log_time`) | — |
| Invoice from time | ✅ | ✅ (`invoice_from_timesheets`) | — |
| E-invoice (UBL 2.1 / Peppol BIS 3.0) | ✅ (invoice → E-invoice panel: validate, download XML, send, ledger; Invoices → E-invoice for bank + access point) | ✅ (`export_invoice_ubl`, `send_einvoice` dry_run/send; `manage_invoice` `company_id` + `buyer_reference`) | — |
| Booking suggestion | — | ✅ (`suggest_accounting_template`) | — |
| Overdue reminders | ✅ | ✅ (`invoice_overdue_check`, automation) | — |
| Reconciliation | ✅ | ⚠️ Partial | — |
| B2B company self-service (quote approval, reorder, invoice pay) | ✅ (staff) | ✅ scoped skills (see Known gaps) | 🔗 customer-scoped API key rides the same rung |

---

## Known gaps (missing for L5)

- ⚠️ **E-invoice UBL/Peppol (2026-10-05)** — built and proven offline: the document is rendered by one pure
  builder (`_shared/einvoice/ubl.ts`, unit-tested) and validated against the EN 16931 / Peppol rules that decide
  acceptance (mandatory fields, BR-CO arithmetic, one VAT breakdown per rate, 0007/9955 identifiers, BG-16
  payment means); a credit note is a CreditNote 381 with its billing reference. `send_einvoice` records every
  attempt in `einvoice_dispatches` and writes **sent** only when an access point answered 2xx — with none
  configured the attempt is **simulated** and says so. What is still owed: one real exchange with a Peppol
  access point (we have none to test against), and the official Schematron (needs an XSLT engine).
- ✅ **An invoice with no agreement is reminded too (2026-12-17)** — reminders went out for agreement invoices only; the sweep for the rest was unscheduled and would have reminded every overdue invoice every day. `claim_invoice_reminders(p_dry_run, p_limit, p_scope)` is the one rule for every invoice (`agreement`: the agreement's switch and days; `business`: `site_settings.invoice_reminders`, on with 7 and 14 days when nothing is stored). Mailed, unpaid, a day of the plan reached; never a burst, never in hindsight (three days), never twice within two days; a subscription with a live dunning sequence is left to it. `send_dunning_reminders` runs the business scope (`dry_run` answers `due` and `held`), automation "Payment reminders on invoices" every morning; the plan is set under Invoices → Aging Report, by a person.
- ✅ Quote/proposal module — full sign-and-pay flow live (e-sign with certificate, auto-invoice on accept, Stripe Pay now, `prepayment_pct` deposits); deal-conversion automation still WIP
- ✅ Versioned price lists — `pricelists` module: customer/company price lists with validity windows; `resolve_pricelist_price` picks the most specific match
- ✅ Recurring quotes / retainers — `recurring_quote_templates` regenerates a draft quote on a schedule (monthly retainer, annual renewal); `subscriptions` module covers MRR/dunning; Stripe is primary processor
- ✅ Quote amendment workflow — a sent quote can be revised with a full version history (`quote_revisions`; current vs original); re-send resets acceptance
- ✅ Quote attachments — quotes carry file attachments (`quote_attachments`: spec PDFs, drawings, terms) that follow the quote when sent/accepted
- ✅ Multi-currency end to end (2026-10-26) — the quote and the invoice carry the customer's currency; the invoice is stamped with the issue-date rate when issued and the ledger books it in the business's currency (issue, each payment with realised FX difference, cancellation, credit note); the PDF states the VAT in the business's currency as Skatteverket requires; rates via `fetch_ecb_rates` (manual `set_exchange_rate`, bulk `import_exchange_rates`). A foreign invoice without a rate cannot be issued — the message names the fix
- ✅ **Approval chains for quotes (2026-09-19)** — multi-step chains (EPIC-04) now gate quotes as they gate purchase orders; build one under Approvals → Chains with entity type `quote`. Found on the way: an APPROVED quote stayed `pending_approval`, which the admin send refuses — it could never be sent from the UI; and a quote above the threshold could be sent without anyone asking. Both closed by the rule on the table.
- ✅ **Quotes in the customer portal (2026-09-19)** — `/account/quotes` lists what has been sent to the signed-in address (`my_quotes()`: sent quotes only, mailed fields only) and opens the public page to read, sign and pay.
- ✅ Amount-threshold approvals — generic `approvals` engine (rules per entity type incl. invoice and quote); the quote flow is wired end-to-end via the `pending_approval` status, invoice rules are configured in the Approvals UI
- ✅ B2B self-service portal (identity-ladder rung 3) — a company contact can list their company's orders/invoices (`list_company_orders`, `list_company_invoices`), approve a pending quote (`approve_company_quote`, role-gated to `approver`+), request a new quote (`request_company_quote`), reorder (`reorder_company_order`), pay an open invoice (`initiate_company_invoice_payment`), and manage who else may act for the company (`manage_company_contacts`, role-gated to `admin`) — scoped server-side to the caller's `company_contacts` membership, never a client-supplied company id
- ✅ **The deal is the hub (2026-12-17)** — the deal page shows its chain (quotes, agreement, services, invoices) and the next step with one button; `deal_trail(p_deal_id)` is the read, `manage_deal get` answers it as `next_step`. Create Quote on a deal makes the draft and opens it; a quote with no last day gets one (30 days, `site_settings.quotes.valid_days`).
- ✅ **A quote line is priced without tax (2026-12-17)** — the customer's page and the quote mail show each line's amount before tax (quantity × unit price less its discount), for a quote an agent wrote as for one written by hand; tax is told once, in the sums under the lines. Before, an agent-written quote showed 20 625 kr beside "1 × 16 500 kr". Signatures from this day are stamped `sha256-quote-v4`.
- ⚠️ Reconciliation requires manual matching for ambiguous cases (auto via `auto_match_transactions`)

---

## Webhook events

`deal.won`, `project.created`, `task.completed`, `timesheet.period_locked`, `quote.accepted`, `invoice.created`, `invoice.finalized`, `invoice.paid`, `invoice.overdue`

---

## Best for

Consulting firms, agencies, freelancer teams billing hourly or fixed-price per project.

## Not for

Pure SaaS with MRR focus (use Stripe subscriptions directly), or manufacturers with complex project costing.
