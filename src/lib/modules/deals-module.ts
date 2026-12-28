import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import type { SkillSeed } from '@/lib/module-bootstrap';
import { defineModule } from '@/lib/module-def';
import {
  DealModuleInput,
  DealModuleOutput,
  dealModuleInputSchema,
  dealModuleOutputSchema,
} from '@/types/module-contracts';

// ── Bundled skill definitions (migrated from setup-flowpilot) ──
const DEALS_SKILLS: SkillSeed[] = [
  {
    name: 'manage_deal',
    description: 'Manage deals: list, get, create, update, move stage — with what is being sold as lines (product, quantity, price, per month / per year / once) and the contract term. Use when: creating a new sales opportunity; setting or changing what is sold, its price or its term; updating deal progress; moving a deal to next pipeline stage. NOT for: managing leads (manage_leads); the quote itself (manage_quote); creating CRM tasks (crm_task_create).',
    category: 'crm',
    handler: 'module:deals',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'manage_deal',
        description: 'Manage deals: list, get, create, update, move stage — with what is being sold as lines (product, quantity, price, per month / per year / once) and the contract term. Use when: creating a new sales opportunity; setting or changing what is sold, its price or its term; updating deal progress; moving a deal to next pipeline stage. NOT for: managing leads (manage_leads); the quote itself (manage_quote); creating CRM tasks (crm_task_create).',
        parameters: {
          type: 'object',
          properties: {
            action: {
              type: 'string',
              enum: [
                'list',
                'get',
                'create',
                'update',
                'move_stage',
              ],
            },
            deal_id: {
              type: 'string',
            },
            value_cents: {
              type: 'number',
              description: 'Minor units, excl. VAT. For a deal WITHOUT lines: the estimated order value. On create with product_id and no line_items: the price per PERIOD of that product (24 000 kr a month = 2400000), which becomes the deal\'s one line. A deal that has lines derives its value from them: change line_items, not value_cents.',
            },
            line_items: {
              type: 'array',
              description: 'What is being sold, the WHOLE list (an update replaces it). Each line: { description, qty, unit_price_cents, recurrence, product_id?, variant_id?, discount_pct?, facts? }; any other field is refused, so a misnamed recurrence never makes a monthly line a one-off. unit_price_cents is the price of one unit per period, excl. VAT, in minor units. [] turns the deal back into a plain estimate.',
              items: {
                type: 'object',
                properties: {
                  description: { type: 'string', description: 'What the line is. Required unless product_id is given.' },
                  qty: { type: 'number', description: 'Quantity (default 1).' },
                  unit_price_cents: { type: 'number', description: 'Price of one unit per period, excl. VAT, minor units.' },
                  recurrence: { type: 'string', enum: ['one_time', 'month', 'year'], description: 'Paid once, every month or every year (default one_time).' },
                  product_id: { type: 'string', description: 'The product\'s UUID, when the line is a catalogue product.' },
                  variant_id: { type: 'string', description: 'The product\'s variant that is sold (manage_variant list shows them; needs product_id). It travels with the line to the quote, the agreement and the service.' },
                  facts: { type: 'object', description: 'What is known at the order for this line (needs product_id): {field key: value} for the product\'s delivery fields with known_at "order" (manage_product get → delivery_fields), e.g. {"handover_point": "ODF 3, rack 2"}. Printed in the agreement and the service starts with them. Never guess a value — ask.' },
                  discount_pct: { type: 'number', description: 'Line discount, 0–100.' },
                },
                required: ['unit_price_cents'],
              },
            },
            term_months: {
              type: 'number',
              description: 'The contract term in months the recurring lines are sold for (e.g. 36). Without it the order value counts twelve months.',
            },
            stage: {
              type: 'string',
              description: 'Pipeline stage KEY, in order: lead (the first column — shown as "New"; a deal that exists is already past the contact lifecycle "lead"), prospecting, qualified, proposal, negotiation, closed_won, closed_lost. Omit on create to start at the first open stage. Friendly words (new, won, lost, quote, …) are normalised to these keys.',
            },
            lead_id: {
              type: 'string',
              description: 'Existing lead UUID. Create requires ONE contact anchor: lead_id, company_id/company_name, or lead_email/lead_name — with none of them, create errors instead of fabricating a placeholder contact.',
            },
            company_id: {
              type: 'string',
              description: 'Optional: when creating a deal company-centrically, supply company_id (or company_name) and the company\'s latest lead is reused (or one is created).',
            },
            owner_id: {
              type: 'string',
              description: 'Optional: the seller (a user id). Left out, the seller is whoever puts the deal up — the person behind the call, an API key\'s owner on the gateway.',
            },
            company_name: {
              type: 'string',
              description: 'The customer company, by name, instead of company_id: an exact name, else one unique partial match; several matches are refused with their ids; no match creates the company. The deal\'s contact joins it where it has no company. The answer says which (`company: {id, name, created}`).',
            },
            lead_email: {
              type: 'string',
              description: 'Contact email for create: an existing lead with this email is reused (case-insensitive — never a duplicate); otherwise a lead is created carrying it. Preferred anchor when you know the contact but not their UUID.',
            },
            lead_name: {
              type: 'string',
              description: 'Contact name for create. With lead_name but no lead_email, a contactless placeholder lead is created (synthetic @auto.flowwink.local email) — a deliberate pipeline-only opportunity.',
            },
            product_id: {
              type: 'string',
            },
            expected_close: {
              type: 'string',
              description: 'Date YYYY-MM-DD',
            },
            notes: {
              type: 'string',
            },
            lost_reason: {
              type: 'string',
              description: 'Why the deal was lost (with stage=closed_lost). One of: price, timing, competitor, no_response, other.',
            },
            lost_note: {
              type: 'string',
              description: 'Optional free-text closing note stored alongside lost_reason.',
            },
          },
          required: [
            'action',
          ],
        },
      },
    },
    instructions: `## manage_deal
### What
Manages sales deals: list, create, update, move between stages.
### When to use
- Admin asks to create or manage deals
- Moving deals through the pipeline (lead → prospecting → qualified → proposal → negotiation → closed_won/closed_lost)
- After lead qualification suggests a deal
### Two axes, two words
A CONTACT has a lifecycle (prospect → lead → opportunity → customer — add_lead / manage_leads).
A DEAL has a pipeline stage. "Lead" on a contact means a person nobody has qualified yet;
the deal stage KEY \`lead\` is the first column and is shown as "New" — a deal that exists
is already past the contact's lead. Adding "a new lead" is add_lead, never a deal.
### The stage moves itself
What the customer was sent and what the customer signed move the deal, so do NOT
move it yourself after those steps: a quote of the deal sent → \`proposal\`; the quote
accepted → \`negotiation\` where an agreement follows (site setting quotes.accept_behavior
= contract), \`closed_won\` where the accepted quote is the order; the agreement signed
→ \`closed_won\` (value_source \`signed\`). Only forward, once per fact; a deal marked lost
stays lost through a quote, a signature wins it. \`get\` tells where the deal stands.
The contact follows by itself too: a deal makes it an opportunity, a won deal a
customer — never set the contact's status to mirror a deal. move_stage is for what
no document says: qualifying, losing a deal (with lost_reason), winning one agreed
outside the system.
### What is next
\`get\` answers the deal's chain — \`quotes\`, \`agreements\`, \`services\`, \`invoices\` — and
\`next_step\`, named by the same facts: \`create_quote\`, \`send_quote\`, \`await_answer\`
(the customer has the quote; \`opened\` and \`valid_until\` say how it stands),
\`draft_agreement\` (manage_contract create with the quote_id), \`send_agreement\`,
\`await_signature\`, \`deliver\` (\`waiting\` services to mark as delivered), \`invoicing\`
(the agreement invoices by itself; \`next_invoice\` is the day) or \`none\` with \`because\`.
Read it before proposing a step; never chase a customer the chain is not waiting for.
### Parameters
- **action**: Required. list, get, create, update, move_stage.
- **lead_id**: Required for create.
- **stage**: Deal stage KEY (for create/update/move_stage): lead ("New"), prospecting, qualified, proposal, negotiation, closed_won, closed_lost. Omit on create to start at the first open stage of the configured pipeline. Friendly words (new, won, lost, quote, …) are normalised to the keys.
- **line_items** + **term_months**: What is being sold and for how long. Prefer these over a bare value: \`line_items: [{ description: "Internet", qty: 1, unit_price_cents: 2400000, recurrence: "month", product_id }, { description: "Installation", qty: 1, unit_price_cents: 500000, recurrence: "one_time" }], term_months: 36\`. An update sends the whole list. A product sold in variants (a level, a tier, a flavour of the service) names the one sold with \`variant_id\` (manage_variant list); its price is the product's plus the variant's \`price_delta_cents\`. Without it the quote, the agreement and the service know the variant only as text. A product whose \`delivery_fields\` say \`known_at: "order"\` (a hand-over point, a site) is asked for on the line: \`facts: { <key>: <value> }\` — the Order prints them ({{service.<key>}}) and the service is born with them.
- **value_cents**: Minor units, excl. VAT. Only for a deal without lines (the estimated order value), or on create together with product_id, where it is that product's price per PERIOD and becomes the deal's one line.
### What the value is
Every answer carries \`value_cents\` = the ORDER VALUE (one-time lines once + recurring lines × term_months; twelve months where no term is stated) and \`value\`: { one_time_cents, monthly_cents, term_months, order_value_cents, term_assumed }. A monthly price is never the deal's value: 24 000 kr a month for 36 months is 864 000 kr.
\`value_source\` says where lines and value come from: \`estimate\` (the seller's own), \`quoted\` (what the customer has in hand: a sent or accepted quote, \`value_quote_id\` — or, with no \`value_quote_id\`, an agreement drafted straight from the deal that is out for signature) or \`signed\`. When a quote of the deal is sent or accepted, the deal takes the quote's lines and term by itself; when an agreement drafted from the deal is sent, the deal's lines are the agreement's. Declined, expired or withdrawn, the deal is an estimate again.
- **lost_reason** / **lost_note**: Pass together with stage=closed_lost to record WHY the deal was lost. lost_reason is one of price, timing, competitor, no_response, other; lost_note is free text.
### Edge cases
- Moving to 'won' or 'lost' sets closed_at automatically.
- Re-opening a lost deal (moving to any active stage) clears closed_at, lost_reason and lost_note automatically.
- Deals are never deleted — close as closed_lost with a lost_reason instead; it keeps history and feeds win-rate reporting.
- Deals link to leads and optionally to products.
- A deal that has lines refuses \`value_cents\` or \`product_id\` on their own (INVALID_INPUT): pass \`line_items\`.
- A quoted deal refuses \`line_items\` / \`term_months\` (INVALID_INPUT): change the quote (manage_quote); the deal follows it.
- A quote created from the deal (manage_quote create with deal_id, no lines of its own) starts with the deal's lines and term.`,
  },
  {
    name: 'deal_stale_check',
    description: 'Identifies deals that have stalled and suggests actions. Use when: heartbeat pipeline review, finding stuck deals. NOT for: managing deals directly (use manage_deal).',
    category: 'crm',
    handler: 'module:deals',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'deal_stale_check',
        parameters: {
          type: 'object',
          properties: {
            stale_days: {
              type: 'number',
              description: 'A deal is stale when it has not changed for this many days (default 14)',
            },
            stage_filter: {
              type: 'string',
              description: 'Only deals in this pipeline stage key: lead (shown as "New"), prospecting, qualified, proposal or negotiation.',
            },
          },
        },
        description: 'Identifies deals that have stalled and suggests actions. Use when: heartbeat pipeline review, finding stuck deals. NOT for: managing deals directly (use manage_deal).',
      },
    },
    instructions: 'Find deals stuck in a stage. Suggest follow-up or re-engagement strategies.',
  },
  {
    name: 'manage_deal_template',
    description: 'Deal templates: a preset for a new deal — default product, stage, value, currency, notes and team. Use when: setting up a sales pipeline; adding or retiring a template sales picks when they open a deal. NOT for: a deal itself (manage_deal); pipeline stages (manage_pipeline_stage).',
    category: 'crm',
    handler: 'db:deal_templates',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'manage_deal_template',
        description: 'CRUD on deal_templates.',
        parameters: {
          type: 'object',
          properties: {
            action: { type: 'string', enum: ['list', 'get', 'create', 'update', 'delete'] },
            deal_template_id: { type: 'string', format: 'uuid', description: 'The row (get, update, delete).' },
            name: { type: 'string' },
            description: { type: 'string' },
            default_product_id: { type: 'string', format: 'uuid' },
            default_stage: { type: 'string', description: 'The stage a deal from it starts in.' },
            default_value_cents: { type: 'integer' },
            default_currency: { type: 'string' },
            default_notes: { type: 'string' },
            is_active: { type: 'boolean' },
          },
          required: ['action'],
          'x-action-required': { create: ['name'], update: ['deal_template_id'] },
        },
      },
    },
    instructions: 'Retire a template with is_active false.',
  },
];

