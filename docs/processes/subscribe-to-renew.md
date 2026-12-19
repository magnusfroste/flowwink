---
title: "Subscribe-to-Renew"
category: processes
description: A B2B customer signs a monthly plan billed by invoice. 
---

# Subscribe-to-Renew

> From signup to recurring revenue: bill on cycle, handle changes with proration,
> chase failures, win back churn. The recurring-revenue mirror of Quote-to-Cash.

**Problem it solves:** Recurring revenue leaks silently — invoice dates in an Excel, failed cards nobody chases, churn nobody explains — this process bills every cycle on time, escalates failed payments by itself, and records why customers leave.

**Maturity level:** L3 — Operational (manual/invoice-billed subs end-to-end; card subs via Stripe webhooks)
**Status:** ✅ Core loop live · proration shipped 2026-06-12

## Flow

```mermaid
flowchart TD
    A["Signup"] --> B["Subscription created — stripe or manual<br/>create_manual_subscription / Stripe checkout"]
    B --> C["Bill each cycle<br/>billing cron → generate_subscription_invoice"]
    C --> D["Renewal"]
    B --> E["Mid-cycle change with proration<br/>change_subscription: upgrade → adjustment invoice, downgrade → credit"]
    E --> C
    C --> F["Dunning on failed payment<br/>flag_at_risk_subscriptions, send_dunning_reminders"]
    F --> G["Churn — reason + NPS recorded<br/>record_churn_reason"]
    G --> H["Win-back campaigns<br/>manage_winback_campaign"]
    H --> D

    classDef agent fill:#eef2ff,stroke:#6366f1,color:#312e81;
    class B,C,E,F,G,H agent
```

*🟦 = agent-runnable step (see Agent coverage below)*

## Participating modules & skills

| Step | Module | Skills / functions |
|---|---|---|
| Create | subscriptions | `create_manual_subscription` (B2B invoice-billed), Stripe webhooks (card) |
| Bill on cycle | subscriptions + invoicing | `subscription-billing-cron` → `generate_subscription_invoice` |
| Mid-cycle change | subscriptions | `change_subscription` — prorated by remaining days; upgrade → draft adjustment invoice, downgrade → credit on `metadata.last_change` |
| Collect | invoicing + reconciliation | `send_dunning_reminders`, `record_invoice_payment` (a reconciled bank transaction marks the invoice paid by trigger) |
| Risk & churn | subscriptions | `flag_at_risk_subscriptions`, `record_churn_reason`, `upcoming_renewals` |
| Win back | subscriptions | `manage_winback_campaign`, `list_winback_campaigns` (offer + email per churn segment) |
| Report | subscriptions | `subscription_mrr` (MRR/ARR/churn) |

## How it works in practice — the recurring loop

*The adopter lens (see [README](./README.md) § The adopter layer). This is the
canonical home for the subscription and dunning state machines — module docs
link here and never restate them.*

### The work story

A B2B customer signs a monthly plan billed by invoice. The admin (or agent)
creates the subscription once — price, quantity, payment terms, start date —
and never thinks about invoice dates again: a daily cron finds every active
manual subscription whose next invoice date has arrived and generates the
cycle invoice (as a draft for review, or issued directly if the subscription
is set to auto-finalize), then advances the period and the next invoice date.
Mid-cycle the customer adds two seats: one call computes the remaining-days
fraction and issues a prorated adjustment invoice; a downgrade instead records
a credit to apply next cycle. Card-billed subscriptions live in Stripe — when
a charge fails, a dunning ladder opens automatically and escalates over two
weeks until the payment recovers or the subscription is cancelled. When a
customer does churn, the reason (and NPS) is recorded, and a win-back campaign
holds the offer to bring them back.

### State machines

**`subscriptions.status`**

