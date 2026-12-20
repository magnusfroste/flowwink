import { z } from 'zod';
import type { SkillSeed, AutomationSeed } from '@/lib/module-bootstrap';
import { defineModule } from '@/lib/module-def';
import { supabase } from '@/integrations/supabase/client';

const inputSchema = z.object({
  action: z.enum(['list', 'mrr', 'churn']).default('list'),
  status: z.string().optional(),
  limit: z.number().optional(),
});
const outputSchema = z.object({
  success: z.boolean(),
  data: z.any().optional(),
  error: z.string().optional(),
});
type Input = z.infer<typeof inputSchema>;
type Output = z.infer<typeof outputSchema>;

/**
 * Subscriptions — recurring billing lifecycle.
 *
 * Provider-agnostic (Stripe today, Paddle next). Mirrors provider state
 * via webhooks into the `subscriptions` table so FlowWink owns visibility,
 * MRR, churn and self-service customer flows.
 */
// ── Bundled skill definitions (migrated from setup-flowpilot) ──
const SUBSCRIPTIONS_SKILLS: SkillSeed[] = [
  {
    name: 'list_subscriptions',
    description: 'List recurring subscriptions with filters. Use when: admin asks "who is subscribed?", reviewing billing, auditing customer base. NOT for: one-off orders (lookup_order); MRR/ARR aggregates (subscription_mrr).',
    category: 'commerce',
    handler: 'edge:subscriptions',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'list_subscriptions',
        description: 'List subscriptions, optionally filtered by status (active, trialing, past_due, canceled). Rows include quantity and billing_interval_count so per-subscription amounts reconcile with subscription_mrr.',
        parameters: {
          type: 'object',
          properties: {
            status: {
              type: 'string',
              description: 'Filter by status: active | trialing | past_due | canceled | unpaid',
            },
            limit: {
              type: 'number',
              description: 'Max rows (default 50, max 200)',
            },
          },
        },
      },
    },
  },
  {
    name: 'subscription_mrr',
    description: 'Compute current MRR, ARR, active subscriber count, and 30-day churn. Use when: reviewing recurring revenue, weekly briefings, business health checks. NOT for: listing individual subs (list_subscriptions).',
    category: 'commerce',
    handler: 'edge:subscriptions',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'subscription_mrr',
        description: 'Returns aggregated recurring revenue metrics: MRR, ARR, active subscriber count, churn 30d.',
        parameters: { type: 'object', properties: {} },
      },
    },
  },
  {
    name: 'upcoming_renewals',
    description: 'List subscriptions renewing within N days. Use when: planning outreach, weekly briefing on renewals, identifying win-back candidates with cancel_at_period_end. NOT for: aggregate MRR (subscription_mrr) or risk flagging (flag_at_risk_subscriptions).',
    category: 'commerce',
    handler: 'rpc:upcoming_renewals',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'upcoming_renewals',
        description: 'Subscriptions renewing within p_days_ahead days (default 7).',
        parameters: {
          type: 'object',
          properties: { p_days_ahead: { type: 'number', description: 'Window in days (default 7, max 90)' } },
        },
      },
    },
  },
  {
    name: 'flag_at_risk_subscriptions',
    description: 'Sweep subscriptions and flag at-risk ones (past_due, scheduled cancel, low health). Use when: daily health check, before sending win-back. NOT for: reading current at-risk list (use list_subscriptions with status=past_due).',
    category: 'commerce',
    handler: 'rpc:flag_at_risk_subscriptions',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'flag_at_risk_subscriptions',
        description: 'Marks subscriptions with at_risk=true based on payment status, cancellation, and health score.',
        parameters: { type: 'object', properties: {} },
      },
    },
  },
  {
    name: 'record_churn_reason',
    description: 'Record why a customer churned (reason category + free-text feedback + NPS). Use when: customer cancels via portal, exit survey returned. NOT for: technical cancellation (use Stripe customer-portal flow).',
    category: 'commerce',
    handler: 'rpc:record_churn_reason',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'record_churn_reason',
        description: 'Stores a structured churn reason for a subscription.',
        parameters: {
          type: 'object',
          required: ['p_subscription_id', 'p_reason'],
          properties: {
            p_subscription_id: { type: 'string', format: 'uuid' },
            p_reason: { type: 'string', enum: ['too_expensive','missing_feature','switched_competitor','no_longer_needed','poor_support','technical_issues','temporary_pause','other'] },
            p_feedback: { type: 'string' },
            p_nps_score: { type: 'number', minimum: 0, maximum: 10 },
            p_would_return: { type: 'boolean' },
          },
        },
      },
    },
  },
  {
    name: 'manage_winback_campaign',
    description: 'Create or update a win-back campaign (the offer + email shown to churned/at-risk subscribers). Use when: setting up a retention offer after a churn event, or editing an existing one. NOT for: listing campaigns (list_winback_campaigns) or recording churn (record_churn_reason).',
    category: 'commerce',
    handler: 'db:subscription_winback_campaigns',
    scope: 'internal',
    trust_level: 'notify',
    tool_definition: {
      type: 'function',
      function: {
        name: 'manage_winback_campaign',
        description: 'CRUD for win-back campaigns. action=create needs name; set the offer (offer_type/discount_percent) + email_subject/email_body.',
        parameters: {
          type: 'object',
          properties: {
            action: { type: 'string', enum: ['create', 'update', 'list'] },
            id: { type: 'string', description: 'Campaign UUID — required for update.' },
            name: { type: 'string' },
            description: { type: 'string' },
            trigger_type: { type: 'string', description: 'e.g. churn, payment_failed, at_risk' },
            offer_type: { type: 'string', description: 'e.g. discount, free_month, pause' },
            discount_percent: { type: 'number', description: '0–100' },
            discount_duration_months: { type: 'number' },
            email_subject: { type: 'string' },
            email_body: { type: 'string' },
            cta_url: { type: 'string' },
            active: { type: 'boolean' },
          },
          required: ['action'],
          'x-action-required': { create: ['name'], update: ['id'] },
        },
      },
    },
    instructions: 'Create the offer with a name + email_subject/email_body + discount_percent. list_winback_campaigns reads them; send it to churned subscribers with send_winback_campaign (which logs every send).',
  },
  {
    name: 'send_winback_campaign',
    description: 'Send a win-back campaign\'s e-mail to churned (canceled) subscriptions that have not received it yet, and log each send in subscription_winback_sends (sent / simulated when no e-mail provider / failed). Use when: running a retention offer after churn; following up a churn wave; checking who already got an offer (dry_run). NOT for: creating or editing the offer (manage_winback_campaign); dunning on unpaid invoices (send_dunning_reminders).',
    category: 'commerce',
    handler: 'internal:send_winback_campaign',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'send_winback_campaign',
        description: 'Send a win-back campaign to churned subscribers who have not had it, logging each send. dry_run lists who would get it.',
        parameters: {
          type: 'object',
          required: ['campaign_id'],
          properties: {
            campaign_id: { type: 'string', format: 'uuid', description: 'The campaign (list_winback_campaigns)' },
            subscription_ids: { type: 'array', items: { type: 'string', format: 'uuid' }, description: 'Only these canceled subscriptions (default: all canceled, newest first)' },
            limit: { type: 'number', description: 'Max recipients this run (default 50, max 500)' },
            dry_run: { type: 'boolean', description: 'true = list who would receive it, send nothing' },
          },
        },
      },
    },
    instructions: 'The campaign must be active with email_subject and email_body. Body merge fields: {{customer_name}}, {{discount_percent}}, {{cta_url}}. A subscription never gets the same campaign twice (the send log is the dedupe). Status simulated means no e-mail provider is configured — nobody received it; configure Resend/SMTP and run again only for those rows if needed.',
  },
  {
    name: 'list_winback_campaigns',
    description: 'List configured win-back campaigns (active or all). Use when: choosing which offer to send, auditing win-back program. NOT for: creating/editing a campaign (manage_winback_campaign) or sending it.',
    category: 'commerce',
    handler: 'db:subscription_winback_campaigns',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'list_winback_campaigns',
        description: 'Lists subscription_winback_campaigns rows.',
        parameters: {
          type: 'object',
          properties: {
            active_only: { type: 'boolean', description: 'Only return active=true campaigns' },
            limit: { type: 'number' },
          },
        },
      },
    },
  },
  {
    name: 'manage_subscription_plan',
    description: 'CRUD for reusable subscription plan templates (name/price/interval/trial/commitment). Use when: defining or changing the plans customers subscribe to. NOT for: creating a customer subscription (use create_manual_subscription, optionally with a plan).',
    category: 'subscriptions',
    handler: 'rpc:manage_subscription_plan',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'manage_subscription_plan',
        description: 'List/get/create/update/deactivate reusable subscription plans (subscription_plans). Prices in minor units (öre).',
        parameters: {
          type: 'object',
          required: ['action'],
          properties: {
            action: { type: 'string', enum: ['list', 'get', 'create', 'update', 'deactivate'] },
            plan_id: { type: 'string', description: 'Required for get/update/deactivate' },
            name: { type: 'string', description: 'Plan name (required for create)' },
            description: { type: 'string' },
            product_name: { type: 'string', description: 'Defaults to name' },
            unit_amount_cents: { type: 'integer', description: 'Price per period in öre (required for create)' },
            currency: { type: 'string', description: 'Defaults to the business currency (get_business_home)' },
            billing_interval: { type: 'string', enum: ['day', 'week', 'month', 'year'], description: 'Default month' },
            billing_interval_count: { type: 'integer', description: 'Default 1' },
            trial_days: { type: 'integer', description: 'Default 0' },
            commitment_months: { type: 'integer', description: 'Lock-in period, default 0' },
            features: { type: 'array', items: { type: 'string' } },
            is_active: { type: 'boolean' },
          },
        },
      },
    },
  },
  // ── Manual / invoice-driven subscriptions (B2B) ──
  {
    name: 'mark_service_delivered',
    description: 'Mark a service born from a signed agreement as delivered, and start invoicing the agreement. Use when: the customer\'s service is installed or switched on ("the fibre is live", "levererad") and its subscription has status provisioning. NOT for: creating the service (create_service_from_contract), a subscription without an agreement (create_manual_subscription, active from birth), invoicing right now (generate_contract_invoice).',
    category: 'commerce',
    handler: 'rpc:mark_service_delivered',
    scope: 'internal',
    trust_level: 'notify',
    tool_definition: {
      type: 'function',
      risk: 'medium',
      function: {
        name: 'mark_service_delivered',
        description: 'A service under delivery is delivered; the agreement starts to invoice it from that day.',
        parameters: {
          type: 'object',
          properties: {
            p_subscription_id: { type: 'string', description: 'UUID of the subscription (list_subscriptions returns it)' },
            p_delivered_on: { type: 'string', description: 'The day the customer got it, YYYY-MM-DD. Default today; never a future date.' },
            p_start_billing: { type: 'boolean', description: 'false = do not start invoicing the agreement. Default true.' },
          },
          required: ['p_subscription_id'],
        },
      },
    },
    instructions: 'Only a person who knows can say that a service is delivered: never conclude it from an agreement or a date. A product that defines required delivery fields is not delivered while one is empty: the call is refused naming them — fill them in with set_service_delivery_facts first. The answer says what happened to the invoicing under billing: started (the first invoice is made the next morning and e-mailed to the customer), joins (the agreement already invoices: this service is on the next invoice, from its delivery day), off, no_recurring_fee, invoicing_off, agreement_not_active. An agreement with a later billing_next_date keeps it. Delivery cannot be undone.',
  },
  {
    name: 'set_service_delivery_facts',
    description: 'Fill in a service\'s delivery details — the fields its product defines (delivery_fields), such as an assigned IP address, gateway, subnet, DNS servers or a hand-over point. Use when: a technician or the customer gives the values of a delivery ("the customer got 192.0.2.10/30, gateway .9"), or before mark_service_delivered refuses for missing details. NOT for: defining which fields a product has (manage_product delivery_fields), network provisioning or documentation.',
    category: 'commerce',
    handler: 'rpc:set_service_delivery_facts',
    scope: 'internal',
    trust_level: 'notify',
    tool_definition: {
      type: 'function',
      risk: 'low',
      reversible: true,
      reversal: 'set_service_delivery_facts with the earlier value, or an empty value to clear the field',
      function: {
        name: 'set_service_delivery_facts',
        description: 'Merge values into a service\'s delivery details, by field key. An empty value clears that field.',
        parameters: {
          type: 'object',
          properties: {
            p_subscription_id: { type: 'string', description: 'UUID of the service (subscription)' },
            p_facts: { type: 'object', description: 'Field key → value, e.g. {"ip_address": "192.0.2.10/30", "gateway": "192.0.2.9"}. get_service_delivery_facts lists the keys.' },
          },
          required: ['p_subscription_id', 'p_facts'],
        },
      },
    },
    instructions: 'The keys are the product\'s delivery_fields (get_service_delivery_facts answers them with their type and current value). Values are checked by type: ip takes an address or network, several separated by commas (DNS); number, date (YYYY-MM-DD) and choice (one of its options) likewise; a key the product does not have is refused and the answer names the keys it has. Values are merged: only the keys you send change. The answer is the service\'s fields with values and missing_for_delivery — the required fields still empty, which keep mark_service_delivered from delivering. Fields marked customer_visible are shown to the customer in the portal.',
  },
  {
    name: 'get_service_delivery_facts',
    description: 'Read a service\'s delivery details: every field its product defines, with type, whether it is required and shown to the customer, and its value. Use when: someone asks what IP, gateway or hand-over point a customer\'s service has, or before filling the details in. NOT for: listing services (list_subscriptions), the product\'s definition alone (manage_product get).',
    category: 'commerce',
    handler: 'rpc:service_delivery_facts',
    scope: 'internal',
    trust_level: 'auto',
    tool_definition: {
      type: 'function',
      function: {
        name: 'get_service_delivery_facts',
        description: 'A service\'s delivery fields with their values, and which required ones are still empty.',
        parameters: {
          type: 'object',
          properties: {
            p_subscription_id: { type: 'string', description: 'UUID of the service (subscription)' },
          },
          required: ['p_subscription_id'],
        },
      },
    },
  },
  {
    name: 'create_manual_subscription',
    description: 'Create a recurring subscription billed by invoice (not via Stripe card). Use when: B2B customer signs a service plan paid by invoice (telecom plans, retainers, hosted services). NOT for: online card checkout (use Stripe checkout flow instead).',
    category: 'commerce',
    handler: 'rpc:create_manual_subscription',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'create_manual_subscription',
        description: 'Register a recurring subscription billed by invoice. Generates first invoice on start_date via daily cron.',
        parameters: {
          type: 'object',
          properties: {
            customer_email: { type: 'string', description: 'Billing email (required)' },
            customer_name: { type: 'string' },
            product_name: { type: 'string', description: 'Plan label, e.g. "Business Mobile 100GB"' },
            unit_amount_cents: { type: 'integer', description: 'Price per period in minor units (e.g. 19900 = 199.00)' },
            currency: { type: 'string', description: 'ISO 4217, default EUR' },
            billing_interval: { type: 'string', enum: ['day','week','month','year'], description: 'Default month' },
            billing_interval_count: { type: 'integer', description: 'Default 1; e.g. 3 for quarterly when interval=month' },
            quantity: { type: 'integer', description: 'Default 1' },
            payment_terms: { type: 'string', enum: ['invoice_30','invoice_14','invoice_7','direct_debit','manual','prepaid_card'], description: 'Default invoice_30' },
            start_date: { type: 'string', description: 'YYYY-MM-DD, default today' },
            billing_contact_email: { type: 'string', description: 'B2B AP/AR contact, optional' },
            po_number: { type: 'string', description: 'Customer PO reference, optional' },
            product_id: { type: 'string', description: 'Existing products.id, optional' },
            auto_finalize: { type: 'boolean', description: 'When true, generated invoices are issued as `sent` immediately by the daily billing cron. Default false (drafts for manual review).' },
          },
          required: ['customer_email','customer_name','product_name','unit_amount_cents'],
        },
      },
    },
  },
  {
    name: 'generate_subscription_invoice',
    description: 'Generate the next due invoice for a manual subscription. Use when: ad-hoc billing run, customer requested immediate invoice, testing. NOT for: stripe-billed subscriptions (Stripe handles those). Normally the daily cron handles this automatically.',
    category: 'commerce',
    handler: 'rpc:generate_subscription_invoice',
    scope: 'internal',
    instructions:
      'IDEMPOTENT PER PERIOD: the RPC refuses with "not due: next invoice date is <date>" when the subscription has already been invoiced through the current period (next_invoice_date in the future) — this is the double-billing guard, not an error to retry. One call per billing period. On success it creates the invoice (draft, or sent when auto_finalize) and advances next_invoice_date from the DUE date (billing anniversary preserved even when run late). To bill again immediately for testing, cancel and recreate the subscription instead of forcing a second call. USAGE: unbilled usage on the subscription\'s meters (record_subscription_usage) is added as its own lines, minus the quantity each meter includes; the answer carries usage_cents and the records are stamped with the invoice.',
    tool_definition: {
      type: 'function',
      function: {
        name: 'generate_subscription_invoice',
        description: 'Create the next due invoice from a manual subscription and advance next_invoice_date. Refuses when the current period is already invoiced (next_invoice_date in the future).',
        parameters: {
          type: 'object',
          properties: {
            subscription_id: { type: 'string', description: 'UUID of the subscription' },
            tax_rate: { type: 'number', description: 'Override default tax rate (e.g. 0.25 = 25%)' },
            due_in_days: { type: 'integer', description: 'Override payment terms (days until due)' },
          },
          required: ['subscription_id'],
        },
      },
    },
  },
  {
    name: 'manage_usage_meter',
    description: 'Define or change a usage meter on a subscription: the metric name, the price per unit and the quantity included per invoice period. Use when: a plan bills by consumption on top of its fixed fee — API calls, storage, support hours, SMS. NOT for: the fixed recurring amount or seat count (change_subscription), or recording consumption (record_subscription_usage).',
    category: 'commerce',
    handler: 'rpc:manage_usage_meter',
    scope: 'internal',
    trust_level: 'notify',
    instructions:
      'One meter per (subscription, metric). Calling it again with the same p_metric UPDATES that meter — only the fields you send change. A new meter needs p_unit_amount_cents: the price per unit is never guessed. A price change applies to all usage not yet invoiced, because usage is priced when it is billed. p_included_quantity is per invoice period. p_is_active:false stops new usage being recorded; usage already recorded is still billed.',
    tool_definition: {
      type: 'function',
      function: {
        name: 'manage_usage_meter',
        description: 'Create or update a usage meter (metric, price per unit, included quantity) on a subscription.',
        parameters: {
          type: 'object',
          properties: {
            p_subscription_id: { type: 'string', description: 'UUID of the subscription' },
            p_metric: { type: 'string', description: 'Machine name, lowercase: api_calls, storage_gb, support_hours' },
            p_unit_amount_cents: { type: 'integer', description: 'Price per unit in cents, excluding VAT' },
            p_included_quantity: { type: 'number', description: 'Units included per invoice period before anything is charged (default 0)' },
            p_unit_label: { type: 'string', description: 'Shown on the invoice line: "calls", "GB", "h"' },
            p_is_active: { type: 'boolean' },
          },
          required: ['p_subscription_id', 'p_metric'],
        },
      },
    },
  },
  {
    name: 'record_subscription_usage',
    description: 'Record consumption against a subscription meter so it is billed on the next subscription invoice. Use when: reporting metered usage — API calls this week, GB stored, hours of support delivered. NOT for: one-off charges with no meter (create an invoice), changing the fixed fee or seats (change_subscription), or AI token logs (those are internal cost tracking).',
    category: 'commerce',
    handler: 'rpc:record_subscription_usage',
    scope: 'internal',
    trust_level: 'notify',
    instructions:
      'The meter must exist first (manage_usage_meter) — a usage record without a meter is refused, because the price lives on the meter. ALWAYS send p_idempotency_key when reporting from a job or a retry-prone source (e.g. "2026-09-week38"): the same key twice is the same record. A negative p_quantity corrects earlier usage that has not been invoiced yet; usage already on an invoice is final and is corrected with a negative record on the next one. The answer carries the unbilled totals per meter. generate_subscription_invoice (or the daily billing run) adds the unbilled usage as its own lines and answers usage_cents.',
    tool_definition: {
      type: 'function',
      function: {
        name: 'record_subscription_usage',
        description: 'Record metered usage on a subscription; billed on its next invoice.',
        parameters: {
          type: 'object',
          properties: {
            p_subscription_id: { type: 'string', description: 'UUID of the subscription' },
            p_metric: { type: 'string', description: 'The meter this usage belongs to' },
            p_quantity: { type: 'number', description: 'Units used (negative corrects unbilled usage)' },
            p_occurred_at: { type: 'string', description: 'ISO timestamp of the usage (default now)' },
            p_idempotency_key: { type: 'string', description: 'Same key twice = same record' },
            p_description: { type: 'string' },
          },
          required: ['p_subscription_id', 'p_metric', 'p_quantity'],
        },
      },
    },
  },
  {
    name: 'subscription_usage_summary',
    description: 'Read the usage meters of one subscription with the usage not yet invoiced and what it will cost. Use when: "what will the next invoice be?", checking a customer against their included quantity, before changing a meter price. NOT for: recurring revenue totals (subscription_mrr) or recording usage (record_subscription_usage).',
    category: 'commerce',
    handler: 'rpc:subscription_usage_summary',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'subscription_usage_summary',
        description: 'Meters and unbilled usage for one subscription.',
        parameters: {
          type: 'object',
          properties: { p_subscription_id: { type: 'string', description: 'UUID of the subscription' } },
          required: ['p_subscription_id'],
        },
      },
    },
  },
  {
    name: 'subscription_cohort_retention',
    description: 'Cohort retention for subscriptions: of those that started in each month, how many are still running 1, 2, 3 … months later. Use when: "how well do we retain subscribers?", comparing the retention of recent start months, judging whether churn happens early or late. NOT for: current MRR or 30-day churn (subscription_mrr) or the list of at-risk customers (flag_at_risk_subscriptions).',
    category: 'commerce',
    handler: 'rpc:subscription_cohort_retention',
    scope: 'internal',
    instructions:
      'cohorts[].retained[k] = {month: k, active, pct}. Months that have not happened yet are ABSENT from retained — do not read a missing month as 100 % or as 0 %. A cohort is the month of commitment start, else trial start, else creation. Small cohorts swing wildly: quote the counts (active of started), not only the percentage.',
    tool_definition: {
      type: 'function',
      function: {
        name: 'subscription_cohort_retention',
        description: 'Monthly subscription cohorts with the share still active after k months.',
        parameters: {
          type: 'object',
          properties: { p_months: { type: 'integer', description: 'How many start months back (default 12, max 36)' } },
        },
      },
    },
  },
  {
    name: 'cancel_manual_subscription',
    description: 'Cancel a manual (invoice-billed) subscription. Use when: customer terminates B2B plan, account closed. NOT for: Stripe subscriptions (use Stripe customer portal or cancel_subscription).',
    category: 'commerce',
    handler: 'rpc:cancel_manual_subscription',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'cancel_manual_subscription',
        description: 'Cancel an invoice-driven subscription. Stops further invoicing.',
        parameters: {
          type: 'object',
          properties: {
            subscription_id: { type: 'string' },
            reason: { type: 'string', description: 'Free-text cancel reason for records' },
            effective_date: { type: 'string', description: 'YYYY-MM-DD, default today' },
          },
          required: ['subscription_id'],
        },
      },
    },
  },
  {
    name: 'change_subscription',
    description: 'Change quantity or unit price on a manual (invoice-billed) subscription with PRORATION: mid-period upgrades create a prorated adjustment invoice; downgrades record a credit (applied next cycle). Use when: customer adds/removes seats, plan price changes mid-period. NOT for: card subscriptions (change at the provider), cancellation (cancel_manual_subscription). Requires p_subscription_id plus p_new_quantity and/or p_new_unit_amount_cents.',
    category: 'commerce',
    handler: 'rpc:change_subscription',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'change_subscription',
        description: 'Update qty/price on a manual subscription; mid-period delta is prorated by remaining days — upgrade → draft adjustment invoice, downgrade → credit_cents recorded on metadata.',
        parameters: {
          type: 'object',
          required: ['p_subscription_id'],
          properties: {
            p_subscription_id: { type: 'string', format: 'uuid' },
            p_new_quantity: { type: 'number', description: '>= 1; omit to keep' },
            p_new_unit_amount_cents: { type: 'number', description: 'Omit to keep' },
            p_generate_adjustment: { type: 'boolean', description: 'Create the prorated draft invoice on upgrades (default true)' },
            p_tax_rate: { type: 'number', description: 'Tax rate for the adjustment (default 0.25)' },
          },
        },
      },
    },
    instructions: 'Manual-provider subscriptions only. Proration fraction = remaining days / period days from current_period_start/end (0 when unknown → no adjustment). Returns prorated_cents, adjustment_invoice_id (upgrades) or credit_cents (downgrades — apply on the next invoice; recorded under metadata.last_change). No negative invoices in v1.',
  },
  // ── Dunning (automated failed-payment recovery) ──
  {
    name: 'list_dunning_sequences',
    description: 'List dunning sequences (failed-payment recovery runs) with MRR at risk, sorted highest first. Use when: reviewing payment-failure recovery, weekly revenue-risk briefing, deciding whom to contact personally. NOT for: pausing/escalating a sequence (pause_dunning / escalate_dunning) or listing healthy subs (list_subscriptions).',
    category: 'commerce',
    handler: 'edge:subscriptions',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'list_dunning_sequences',
        description: 'Lists dunning_sequences with subscription context and total MRR at risk. The dunning-processor cron advances sequences every 30 minutes.',
        parameters: {
          type: 'object',
          properties: {
            status: { type: 'string', description: 'Filter: active (default) | paused | recovered | exhausted' },
            limit: { type: 'number', description: 'Max rows (default 50, max 200)' },
          },
        },
      },
    },
  },
  {
    name: 'pause_dunning',
    description: 'Pause an active dunning sequence for a subscription (stop retry emails for N days). Use when: customer promised to pay, dispute in progress, goodwill grace period. NOT for: permanently stopping recovery (cancel the subscription) or listing sequences (list_dunning_sequences).',
    category: 'commerce',
    handler: 'edge:subscriptions',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'pause_dunning',
        description: 'Pauses the active dunning sequence identified by subscription_id or sequence_id. The cron resumes it after pause_days.',
        parameters: {
          type: 'object',
          properties: {
            subscription_id: { type: 'string', description: 'Subscription UUID (alternative to sequence_id)' },
            sequence_id: { type: 'string', description: 'dunning_sequences UUID (alternative to subscription_id)' },
            reason: { type: 'string', description: 'Why the sequence is paused (audit trail)' },
            pause_days: { type: 'number', description: 'Days to pause (default 7, max 30)' },
          },
        },
      },
    },
    instructions: 'Provide subscription_id OR sequence_id. Only sequences in status=active can be paused; the action is recorded in dunning_actions.',
  },
  {
    name: 'escalate_dunning',
    description: 'Escalate a dunning sequence to its final step immediately (last-notice email + imminent cancellation). Works for card-billed subscriptions (Stripe opens the sequence on a failed payment) AND for invoice-billed ones: if the subscription is past_due/unpaid with an overdue unpaid invoice and has no sequence yet, one is opened from that invoice and escalated. Use when: repeated failures with no customer response, an invoice-billed subscription has gone unpaid past its due date, high-risk account needs resolution now. NOT for: gentle handling (pause_dunning), reviewing sequences (list_dunning_sequences), or invoice reminder emails to a customer who has no subscription (send_dunning_reminders).',
    category: 'commerce',
    handler: 'edge:subscriptions',
    scope: 'internal',
    trust_level: 'notify',
    tool_definition: {
      type: 'function',
      function: {
        name: 'escalate_dunning',
        description: 'Jumps the sequence (by subscription_id or sequence_id) to the final dunning step and triggers the processor immediately.',
        parameters: {
          type: 'object',
          properties: {
            subscription_id: { type: 'string', description: 'Subscription UUID (alternative to sequence_id)' },
            sequence_id: { type: 'string', description: 'dunning_sequences UUID (alternative to subscription_id)' },
            reason: { type: 'string', description: 'Why the sequence is escalated (audit trail)' },
          },
        },
      },
    },
    instructions: 'Provide subscription_id OR sequence_id. Escalation sets current_step=4 and runs the dunning-processor at once — the customer receives the final notice immediately, so use deliberately. INVOICE-BILLED SUBSCRIPTIONS: sequences used to be created only by stripe-webhook on a failed card payment, so a subscription on payment_terms invoice_30 never had one and this skill answered "no dunning sequence found". Now, when subscription_id is given and no sequence exists, the subscription must be past_due/unpaid AND have an overdue unpaid invoice (evidence, not assumption) — then a sequence is opened from that invoice (failure_code=invoice_overdue, mrr_at_risk from the subscription) and escalated. The reply carries opened_sequence:true when that happened. If either condition is missing the skill declines and says which one.',
  },

  {
    name: 'run_trial_conversions',
    description: 'Convert trial subscriptions whose trial period has ended into active subscriptions. Use when: running the daily trial sweep (the Trial Conversion automation calls this). Takes no arguments. NOT for: changing one subscription (manage_subscription).',
    category: 'subscriptions',
    handler: 'rpc:run_trial_conversions',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'run_trial_conversions',
        parameters: { type: 'object', properties: {} },
      },
    },
    instructions: 'Sweep RPC — idempotent: subscriptions already converted are skipped. Run before subscription invoicing so newly-active subscriptions are billed in the same cycle.',
  },

  {
    name: 'send_service_delivered',
    description: 'E-mail the customer that ONE service is delivered: which service, from which day, the agreement it belongs to, and that it is invoiced from that day when the agreement invoices. Sent once per service, in the agreement\'s language. Runs by itself when a service is marked as delivered (automation "Delivery notice to the customer"). Use when: the customer should be told again (resend) or the automation is off and a person asks for the notice. NOT for: marking the service delivered (mark_service_delivered — the notice follows by itself), the invoice (send_contract_invoice), or a service that is not delivered yet.',
    category: 'subscriptions',
    handler: 'edge:comms-send',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'send_service_delivered',
        description: 'E-mail the customer that one service is delivered — once.',
        parameters: {
          type: 'object',
          properties: {
            subscription_id: { type: 'string', description: 'UUID of the service (subscription_id from mark_service_delivered or list_subscriptions).' },
            resend: { type: 'boolean', description: 'true = send it again although the customer was already told, or although the delivery day is more than three days back. Default false.' },
          },
          required: ['subscription_id'],
        },
      },
    },
    instructions: 'The answer says what happened: sent "delivered" with emailed_to, or skipped with the reason — not_delivered, service_not_running, no_customer_email, already_told, delivered_long_ago (the delivery day is more than three days back: a correction of the records is not news; resend: true if the customer should hear it anyway). Without an e-mail provider the send is logged as simulated and reaches nobody (see check_integrations).',
  },
  {
    name: 'run_subscription_billing',
    description: 'Invoice every manual subscription whose next invoice date has arrived (runs trial conversions first). Use when: running the daily subscription billing sweep — the Subscription Billing automation calls this. Takes no arguments. NOT for: invoicing one subscription (generate_subscription_invoice); Stripe subscriptions, which Stripe bills itself.',
    category: 'subscriptions',
    handler: 'rpc:run_subscription_billing',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: { name: 'run_subscription_billing', parameters: { type: 'object', properties: {} } },
    },
    instructions: 'Sweep RPC, capped at 500 subscriptions per run. Idempotent: generate_subscription_invoice refuses a subscription whose next_invoice_date is in the future and rolls the date forward on success, so re-running the same day bills nobody twice. One failing subscription is reported in results[] and never stops the rest of the run.',
  },
];