export const dealsModule = defineModule<DealModuleInput, DealModuleOutput>({
  id: 'deals',
  name: 'Deals',
  version: '1.0.0',
  processes: ['lead-to-customer', 'quote-to-cash'],
  maturity: 'L4',
  description: 'Create and manage sales deals/opportunities',
  capabilities: ['content:receive', 'data:write', 'webhook:trigger'],
  tier: 'standard',
  inputSchema: dealModuleInputSchema,
  outputSchema: dealModuleOutputSchema,

  skills: [ 'manage_deal_template',
    'manage_deal',
    'deal_stale_check',
  ],
  data: {
    tables: ['deal_activities', 'deals', 'pipeline_stages'],
  },
  skillSeeds: DEALS_SKILLS,

  webhookEvents: [
    { event: 'deal.created', description: 'A deal was created' },
    { event: 'deal.updated', description: 'A deal was updated' },
    { event: 'deal.stage_changed', description: 'A deal changed stage' },
    { event: 'deal.won', description: 'A deal was won' },
    { event: 'deal.lost', description: 'A deal was lost' },
  ],

  async publish(input: DealModuleInput): Promise<DealModuleOutput> {
    try {
      const validated = dealModuleInputSchema.parse(input);

      const dealData: {
        lead_id: string; value_cents: number; currency: string;
        stage: 'proposal' | 'negotiation' | 'closed_won' | 'closed_lost';
        product_id: string | null; expected_close: string | null; notes: string | null;
      } = {
        lead_id: validated.lead_id,
        value_cents: validated.value_cents,
        currency: validated.currency,
        stage: validated.stage,
        product_id: validated.product_id || null,
        expected_close: validated.expected_close || null,
        notes: validated.notes || null,
      };

      const { data, error } = await supabase
        .from('deals')
        .insert(dealData)
        .select('id, stage, value_cents')
        .single();

      if (error) {
        logger.error('[DealsModule] Insert error:', error);
        return { success: false, error: error.message };
      }

      // The contact becomes an opportunity by the row's own rule (deal_makes_its_contact_an_opportunity).

      return { success: true, id: data.id, stage: data.stage, value_cents: data.value_cents };
    } catch (error) {
      logger.error('[DealsModule] Error:', error);
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  },
});
