---
title: "Sign-to-Serve"
category: processes
description: A prospect asks for two fibre connections and a mobile plan. 
---

# Sign-to-Serve

> From signed agreement to a service the customer can see, pay for and get help
> with — the chain a telco, an ISP or any subscription service business runs on.

**Problem it solves:** A signed contract is usually where the system stops and
the spreadsheet starts — the customer has agreed to something they cannot see,
support has no idea what they hold, and the recurring fee is invoiced by memory.
This process turns the signature itself into the service record, the portal
login and the support entry point.

**Maturity level:** L3 — Operational (deal → quote → contract → sign → service →
portal → ticket works end to end)
**Status:** ✅ Core chain live · shipped 2026-08-07/08

## Flow

```mermaid
flowchart TD
    A["Lead / contact"] --> B["Opportunity (deal)<br/>owner inherited from the lead"]
    B --> C["Quote with product lines<br/>manage_quote"]
    C --> D["Contract drafted from the quote<br/>§4 lines + §5 term carried over"]
    D --> E["Send for signature<br/>comms-send → contract_email"]
    E --> F["Customer signs on the public token page<br/>contract-sign"]
    F --> G["One service per recurring line is born<br/>create_subscription_from_contract"]
    F --> H["Portal account invited<br/>provision-portal-account"]
    G --> I["My services (customer portal)"]
    H --> I
    I --> J["Ticket raised on the service<br/>tickets.subscription_id"]
    G --> L["Service delivered<br/>mark_service_delivered"]
    L --> K["Invoiced by the CONTRACT<br/>generate_contract_invoice"]
    K --> M["Invoice mailed to the customer<br/>send_contract_invoice"]

    classDef agent fill:#eef2ff,stroke:#6366f1,color:#312e81;
    class C,D,E,G,H,K,L,M agent
```

*🟦 = agent-runnable step*

## Participating modules & skills