const SUBSCRIPTIONS_AUTOMATIONS: AutomationSeed[] = [
  {
    name: 'Delivery notice to the customer',
    description: 'When a service is marked as delivered (by a person or an agent), e-mail the customer that it is delivered and from which day, in the agreement\'s language. Once per service; a delivery day entered more than three days back is not mailed. Switch this off if you tell customers about deliveries yourself.',
    trigger_type: 'event',
    trigger_config: { event: 'subscription.delivered' },
    skill_name: 'send_service_delivered',
    skill_arguments: { subscription_id: '{{event.payload.subscription_id}}' },
  },
  {
    name: 'Portal invitation for a new service',
    description: 'When a service is created by hand for a customer, invite the customer to the portal so they can see it, its invoices and their agreements. Once per address: a customer who already has an account is mailed nothing, a cancelled service invites nobody. A signed agreement invites its customer itself.',
    trigger_type: 'event',
    trigger_config: { event: 'subscription.created' },
    skill_name: 'invite_customer_to_portal',
    skill_arguments: { subscription_id: '{{event.payload.subscription_id}}' },
  },
  {
    name: 'Trial Conversion',
    description: 'Every day at 05:00, convert trial subscriptions whose trial period has ended into active subscriptions.',
    trigger_type: 'cron',
    trigger_config: { cron: '0 5 * * *', expression: '0 5 * * *' },
    skill_name: 'run_trial_conversions',
    skill_arguments: {},
  },

  {
    name: 'Subscription Billing',
    description: 'Every day at 05:30, invoice manual subscriptions whose next invoice date has arrived (trials are converted first).',
    trigger_type: 'cron',
    trigger_config: { cron: '30 5 * * *', expression: '30 5 * * *' },
    skill_name: 'run_subscription_billing',
    skill_arguments: {},
  },
];