| Status | Meaning | Moved forward by | What the transition does |
|---|---|---|---|
| `active` | Billing on cycle | admin / agent (`create_manual_subscription`) or Stripe checkout | Manual create sets price, terms, and `next_invoice_date`. Each cycle the billing cron calls `generate_subscription_invoice`: creates the `SUB-…` invoice (draft, or `sent` when `auto_finalize`), advances the period + `next_invoice_date`. `change_subscription` (active only): upgrade → prorated draft adjustment invoice (`SUB-ADJ-…`), downgrade → credit recorded on the subscription for next cycle |
| `canceled` | Terminated | admin (`cancel_manual_subscription`) or Stripe | Stamps `canceled_at`/`ended_at`, clears `next_invoice_date` (no more cycle invoices), emits a churn event — the moment to `record_churn_reason` |
| `trialing` | In a trial period | admin / agent (`create_manual_subscription` with trial days, or a plan's `trial_days`) or Stripe | The first invoice is pushed to the trial end; the daily *Trial Conversion* automation (`run_trial_conversions`, 05:00 — before billing at 05:30) flips an ended trial to `active` and billing starts |
| `past_due`, `paused`, `unpaid`, `incomplete`, `incomplete_expired` | Card-subscription states | Stripe webhooks (mirrored) | No local transition writes these for manual subscriptions; `past_due`/low health flips `at_risk = true` via the `flag_at_risk_subscriptions` sweep |

**`dunning_sequences.status`** (card subscriptions; one ladder per failed payment)

| Status | Meaning | Moved forward by | What the transition does |
|---|---|---|---|
| `active` | Chasing a failed charge | Stripe webhook on `invoice.payment_failed` | Opens (or restarts) the ladder with MRR-at-risk computed; the cron then walks the steps: **day 0** gentle notice, **day 3** reminder, **day 7** urgent, **day 10** final + a CRM task for a human when ≥ 500/month is at risk, **day 14** cancel in Stripe |
| `recovered` | Customer paid | Stripe webhook on payment success (or the cron seeing the sub active again) | Stops the ladder, stamps `recovered_at` |
| `failed` | Ladder exhausted | dunning cron | Day-14 step cancels the subscription in Stripe and closes the sequence |
| `paused` / `cancelled` | — | ⚠️ in schema, **transition not yet wired** | — |

Invoice-billed subscriptions are chased on the invoice instead:
`invoice_overdue_check` flips an overdue cycle invoice `sent` → `overdue`, and
the reminder run (`send_dunning_reminders`, every morning) e-mails the customer
on the days of the business's plan — an invoice the customer was e-mailed, and
whose subscription has no dunning sequence open (see Quote-to-Cash § invoice
state machine). A cycle invoice that was never e-mailed is held back, and the
run's answer says so.

Win-back: campaigns (offer type, discount, email) are managed via
`manage_winback_campaign` with an `active` flag; the per-customer send log
(`subscription_winback_sends`: queued → sent | simulated | failed → opened → converted)
is written by `send_winback_campaign`, which mails churned (canceled) subscribers
who have not had the campaign yet — one send per subscriber per campaign, dry run
available. `simulated` means no e-mail provider was configured.

### Who does what

See the Agent coverage table below — creation, cycle billing, proration,
at-risk sweeps and reporting are agent-runnable; cancelling a manual
subscription and reviewing draft cycle invoices require an admin.

### Coming from spreadsheets

- The renewals-Excel with hand-maintained invoice dates → `next_invoice_date` + the daily billing cron (nothing to remember)
- The "ring kunder som inte betalat"-list → the dunning ladder, with an automatic CRM task at day 10 for high-value accounts
- The proration math in a pocket calculator → `change_subscription` computes the remaining-days fraction and issues the adjustment for you
- The churn-lista with a "varför?"-column → `record_churn_reason` (+NPS) feeding win-back campaigns
- The MRR tab someone rebuilt every quarter → `subscription_mrr`, always current

### Where the subscription came from — the three provenances

| `provider` | Born by | Billed by |
|---|---|---|
| `stripe` | Stripe checkout | Stripe |
| `manual` | `create_manual_subscription` | `subscription-billing-cron` |
| `contract` | signing an agreement (`create_subscription_from_contract`) | `contract-billing-cron` — **never** the subscription cron |

The **one-invoicer rule**: a contract-born service is stamped
`provider='contract'` and the subscription cron filters on `'manual'` only, so
nothing double-bills. The full chain (quote → contract → sign → service → portal
→ ticket) is documented in [Sign-to-Serve](./sign-to-serve.md).

Consequences worth knowing: the "Customer portal" row action is Stripe-only (it
opens Stripe's hosted billing portal, which a contract service has no customer
for) — a contract-born row offers "View contract" instead; and `change_subscription`
proration applies to `manual` rows, while a contract service changes through the
agreement.


## Agent coverage

| Actor | What they run |
|---|---|
| 👤 Manual | Subscriptions admin UI, invoice review |
| 🤖 FlowPilot | billing cron, dunning, at-risk sweeps, renewal outreach |
| 🔗 External agent | full loop over MCP (create/change/report skills) |

## Known gaps (tracked in parity scorecards)

- ✅ `subscriptions.proration` — engine shipped + Stage-3-verified; the admin
  changes quantity/price from the subscription (`ChangePlanDialog` on the
  Subscriptions page, running `change_subscription`).
- `invoicing.recurring` — recurring engine exists for subscription-billed
  invoices; standalone recurring invoices (no subscription) not yet.
- ✅ **Plan templates shipped** — `subscription_plans` (reusable name/price/interval/
  features); a subscription can be created from a plan_id that fills
  product_name/unit_amount_cents/billing_interval.
- ✅ **Trial → paid conversion** — `trial_end` + `status='trialing'`; the daily
  *Trial Conversion* automation (`run_trial_conversions`) flips an ended trial to
  active and starts billing (trial days-remaining shown in the list).
- ✅ **Commitment / lock-in periods** — `commitment_months`/`commitment_end`;
  cancellation before term end is flagged as early-termination with remaining commitment.
- ✅ **Usage-based billing shipped (2026-09-19)** — a subscription carries METERS
  (`manage_usage_meter`: metric, price per unit, quantity included per period) and
  usage records (`record_subscription_usage`, idempotent on a key). The next
  subscription invoice adds the unbilled usage as its own lines and stamps the
  records; billed usage is final. No meter, no usage — a price is never guessed.
  Admin: row menu → *Usage & meters*. Read it with `subscription_usage_summary`.
- ✅ **Cohort retention shipped (2026-09-19)** — `subscription_cohort_retention`,
  and the card under *Renewals & Risk*. Months that have not happened yet are
  absent, not 100 %.
- Remaining gap: seat auto-scaling — see
  `docs/parity/capabilities/subscriptions.json`.