| Step | Module | Skills / functions |
|---|---|---|
| Opportunity | crm / deals | `manage_deal` — owner inherited from the lead (see [Ownership & coverage](../architecture/ownership-and-coverage.md)) |
| Quote | quotes | `manage_quote`; accept-behavior dial decides the customer-facing language |
| Contract | contracts | `manage_contract`, `list_contract_templates`; the quote's agreed lines land in the agreement's §4, its term in §5 |
| Parts per product | contracts | `manage_contract_template` — `{{#product A, B}} … {{/product}}` keeps a part only when the deal has one of those products; a template with `products` (a product specification) is attached to every agreement on them, in the agreement's language where there is one |
| Appendices | contracts | `manage_contract_appendix` — the numbered Bilagor the body references (a rendered appendix template, inline text or a file); the signature covers them, so a signed appendix can no longer be changed or removed — an amendment is a NEW appendix |
| Send | contracts + email | `send_contract_for_signature` — issues the link AND mails the counterparty, answering `email_sent` / `email_error` (`email: false` only issues the link); `comms-send` handler `contract_email` (fragment wrapped in the operator's branded shell, `expects_reply: true`) |
| Sign | contracts | `contract-sign` edge function — public token page, no login |
| Service | subscriptions | `create_subscription_from_contract` (idempotent, stamps `provider='contract'`); `create_service_from_contract` is the agent's repair door for a signed contract without a service |
| Portal | account | `_shared/provision-portal-account.ts` → invite mail via `email-send` → `/account/activate` |
| Support | tickets | Ticket carries `subscription_id`, so support sees service + contract + SLA at once |
| Delivery | subscriptions | `mark_service_delivered` (Subscriptions → Mark as delivered): the delivery date, and the start of the invoicing |
| Billing | contracts + invoicing | pg_cron `enqueue-contract-billing-tasks` (04:05 UTC) → work queue → `generate_contract_invoice`; `preview_contract_invoice` is what the agreement's page shows |
| Invoice mail | contracts + email | automation *Agreement invoice to the customer* on `contract.invoiced` → `send_contract_invoice`, once per invoice (`invoices.emailed_at`) |

## How it works in practice

### The work story (telco shape)

A prospect asks for two fibre connections and a mobile plan. The salesperson
works the lead, the deal on it is theirs automatically, and the quote carries
the product lines and the price. When the customer says yes, the quote becomes a
contract: the agreed lines are written into §4 of the agreement and the
commitment term into §5 — nothing is retyped. "Send for signature" emails the
signing link (from the operator's own domain and mailbox, not the app origin),
and the customer signs on a public token page without any account.

The signature is the event that creates everything downstream: the service row
appears (what they hold, its term, its next invoice), a portal account is
created and invited so the customer can set a password on a locked-email page,
and from **My services** they can raise a ticket against that exact service.
Support opens the ticket and sees the service, the agreement it came from and
the SLA in one place.

### The one-invoicer rule

The decision with money in it, made structural. Two local billers exist:

| Biller | Bills | Marker |
|---|---|---|
| `generate_contract_invoice` | contracts with `billing_enabled` | — |
| `subscription-billing-cron` | subscriptions where `provider = 'manual'` | filter in the cron |

A contract-born service is stamped `provider = 'contract'`, so the subscription
cron never picks it up — **the contract keeps billing and nothing double-bills.**
A guardrail (`src/lib/__tests__/service-chain.guardrails.test.ts`) fails if the
cron's filter ever widens or the birth function stops stamping `'contract'`.

### From delivery to invoice

Delivery starts the invoicing (2026-12-15); nobody switches it on or types a
date. `_contract_invoice_lines` is the one answer to what is due, read by the
invoice, the preview on the agreement and the sweeps:

- One line per delivered service. A service awaiting delivery is not invoiced.
- The first delivery sets the agreement's first invoice date. A later date
  already written on the agreement is kept: it was promised to the customer.
- A service delivered later is on the next invoice, from its delivery day. When
  the next invoice is more than a month away it gets one of its own.
- The agreement's amount rules. Each service has its own price while the prices
  add up to it; an amount agreed on afterwards is shared out in proportion.
- The quote's one-off fees are on the first invoice, at the agreement's VAT
  rate, unless the quote was invoiced by itself or names no recurring line.
- The invoice carries the agreement's company, so the invoice basis
  (`list_invoice_basis`) has the customer's organisation number.

An agreement without a recurring fee, or without services, is not started by a
delivery. One that invoiced before this rule goes on as it was.

### Idempotency & failure behaviour

- One service per recurring line of the agreement's quote, with the line's name,
  product, variant and price (`_quote_service_lines`, 2026-12-15), so a case is
  about one of them and each is delivered on its own. The agreement bills the
  sum; the services never invoice. When the agreement has no quote, or bills
  another amount than several lines add up to, it is one service at the
  agreement's price: there is no price per line to give.
- `create_subscription_from_contract` is idempotent: a unique index on
  `subscriptions(contract_id, contract_line)`, a lock on the agreement and an
  existing-row return mean a re-sign or a double fire cannot mint them again.
- `contract-sign` logs but never throws on service/portal failure: a service
  that failed to appear is a follow-up, a signature that failed is a lost deal.
- The portal invite is idempotent too — an existing account is granted the
  `customer` role, never re-invited — and reports honestly when no email
  provider is configured (account exists, here is the link to pass on).

### The portal entrance

- Gated by `customer_portal.enabled`, **not** by `allowSelfSignup`: the operator
  initiated this by handing the customer a contract; they did not self-register.
- The invite link lands on `/account/activate`, where the email is read from the
  invite session and shown **read-only** — the customer only chooses a password.
  A signup form here would let them type any address and orphan the invited
  account that holds their service.
- No valid invite session → an honest "link expired" dead end, never a form.

### Two dials, not two products

The ecommerce module is more than a webshop — its catalog feeds quotes and
contracts — so a service business runs it with the storefront **off**:

| Setting | Hides |
|---|---|
| `store.storefront` | cart and storefront chrome |
| `customer_portal.enabled` | the public account entrance |

Both default true. A shop instance sees zero change from this process, and the
account header icon sends staff to `/admin` instead of dropping a salesperson
among order history and wishlists.

### Coming from spreadsheets

- The signed PDF in a folder → an agreement with a number (`AGR-…`), linked to
  the quote it came from
- The "vad har kunden?"-Excel → the service row the customer sees themselves
- The support call that starts with "vilket abonnemang gäller det?" → a ticket
  already bound to the service
- The reminder to invoice the retainer → the contract billing cron

## Agent coverage

| Actor | What they run |
|---|---|
| 👤 Manual | Drafting the agreement, pressing send, signing (customer) |
| 🤖 FlowPilot | Quote → contract drafting, sending for signature, billing crons, renewal checks |
| 🔗 External agent | Same over MCP (`manage_quote`, `manage_contract`, `send_contract_for_signature`, subscription skills) |

## Known gaps

- ✅ 2026-12-16: the draft asks for the customer's org number and address when
  the template prints them and the company has none (`contract_draft_asks`),
  and the company keeps them. A contact without a company gets them in the
  agreement's own text; an appendix reads the company, so its bracket stays
  open and stops the send until a person decides it.
- ✅ The chain fires on signature; for a signed, active contract that has no
- ✅ **Payment reminders go out (2026-12-17)** — the agreement's switch was read by a loop nothing scheduled. `claim_contract_invoice_reminders` is the rule (the agreement's plan, default 7 and 14 days after the due date; never a burst, never in hindsight, never twice within two days), `send_contract_invoice_reminders` the skill, and the automation "Payment reminders on agreement invoices" runs it every morning through the invoice mail rail.
- ✅ **An agreement straight from the deal (2026-12-17)** — where the order is the offer, no quote is needed: `manage_contract create` with `deal_id` (or "Draft agreement" on the deal) copies the deal's lines to the agreement (`contracts.line_items`). The copy is the price table in the text, the recurring fee, one service per recurring line and the one-off fees on the first invoice — read through `_contract_agreed_lines`, which answers the quote's lines for an agreement on a quote. Sent moves the deal to Negotiation; signed wins it.
- ✅ **The delivery phase says who is told what (2026-12-17)** — the business's notice of a signature names the services to deliver and links to the deal; a waiting service is marked delivered on the deal; `subscription.delivered` (a trigger on the row) runs the automation "Delivery notice to the customer" → `send_service_delivered`: once per service, in the agreement's language, never for a delivery day more than three days back.
  service, an agent runs `create_service_from_contract` (idempotent, one
  service per recurring line it was signed with — its quote's, or its own from a deal; refuses an unsigned or terminated one).
- Service **changes** (add a line mid-term) still go through the contract, not
  through `change_subscription` — proration applies to `provider='manual'` rows.
- Portal opens on an overview (what waits for the customer, what they hold) with
  `/account/agreements`, `/account/invoices`, services and tickets; no
  self-service upgrade/termination.
- Cancellation of a contract does not yet close the service row automatically.

## Related

- [Quote-to-Cash](./quote-to-cash.md) — the invoicing half
- [Subscribe-to-Renew](./subscribe-to-renew.md) — the recurring-revenue loop
- [Support-to-Resolution](./support-to-resolution.md) — what happens after the ticket