export const subscriptionsModule = defineModule<Input, Output>({
  id: 'subscriptions',
  name: 'Subscriptions',
  version: '2.0.0',
  processes: ['quote-to-cash', 'subscribe-to-renew', 'sign-to-serve'],
  maturity: 'L3',
  description: 'Recurring revenue lifecycle — active customers, MRR, churn, dunning, renewals, win-back',
  requires: ['invoicing'],
  capabilities: ['data:read', 'data:write'],
  tier: 'extended',
  inputSchema,
  outputSchema,

  skills: [
    'send_winback_campaign',
    'list_subscriptions',
    'subscription_mrr',
    'upcoming_renewals',
    'flag_at_risk_subscriptions',
    'record_churn_reason',
    'manage_winback_campaign',
    'list_winback_campaigns',
    'mark_service_delivered',
    'create_manual_subscription',
    'generate_subscription_invoice',
    'cancel_manual_subscription',
    'change_subscription',
    'list_dunning_sequences',
    'pause_dunning',
    'escalate_dunning',
    'run_trial_conversions',
    'run_subscription_billing',
    'send_service_delivered',
  ],
  data: {
    tables: [
      'subscription_winback_sends',
      'subscription_winback_campaigns',
      'subscription_events',
      'subscription_churn_reasons',
      'subscriptions',
    ],
  },
  skillSeeds: SUBSCRIPTIONS_SKILLS,
  automations: SUBSCRIPTIONS_AUTOMATIONS,

  async publish(input: Input): Promise<Output> {
    try {
      const v = inputSchema.parse(input);
      if (v.action === 'mrr') {
        const { data, error } = await supabase
          .from('subscriptions')
          .select('unit_amount_cents, quantity, billing_interval, currency, status')
          .in('status', ['active', 'trialing']);
        if (error) throw error;
        const mrr = (data ?? []).reduce((sum, s: any) => {
          const monthly =
            s.billing_interval === 'year' ? (s.unit_amount_cents * s.quantity) / 12 :
            s.billing_interval === 'week' ? s.unit_amount_cents * s.quantity * 4.33 :
            s.billing_interval === 'day'  ? s.unit_amount_cents * s.quantity * 30 :
            s.unit_amount_cents * s.quantity;
          return sum + monthly;
        }, 0);
        return { success: true, data: { mrr_cents: Math.round(mrr), count: data?.length ?? 0 } };
      }

      if (v.action === 'churn') {
        const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
        const { count, error } = await supabase
          .from('subscriptions')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'canceled')
          .gte('canceled_at', since);
        if (error) throw error;
        return { success: true, data: { canceled_30d: count ?? 0 } };
      }

      const query = supabase
        .from('subscriptions')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(v.limit ?? 100);
      if (v.status) query.eq('status', v.status as any);
      const { data, error } = await query;
      if (error) throw error;
      return { success: true, data };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : 'Unknown error' };
    }
  },
});
