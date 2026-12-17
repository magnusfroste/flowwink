import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import { triggerWebhook } from '@/lib/webhook-utils';
import type { SkillSeed } from '@/lib/module-bootstrap';
import { defineModule } from '@/lib/module-def';
import {
  CRMLeadInput,
  CRMLeadOutput,
  crmLeadInputSchema,
  crmLeadOutputSchema,
} from '@/types/module-contracts';

// ── Bundled skill definitions (migrated from setup-flowpilot) ──
const CRM_SKILLS: SkillSeed[] = [
  {
    name: 'import_from_odoo',
    description:
      'Migrate a CRM from Odoo into FlowWink over Odoo\'s API — companies, contacts, leads and opportunities, the chatter (notes and emails), open to-dos and attachments — re-runnable, relations intact. Use when: a customer is moving from Odoo; "import our Odoo contacts and leads"; a bulk import of contacts and leads out of a previous CRM; a delta run before go-live. NOT for: a CSV or spreadsheet file (import_csv_to_flowtable); a single company or lead by hand (manage_company, add_lead); HubSpot or Pipedrive (no importer yet).',
    category: 'crm',
    handler: 'internal:import_from_odoo',
    scope: 'internal',
    trust_level: 'notify',
    tool_definition: {
      type: 'function',
      function: {
        name: 'import_from_odoo',
        description: 'Import Odoo CRM data into FlowWink. Dry run by default: reports what would be created, updated, matched or skipped, with the stage mapping and every unmatched user. Re-runs update through import_links instead of duplicating.',
        parameters: {
          type: 'object',
          properties: {
            phase: { type: 'string', enum: ['all', 'users', 'companies', 'contacts', 'leads', 'messages', 'todos', 'attachments'], default: 'all', description: 'One phase, or "all" in order. A long import answers status="partial" with `next` — call again with it.' },
            dry_run: { type: 'boolean', default: true, description: 'true reports without writing. Set false to write.' },
            limit: { type: 'integer', minimum: 10, maximum: 500, default: 200, description: 'Records per phase per call.' },
            cursor: { type: 'integer', description: 'From a previous answer\'s `next.cursor` — continue after this Odoo id.' },
            since: { type: 'string', description: 'ISO date: only records written in Odoo on or after this (the delta run before go-live).' },
            synthesize_missing_email: { type: 'boolean', default: false, description: 'A FlowWink lead needs an email. Odoo contacts and leads without one are reported and skipped unless this invents odoo-<model>-<id>@import.invalid.' },
            relabel_stages: { type: 'boolean', default: true, description: 'Give FlowWink deal stages the names of the Odoo stages that map onto them (kanban columns read as the team\'s own pipeline). Only a stage still carrying its seed name, and only where exactly one Odoo stage maps onto it. false keeps FlowWink names.' },
          },
          required: [],
        },
      },
    },
    instructions:
      'Credentials are instance secrets, never arguments: ODOO_URL, ODOO_DB, ODOO_USERNAME, ODOO_API_KEY (an API key from the Odoo user\'s preferences). Run order: (1) dry_run=true, read `inventory`, every phase\'s `notes` (unmatched users, stage mapping, contacts without email, companies created from a lead\'s partner_name) and settle them with the customer; (2) dry_run=false; while status="partial", call again with `next.phase` and `next.cursor`; (3) before go-live, the same with `since=<date of the first run>`. Mapping: Odoo company partners → companies (org_number, vat_number, address, tags, parent_company_id, lifecycle_stage customer when customer_rank>0); person partners → leads (status customer/prospect, company_id); crm.lead → leads with status by stage/type/active (lead, opportunity, customer when the stage is won, lost when archived or a lost reason is set) plus a deals row for opportunities (value from expected_revenue, stage by the mapping in the notes, lost_reason/lost_note); the deal stages take the Odoo stage names where exactly one Odoo stage maps onto them (relabel_stages, on by default, never overwrites a renamed stage) so the kanban reads as the team\'s own pipeline; chatter comments and emails → lead_activities (person) or activities (company) with the body as text; mail.activity → the contact\'s (and its deal\'s) next steps in crm_tasks with type call/email/meeting/todo, due date and assignee — the planned/due/overdue dot on the kanban card — and activities for companies; ir.attachment → documents linked to the lead or company (10 MB cap). Odoo notifications are skipped. Users match on email only; an Odoo user with no FlowWink profile leaves their records unassigned — invite them first for a cleaner result. After writing, backfill_partners runs so the partners backbone follows.',
  },
  {
    name: 'add_lead',
    description: 'Create a new lead in the CRM. Use when: create or add a new lead; capture a new prospect; a visitor submits contact info; one lead handed over from an outside source. NOT for: updating existing leads (manage_leads); qualifying leads (qualify_lead); migrating an entire CRM (import_from_odoo).',
    category: 'crm',
    handler: 'module:crm',
    scope: 'both',
    tool_definition: {
      type: 'function',
      function: {
        name: 'add_lead',
        description: 'Create a new lead in the CRM. Use when: create or add a new lead; capture a new prospect; a visitor submits contact info; one lead handed over from an outside source. NOT for: updating existing leads (manage_leads); qualifying leads (qualify_lead); migrating an entire CRM (import_from_odoo).',
        parameters: {
          type: 'object',
          properties: {
            email: {
              type: 'string',
              description: 'Lead email',
            },
            name: {
              type: 'string',
              description: 'Lead name',
            },
            phone: {
              type: 'string',
              description: 'Phone number',
            },
            source: {
              type: 'string',
              description: 'Lead source (chat, form, manual)',
            },
            company_id: {
              type: 'string',
              description: 'Optional. UUID of the company (B2B) to link this lead to — use manage_company to find/create it first.',
            },
          },
          required: [
            'email',
          ],
        },
      },
    },
    instructions: `## add_lead
### What
Adds a new lead to the CRM system.
### When to use
- Visitor provides contact info in chat
- Form submission contains a new email
- Manual lead entry requested by admin
- NOT for updating existing leads (use manage_leads)
### Parameters
- **email**: Required. Must be a valid email address.
- **name**: Optional but recommended for personalization.
- **phone**: Optional.
- **source**: Where the lead came from: 'chat', 'form', 'manual', 'import'.
### Edge cases
- Duplicate emails: handler may reject or merge — check response.
- Always set source accurately for attribution tracking.`,
  },
  {
    name: 'summarize_contact_state',
    description: "Rewrite one contact's standing summary (leads.ai_summary) from its activity ledger: where we stand right now, at most four sentences, grounded only in logged entries and stamped with what it rests on (entries counted, through which date). Replaces the previous summary — it is state, not history. Call WITHOUT leadId to sweep contacts whose ledger has moved since their summary was written. Use when: activities were logged and the summary is stale; a salesperson asks where we stand; a nightly refresh. NOT for: scoring (qualify_lead); logging an activity (manage_lead_activity); researching a company (prospect_research).",
    category: 'crm',
    handler: 'internal:distill_contact_state',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'summarize_contact_state',
        description: "Rewrite a contact's standing summary from its activity ledger. With leadId: that contact. Without: sweep up to `limit` contacts whose ledger moved since their last summary.",
        parameters: {
          type: 'object',
          properties: {
            leadId: { type: 'string', description: 'Contact UUID. Omit to sweep stale summaries instead.' },
            limit: { type: 'number', description: 'Sweep only: max contacts to summarise (default 10, max 25).' },
          },
        },
      },
    },
    instructions: `## summarize_contact_state
### What
Distils one contact's whole activity ledger into the standing answer to "where
do we stand right now", written into leads.ai_summary. The ledger is the
history; this is the balance.

### When to use
- New activities have been logged since the summary was written
- A salesperson asks about a contact they have not touched in a while
- Scheduled refresh (call without leadId to sweep)

### Parameters
- **leadId**: optional. Omit to sweep stale summaries (bounded, default 10).
- **limit**: sweep only, max 25.

### What it guarantees
- Grounded ONLY in logged entries — it never invents a situation or a next step.
- Replaces the previous summary; history stays in the ledger.
- Stores its own basis (ai_summary_basis: entries, through, model). A sales
  ledger is never complete — conversations happen off-platform — so the surface
  shows what the summary rests on.
- Empty ledger returns {skipped}, never a fabricated paragraph.

### Chain
manage_lead_activity (log what happened) then summarize_contact_state (refresh
the picture), then qualify_lead (score) if the status may have changed.`,
  },
  {
    name: 'qualify_lead',
    description: 'Score and qualify a lead based on activities and engagement data. Use when: evaluating lead quality; automating lead scoring; prioritizing sales pipeline. NOT for: adding new leads (add_lead); managing lead records (manage_leads). Call WITHOUT leadId to sweep: qualifies up to 10 pending leads (ai_qualified_at null) oldest first — this is what the qualify_new_leads automation runs.',
    category: 'crm',
    handler: 'internal:qualify_lead',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'qualify_lead',
        description: 'Score and qualify a lead based on activities and engagement data. Use when: evaluating lead quality; automating lead scoring; prioritizing sales pipeline. NOT for: adding new leads (add_lead); managing lead records (manage_leads).',
        parameters: {
          type: 'object',
          properties: {
            leadId: {
              type: 'string',
              description: 'The lead UUID to qualify',
            },
          },
          required: [
            'leadId',
          ],
        },
      },
    },
    instructions: `## qualify_lead
### What
Deterministic lead scoring based on activity points with recency bonus. No AI — just data.
FlowPilot can read the score result and add its own analysis via memory or lead notes.
### When to use
- New lead enters the CRM (automation on lead.created signal)
- Admin asks to evaluate/score a lead
- Before creating a deal from a lead
### Parameters
- **leadId**: Required. The lead UUID to qualify.
### What it returns
- score (number), engagement_level (hot/warm/cold), activity_count, recent_activity_count
### Chain suggestion
- After scoring, FlowPilot can reason about the result and update lead status via manage_leads.`,
  },
  {
    name: 'enrich_company',
    description: 'Scrape a company website to enrich its record with website, phone, and description. Use when: needing more details about a prospect; automatically populating company data. NOT for: researching individual prospects (prospect_research); basic company CRUD (manage_company). Requires one of: companyId or domain.',
    category: 'crm',
    handler: 'internal:enrich_company',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'enrich_company',
        description: 'Enrich a company record with industry, size, website info via domain scraping and AI analysis. Use when: needing more details about a prospect; automatically populating company data; improving lead scoring. NOT for: researching individual prospects (prospect_research); basic company CRUD (manage_company).',
        parameters: {
          type: 'object',
          properties: {
            companyId: {
              type: 'string',
              description: 'Company UUID',
            },
            domain: {
              type: 'string',
              description: 'Company domain (e.g. acme.com)',
            },
          },
        },
      },
    },
    instructions: `## enrich_company
### What
Enriches a company record with industry, size, website info via domain scraping and AI analysis.
### When to use
- New company created in CRM with only a name/domain
- Admin asks to research a company
- Part of prospect_research pipeline
### Parameters
- **companyId**: Company UUID from the database.
- **domain**: Company domain (e.g., acme.com). Used for scraping.
### Edge cases
- Requires either companyId or domain. Both is ideal.
- Domain scraping may fail for very small companies or blocked sites.
- Results are saved directly to the company record.`,
  },
  {
    name: 'manage_leads',
    description: 'Full lead management: list, get, update status/score, delete leads. Use when: changing lead status; adding follow-up notes; cleaning up unqualified leads. NOT for: adding a new lead (add_lead); qualifying leads with AI (qualify_lead).',
    category: 'crm',
    handler: 'module:crm',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'manage_leads',
        description: 'Full lead management: list, get, update status/score, delete leads. Use when: changing lead status; adding follow-up notes; cleaning up unqualified leads. NOT for: adding a new lead (add_lead); qualifying leads with AI (qualify_lead).',
        parameters: {
          type: 'object',
          properties: {
            action: {
              type: 'string',
              enum: [
                'list',
                'get',
                'update',
                'delete',
              ],
            },
            lead_id: {
              type: 'string',
            },
            status: {
              type: 'string',
              description: 'Filter or set status',
            },
            score: {
              type: 'number',
            },
            search: {
              type: 'string',
            },
            lost_reason: {
              type: 'string',
              description: 'Why the lead was lost (with action=update status=lost). One of: price, timing, competitor, no_response, other.',
            },
            lost_note: {
              type: 'string',
              description: 'Optional free-text closing note stored alongside lost_reason.',
            },
            limit: {
              type: 'number',
              description: 'Max results (default 50)',
            },
          },
          required: [
            'action',
          ],
        },
      },
    },
    instructions: `## manage_leads
### What
Full lead management: list, get, update status/score, delete.
### When to use
- Admin asks to view or manage CRM leads
- Updating lead status in a sales pipeline
- Bulk operations on leads
### Parameters
- **action**: Required. list, get, update, delete.
- **lead_id**: For get/update/delete.
- **status**: Filter (list) or set (update).
- **score**: Set lead score (update).
- **search**: Text search across name/email.
- **lost_reason** / **lost_note**: Pass together with status=lost to record WHY. lost_reason is one of price, timing, competitor, no_response, other; lost_note is free text.
### Edge cases
- Use add_lead to CREATE new leads. This skill manages EXISTING leads.
- Delete is permanent. Consider archiving instead — setting status=lost with a lost_reason keeps history and feeds win-rate reporting.
- Status is normalized to the pipeline's canonical stages: setting status to "qualified" persists as "opportunity" (synonyms map to the nearest canonical stage). The update succeeds — re-read the lead to see the canonical value; this is expected, not a failure.
- Re-opening a lost lead (setting any non-lost status) automatically clears lost_reason and lost_note.`,
  },
  {
    name: 'ensure_lead_partner',
    description: 'Create (or re-use) the PARTY behind a lead — the customer record that invoices, subscriptions and projects will point at — and link the lead to it. A lead is a pipeline record; a party is who you actually do business with, and the two are separate on purpose. Use when: a lead becomes a real counterparty you will quote, invoice or deliver to; before creating an invoice or subscription for someone who only exists as a lead. NOT for: creating leads (add_lead); changing lead status (manage_leads); company master data (manage_company). Idempotent — calling it twice returns the same party and writes nothing. Refuses a lead that has neither a name nor an email, because a party with no identity gets duplicated on the next call. If the lead has a company, that company gets its party first so the person lands under its organisation.',
    category: 'crm',
    handler: 'rpc:ensure_lead_partner',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'ensure_lead_partner',
        description: 'Create or re-use the party (customer record) behind a lead and link the lead to it. Idempotent.',
        parameters: {
          type: 'object',
          required: ['lead_id'],
          properties: {
            lead_id: { type: 'string', description: "The lead's uuid" },
          },
        },
      },
    },
    instructions: `## ensure_lead_partner
### Why a lead is not a customer
A lead is the PIPELINE record: status, score, stage, why it was lost. A party is
WHO you do business with: name, org number, VAT, billing address. The same
person can be several leads over the years and is still one party — which is why
they are separate records and why this skill exists to join them.

### What it does
- Returns the existing party if the lead already has one (\`created: false\`).
- Otherwise creates a person-party from the lead's name (or email if unnamed).
- If the lead has a company, that company's party is created first and the
  person is hung underneath it via parent_id.
- Sets leads.partner_id.

### Read the response
\`partner_id\` is the id to use downstream. \`created\` tells you whether this call
made it or found it — report that honestly rather than claiming you created a
party that already existed. \`parent_created: true\` means the company got its
party in the same call, which is worth mentioning.

### It will refuse
A lead with neither a name nor an email gets no party. Do not work around this
by inventing a name — fill in the lead's real name or email first, then call
again. An invented identity is duplicated forever; a missing one is fixable.`,
  },
  {
    name: 'assign_lead',
    description: 'Assign a lead to a person — set who the seller/owner is. Takes the lead\'s email or id and the assignee\'s EMAIL (resolved to a user id server-side), so a shared agent can act on "anna@example.com is the seller on this one". Use when: someone says who owns/handles/sells a lead; distributing inbound leads among colleagues. NOT for: assigning companies (assign_company); changing lead status (manage_leads).',
    category: 'crm',
    handler: 'rpc:assign_lead',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'assign_lead',
        description: 'Set the assigned owner of a lead. Identify the lead by email or id; the assignee by their platform-user email (or id).',
        parameters: {
          type: 'object',
          required: ['lead', 'assignee'],
          properties: {
            lead: { type: 'string', description: "The lead's email address or uuid" },
            assignee: { type: 'string', description: "The owning user's email (must be a platform user) or uuid" },
          },
        },
      },
    },
    instructions: 'The result echoes the row after the write (lead_email, assignee_email) — report THOSE values back, not the request. If the response contains an error about the assignee, the person is not a platform user yet: tell the requester to invite them under Settings → Users first.',
  },
  {
    name: 'assign_company',
    description: 'Set the account owner of a company — who is responsible for the account. Takes the company\'s exact name or id and the owner\'s EMAIL (resolved server-side). Use when: someone says who owns/manages a customer or account. NOT for: leads (assign_lead); editing other company fields (manage_company).',
    category: 'crm',
    handler: 'rpc:assign_company',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'assign_company',
        description: 'Set account_owner on a company. Identify the company by exact name or uuid; the owner by platform-user email or uuid.',
        parameters: {
          type: 'object',
          required: ['company', 'owner'],
          properties: {
            company: { type: 'string', description: "The company's exact name or uuid" },
            owner: { type: 'string', description: "The owning user's email (must be a platform user) or uuid" },
          },
        },
      },
    },
  },
  {
    name: 'crm_followup_report',
    description: 'What has slipped through the cracks: stale leads (no activity for N days), unassigned leads, and overdue project tasks — each with the responsible person\'s email. The daily-check answer for "vad har vi missat / what needs attention / anything overdue?". Use when: a morning or status check; someone asks what is overdue, stale, unhandled or forgotten. NOT for: listing ALL leads (manage_leads); project overviews (manage_project_task).',
    category: 'crm',
    handler: 'rpc:crm_followup_report',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'crm_followup_report',
        description: 'One call returns stale_leads, unassigned_leads, overdue_tasks (with days overdue and assignee emails) and a count of open tasks lacking a due date.',
        parameters: {
          type: 'object',
          properties: {
            stale_days: { type: 'number', description: 'Days without activity before a lead counts as stale. Default 14.' },
          },
        },
      },
    },
    instructions: 'Summarise per PERSON when reporting (the assignee emails are included for exactly this) so each colleague hears their own follow-ups. tasks_without_due_date > 0 is worth mentioning once: those tasks can never show up as overdue, which is how things get lost — suggest setting due dates.',
  },
  {
    name: 'crm_task_list',
    description: 'List CRM tasks with optional filters for lead, deal, priority, and completion status. Use when: reviewing upcoming tasks; checking tasks for a specific lead; auditing task completion. NOT for: creating a new task (crm_task_create); updating a task (crm_task_update).',
    category: 'crm',
    handler: 'db:crm_tasks',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'crm_task_list',
        description: 'List CRM tasks with optional filters for lead, deal, priority, and completion status. Use when: reviewing upcoming tasks; checking tasks for a specific lead; auditing task completion. NOT for: creating a new task (crm_task_create); updating a task (crm_task_update).',
        parameters: {
          type: 'object',
          properties: {
            lead_id: {
              type: 'string',
              description: 'Filter by lead UUID',
            },
            deal_id: {
              type: 'string',
              description: 'Filter by deal UUID',
            },
            priority: {
              type: 'string',
              enum: [
                'low',
                'medium',
                'high',
                'urgent',
              ],
              description: 'Filter by priority',
            },
            show_completed: {
              type: 'boolean',
              description: 'Include completed tasks (default false)',
            },
            limit: {
              type: 'number',
              description: 'Max results (default 50)',
            },
          },
          required: [],
        },
      },
    },
    instructions: `## crm_task_list
### What
Lists CRM tasks with optional filters.
### When to use
- Admin asks about pending tasks
- Pipeline management: what needs attention
- Filtering tasks by lead, deal, or priority
### Parameters
- **lead_id**: Filter by lead UUID.
- **deal_id**: Filter by deal UUID.
- **priority**: Filter: low, medium, high, urgent.
- **show_completed**: Include completed tasks (default false).
### Edge cases
- Defaults to showing only incomplete tasks.
- Tasks link to leads and/or deals for context.`,
  },
  {
    name: 'crm_task_create',
    description: 'Create a new CRM task with title, description, due date, priority, and optional lead/deal link. Use when: needing to follow up on a lead; assigning a task related to a deal; reminding agents about upcoming actions. NOT for: listing tasks (crm_task_list); adding a new lead (add_lead).',
    category: 'crm',
    handler: 'db:crm_tasks',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'crm_task_create',
        description: 'Create a new CRM task with title, description, due date, priority, and optional lead/deal link. Use when: needing to follow up on a lead; assigning a task related to a deal; reminding agents about upcoming actions. NOT for: listing tasks (crm_task_list); adding a new lead (add_lead).',
        parameters: {
          type: 'object',
          properties: {
            title: {
              type: 'string',
              description: 'Task title',
            },
            description: {
              type: 'string',
              description: 'Task details',
            },
            due_date: {
              type: 'string',
              description: 'Due date in ISO format',
            },
            priority: {
              type: 'string',
              enum: [
                'low',
                'medium',
                'high',
                'urgent',
              ],
              description: 'Task priority',
            },
            lead_id: {
              type: 'string',
              description: 'Link to a lead UUID',
            },
            deal_id: {
              type: 'string',
              description: 'Link to a deal UUID',
            },
          },
          required: [
            'title',
          ],
        },
      },
    },
    instructions: `## crm_task_create
### What
Creates a new CRM task with title, description, due date, and priority.
### When to use
- Admin asks to create a follow-up task
- Automated task creation from workflows
- After lead qualification suggests next steps
### Parameters
- **title**: Required. Task title.
- **due_date**: ISO date for the deadline.
- **priority**: low, medium, high, urgent. Default medium.
- **lead_id** or **deal_id**: Link to CRM entity.
### Edge cases
- Tasks without due_date show as undated.
- Link to a lead or deal for context in CRM views.`,
  },
  {
    name: 'crm_task_update',
    description: 'Update an existing CRM task — change title, description, priority, due date, or mark as completed. Use when: modifying a pending task; marking a task as done; rescheduling a deadline. NOT for: creating a new task (crm_task_create); listing tasks (crm_task_list).',
    category: 'crm',
    handler: 'db:crm_tasks',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'crm_task_update',
        description: 'Update an existing CRM task — change title, description, priority, due date, or mark as completed. Use when: modifying a pending task; marking a task as done; rescheduling a deadline. NOT for: creating a new task (crm_task_create); listing tasks (crm_task_list).',
        parameters: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              description: 'Task UUID',
            },
            title: {
              type: 'string',
              description: 'Updated title',
            },
            description: {
              type: 'string',
              description: 'Updated description',
            },
            due_date: {
              type: 'string',
              description: 'Updated due date',
            },
            priority: {
              type: 'string',
              enum: [
                'low',
                'medium',
                'high',
                'urgent',
              ],
            },
            completed_at: {
              type: 'string',
              description: 'ISO timestamp to mark complete, or null to reopen',
            },
            completion_note: {
              type: 'string',
              description: 'Optional feedback when marking done — what was accomplished. Posted to the linked record\'s timeline as permanent history.',
            },
          },
          required: [
            'id',
          ],
        },
      },
    },
    instructions: `## crm_task_update
### What
Updates an existing CRM task — change title, priority, due date, or mark as completed.
### When to use
- Admin updates task details
- Marking tasks as complete
- Changing task priority
### Parameters
- **id**: Required. Task UUID.
- **completed_at**: ISO timestamp to mark complete. Set to null to reopen.
- **completion_note**: Optional, with completed_at — a short note on the outcome. It is stored on the task AND posted to the lead's timeline (type task_completed), so ALWAYS include one when you finish work: it is how the human verifies what you did.
- **priority**, **title**, **description**, **due_date**: Fields to update.
### Edge cases
- Setting completed_at marks the task as done.
- Setting completed_at to null reopens the task (completion_note is cleared).
- After completing a task, schedule the NEXT follow-up with crm_task_create so the record never sits without a next step.`,
  },
  {
    name: 'competitor_monitor',
    description: 'Scan a competitor website and analyze their content strategy and positioning. Use when: user wants competitive analysis, studying competitor content. NOT for: migrating competitor sites (use migrate_url), general web search (use search_web).',
    category: 'analytics',
    handler: 'internal:competitor_monitor',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'competitor_monitor',
        parameters: {
          type: 'object',
          required: [
            'domain',
            'company_name',
          ],
          properties: {
            domain: {
              type: 'string',
              description: 'Competitor domain (e.g. competitor.com)',
            },
            focus_areas: {
              type: 'array',
              items: {
                type: 'string',
              },
              description: 'Areas to focus on: content, pricing, features, messaging, seo',
            },
            company_name: {
              type: 'string',
              description: 'Competitor company name',
            },
          },
        },
        description: 'Scan a competitor website and analyze their content strategy and positioning. Use when: user wants competitive analysis, studying competitor content. NOT for: migrating competitor sites (use migrate_url), general web search (use search_web).',
      },
    },
    instructions: `## Competitor Monitor Skill

When asked to monitor a competitor:
1. Use scrape_url or search_web to gather their latest content
2. Analyze their website structure, blog topics, messaging, and product positioning
3. Compare with our own content strategy and identify gaps/opportunities
4. Store findings in agent_memory under category "context" with key "competitor:[domain]"
5. If patterns emerge across multiple scans, update the weekly digest

### Output format
Return a structured analysis with: company_name, domain, recent_content (titles/topics), positioning_summary, our_gaps, opportunities`,
  },
  {
    name: 'contact_finder',
    description: 'Find business contacts by company domain. Use when: prospecting by company domain, finding email addresses for outreach. NOT for: managing existing leads (use manage_leads).',
    category: 'crm',
    handler: 'internal:contact_finder',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'contact_finder',
        parameters: {
          type: 'object',
          required: [
            'domain',
          ],
          properties: {
            limit: {
              type: 'number',
              description: 'Max contacts for domain_search (default 10)',
            },
            action: {
              enum: [
                'domain_search',
                'email_finder',
              ],
              type: 'string',
              description: 'Search type (default: domain_search)',
            },
            domain: {
              type: 'string',
              description: 'Company domain (e.g. acme.com)',
            },
            last_name: {
              type: 'string',
              description: 'Last name (required for email_finder)',
            },
            first_name: {
              type: 'string',
              description: 'First name (required for email_finder)',
            },
          },
        },
        description: 'Find business contacts by company domain. Use when: prospecting by company domain, finding email addresses for outreach. NOT for: managing existing leads (use manage_leads).',
      },
    },
    instructions: `## Contact Finder Skill

Use this to find email addresses and contact information for people at a company.

### Actions
- **domain_search**: Find all known contacts at a domain. Good for building a contact list.
- **email_finder**: Find a specific person's email by their name + company domain. Good for targeted outreach.

### When to use
- After identifying a prospect company (you need the domain)
- When preparing introduction letters (find the decision maker)
- Lead enrichment: add contacts to existing companies

### Requirements
- Requires HUNTER_API_KEY secret. Will soft-fail without it.
- Extract domain from company URL: "https://www.acme.com/about" → "acme.com"

### Tips
- Always strip "www." from domains
- Check confidence scores: >90 is reliable, <50 is risky
- For domain_search, limit to 10 to conserve API credits`,
  },
  {
    name: 'send_email_to_lead',
    description: 'Send a one-to-one outreach, follow-up, or nurture email YOU wrote (subject + content_md) to a single lead. Use when: reaching out to a specific lead, following up after lead activity, sending personalized nurture. NOT for: bulk newsletters (use manage_newsletters), creating drafts only (use lead_nurture_sequence). Always supports dry_run for safe preview.',
    category: 'crm',
    handler: 'module:crm',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'send_email_to_lead',
        description: 'Send a one-to-one outreach, follow-up, or nurture email you wrote (subject + content_md or body_html) to a single lead. A missing subject or body is refused with the lead\'s context.',
        parameters: {
          type: 'object',
          required: [
            'lead_id',
          ],
          properties: {
            lead_id: {
              type: 'string',
              description: 'Lead UUID',
            },
            subject: {
              type: 'string',
              description: 'Email subject — you write it',
            },
            content_md: {
              type: 'string',
              description: 'Email body in markdown — you write it (preferred; rendered inbox-safe). A line "→ [Label](url)" becomes a button.',
            },
            body_html: {
              type: 'string',
              description: 'Email body as HTML, instead of content_md',
            },
            purpose: {
              type: 'string',
              enum: [
                'outreach',
                'follow_up',
                'nurture',
                'reply',
              ],
              description: 'Email purpose — recorded on the lead activity',
            },
            language: {
              type: 'string',
              description: "Language the email is written in, ISO code (default the site's language) — the text is checked against it",
            },
            dry_run: {
              type: 'boolean',
              description: 'If true, returns the draft without sending. Default false.',
            },
          },
        },
      },
    },
    instructions: 'You write the email — this skill writes nothing and sends nothing you did not write. Read the lead first (manage_leads get), then pass subject + content_md (markdown) in the site\'s language; without them the call is refused (CONTENT_REQUIRED) and answers the lead\'s context. A ruled-out claim from Business Identity or the wrong language is refused too. Use dry_run=true first to preview before sending. The skill auto-checks lead_activities for prior unsubscribed/bounced/complained events and refuses to send. Logs every send to lead_activities (type=email_sent or email_failed).',
  },
  {
    name: 'lead_pipeline_review',
    description: 'Reviews leads by status and score, suggests follow-up, and returns the weighted deal forecast (deal value × stage probability from the pipeline stage engine), with the open pipeline split into what customers have in hand and the sellers\' own estimates (forecast.open_by_source: quoted | estimate). Use when: heartbeat pipeline review, prioritizing lead outreach, sales forecasting. NOT for: updating lead status (use manage_leads) or editing stages (use manage_pipeline_stage).',
    category: 'crm',
    handler: 'module:crm',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'lead_pipeline_review',
        parameters: {
          type: 'object',
          properties: {
            limit: {
              type: 'number',
            },
            status_filter: {
              enum: [
                'prospect',
                'lead',
                'opportunity',
                'customer',
                'lost',
                'all',
              ],
              type: 'string',
              description: 'A lead status (the values leads actually carry), or all.',
            },
            days_since_contact: {
              type: 'number',
              description: 'A lead untouched for this many days counts as stale (default 14).',
            },
          },
        },
        description: 'Reviews leads by status and score, suggests follow-up. Use when: heartbeat pipeline review, prioritizing lead outreach. NOT for: updating lead status (use manage_leads).',
      },
    },
    instructions: 'Audit the lead pipeline. Use prospect_research to enrich hot leads. Suggest follow-up actions.',
  },
  {
    name: 'manage_pipeline_stage',
    description: 'Manage configurable pipeline stages for leads, deals, or tickets (the shared stage engine). Use when: customizing a sales/support pipeline, adding/renaming stages, setting win probability. NOT for: moving a record into a stage (use manage_leads/manage_deal/ticket tools).',
    category: 'crm',
    handler: 'rpc:manage_pipeline_stage',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'manage_pipeline_stage',
        description: 'List/create/update/delete pipeline stages per entity_type (lead|deal|ticket). Stages carry sort_order, win probability, and is_won/is_lost/fold flags.',
        parameters: {
          type: 'object',
          required: ['p_action'],
          properties: {
            p_action: { type: 'string', enum: ['list', 'create', 'update', 'delete'] },
            p_entity_type: { type: 'string', enum: ['lead', 'deal', 'ticket'] },
            p_stage_id: { type: 'string', format: 'uuid', description: 'Target stage (update/delete)' },
            p_key: { type: 'string', description: 'Stable slug; auto-derived from name if omitted' },
            p_name: { type: 'string' },
            p_sort_order: { type: 'number' },
            p_probability: { type: 'number', description: 'Win probability 0-100 (deals/leads forecast)' },
            p_is_won: { type: 'boolean' },
            p_is_lost: { type: 'boolean' },
            p_fold: { type: 'boolean', description: 'Collapse this column in the kanban by default' },
          },
        },
      },
    },
    instructions: 'The shared stage engine for lead/deal/ticket pipelines. list returns stages ordered by sort_order. create auto-derives p_key from p_name when omitted. probability feeds weighted forecasting. Admin/service-role only for create/update/delete.',
  },
  {
    name: 'find_duplicate_leads',
    description: 'Find likely duplicate leads by name similarity or matching email — normalizes plus-addressing and case so aliases collapse (anna+x@d ≡ anna+y@d ≡ anna@d) (read-only). Use when: cleaning the CRM, before adding a lead that might already exist, after a bulk import. NOT for: merging the pair (merge_leads); creating/editing leads (manage_leads).',
    category: 'crm',
    handler: 'rpc:find_duplicate_leads',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'find_duplicate_leads',
        description: 'List candidate duplicate lead pairs scored by trigram name similarity and normalized-email match (plus-addressing and case stripped). A matching normalized email scores 1.0.',
        parameters: {
          type: 'object',
          properties: {
            p_threshold: { type: 'number', description: 'Name similarity 0-1 (default 0.45)' },
            p_limit: { type: 'number', description: 'Max pairs (default 25)' },
            p_lead_id: { type: 'string', description: 'Optional: only the duplicates of THIS lead. Use it when the question is about one person — in a CRM with many look-alike names the pair you care about can fall outside p_limit otherwise.' },
          },
        },
      },
    },
    instructions: 'Read-only. Returns pairs {lead_a, name_a, email_a, status_a, lead_b, name_b, email_b, status_b, score, same_email} ordered by score. To resolve a pair, call merge_leads with the record to KEEP as p_primary_id. Email comparison ignores +tags and case, so gmail-style aliases of the same person are caught even though the raw strings differ.',
  },
  {
    name: 'merge_leads',
    description: "Merge two duplicate leads into one: moves the duplicate's tasks, deals, activities, quotes, invoices, tickets and webinar registrations onto the primary, fills empty primary fields from the duplicate, sums their scores, then deletes the duplicate. Use when: resolving a pair from find_duplicate_leads, consolidating a re-imported contact. NOT for: deleting a single lead (manage_leads delete); finding duplicates (find_duplicate_leads).",
    category: 'crm',
    handler: 'rpc:merge_leads',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'merge_leads',
        description: 'Merge a duplicate lead into a primary one; reassigns every child record (tasks, deals, activities, invoices, quotes, tickets, webinar registrations) then deletes the duplicate. Pass the record to KEEP as p_primary_id.',
        parameters: {
          type: 'object',
          required: ['p_primary_id', 'p_duplicate_id'],
          properties: {
            p_primary_id: { type: 'string', format: 'uuid', description: 'UUID of the lead to KEEP (winner). Choose the more complete / more advanced record.' },
            p_duplicate_id: { type: 'string', format: 'uuid', description: 'UUID of the lead to merge in and then delete.' },
          },
        },
      },
    },
    instructions: 'Destructive: deletes p_duplicate_id after moving its children to p_primary_id, so no tasks/deals/history are lost. Pick the keeper as primary — usually the record whose status is further along (customer > opportunity > lead). Scores are summed; empty primary fields are filled from the duplicate. Returns {moved:{table:count}}. Run find_duplicate_leads first to get the pair.',
  },
  {
    name: 'manage_consent',
    description:
      'GDPR consent center: record granted/revoked consent per contact email and type (marketing_email, newsletter, sms, profiling, analytics), check current state, read the full audit history. Use when: a contact opts in/out of marketing, before outreach ("may I email this person?"), documenting a GDPR request. NOT for: newsletter list membership itself (manage_newsletter_subscribers) or sending email.',
    category: 'crm',
    handler: 'rpc:manage_consent',
    scope: 'internal',
    trust_level: 'notify',
    tool_definition: {
      type: 'function',
      function: {
        name: 'manage_consent',
        description:
          'grant/revoke/check/history/list over contact_consents — an append-only audit trail; current state = latest event per email+type. check also reports newsletter unsubscribe status. Public unsubscribes (/newsletter/manage) sync into the trail automatically.',
        parameters: {
          type: 'object',
          required: ['p_action'],
          properties: {
            p_action: { type: 'string', enum: ['grant', 'revoke', 'check', 'history', 'list'] },
            p_email: { type: 'string', description: 'Contact email (required for grant/revoke/check/history)' },
            p_consent_type: {
              type: 'string',
              enum: ['marketing_email', 'newsletter', 'sms', 'profiling', 'analytics'],
              description: 'Consent type (default marketing_email)',
            },
            p_source: { type: 'string', description: 'Where the consent event came from, e.g. form, phone call, admin' },
            p_note: { type: 'string' },
            p_limit: { type: 'integer', default: 100 },
          },
        },
      },
    },
    instructions:
      'Append-only: grant/revoke always add a new event (never edit history) — GDPR documentation requirement. check returns the current state per type ("none" = never recorded). send_bulk_lead_email automatically excludes contacts whose marketing_email or newsletter consent is revoked, and unsubscribed newsletter subscribers.',
  },
  {
    name: 'send_bulk_lead_email',
    description:
      'Send one email to a whole lead segment (mass mail) with automatic unsubscribe-list and consent exclusions plus an unsubscribe footer link. Use when: announcing something to all opportunities, reactivating cold leads, campaign-style outreach to CRM contacts. NOT for: a personal 1:1 email (send_email_to_lead), newsletter issues to subscribers (send_newsletter), or drip sequences (lead_nurture_sequence).',
    category: 'communication',
    handler: 'rpc:send_bulk_lead_email',
    scope: 'internal',
    trust_level: 'approve',
    tool_definition: {
      type: 'function',
      function: {
        name: 'send_bulk_lead_email',
        description:
          'Selects leads by status/source/score/stage, excludes unsubscribed + consent-revoked emails, appends an unsubscribe footer and dispatches through the email-send router. p_dry_run=true previews the audience without sending. Records a blast log + per-recipient rows + lead activity.',
        parameters: {
          type: 'object',
          required: ['p_subject', 'p_body_html'],
          properties: {
            p_subject: { type: 'string' },
            p_body_html: { type: 'string', description: 'Email body HTML (footer with unsubscribe link is appended automatically)' },
            p_statuses: { type: 'array', items: { type: 'string', enum: ['lead', 'opportunity', 'customer', 'lost'] }, description: 'Filter: lead statuses to include (default all)' },
            p_sources: { type: 'array', items: { type: 'string' }, description: 'Filter: lead sources to include' },
            p_min_score: { type: 'integer', description: 'Filter: minimum lead score' },
            p_stage_key: { type: 'string', description: 'Filter: pipeline stage key' },
            p_limit: { type: 'integer', default: 100, description: 'Max recipients (cap 500)' },
            p_dry_run: { type: 'boolean', default: false, description: 'Preview audience + exclusions without sending' },
          },
        },
      },
    },
    instructions:
      'ALWAYS run p_dry_run=true first and sanity-check targeted/excluded counts before the real send. Exclusions: newsletter_subscribers.status=unsubscribed and contacts with revoked marketing_email/newsletter consent (manage_consent). Recipients are upserted onto the newsletter subscriber list so the standard /newsletter/manage unsubscribe link works. Sends are dispatched async via the email-send router; "sent" means dispatched. Returns blast_id — recipients are in lead_email_blast_recipients.',
  },
  {
    name: 'predict_lead_score',
    description:
      'Predictive lead scoring: estimate a lead\'s win probability from historical closed outcomes (won vs lost) using attribute likelihoods — source, email domain type, phone/company presence, engagement level. Use when: prioritizing which leads to work, qualifying pipeline quality, updating scores from evidence rather than activity points. NOT for: activity-point scoring (qualify_lead) or enriching company data (enrich_company). Requires one of: p_lead_id or p_email.',
    category: 'crm',
    handler: 'rpc:predict_lead_score',
    scope: 'internal',
    trust_level: 'notify',
    tool_definition: {
      type: 'function',
      function: {
        name: 'predict_lead_score',
        description:
          'Naive-Bayes style model over closed leads (customer/converted = won, lost = lost) with Laplace smoothing; falls back to an attribute heuristic when history < 10 closed leads. Returns win_probability_pct + per-factor likelihood ratios. p_apply=true writes the probability to leads.score.',
        parameters: {
          type: 'object',
          properties: {
            p_lead_id: { type: 'string', format: 'uuid', description: 'Lead to score' },
            p_email: { type: 'string', description: 'Alternative: newest lead with this email' },
            p_apply: { type: 'boolean', default: false, description: 'Write the probability (0-100) to leads.score and log a lead activity' },
          },
        },
      },
    },
    instructions:
      'Model detail: P(win) prior × likelihood ratio per feature (source, free vs corporate email domain, has_phone, has_company, activity-count bucket), Laplace-smoothed. factors[] explains each feature\'s direction — use it to tell the user WHY the lead scored high/low. model=heuristic_fallback means <10 closed leads exist yet; the score is attribute-based until history accumulates. Complements qualify_lead (engagement points): qualify_lead measures activity, this predicts outcome.',
  },
  {
    name: 'manage_tag',
    description: 'Tags: the shared labels put on contacts, companies, deals and other records — name, address, colour, what they are for. Use when: setting up how records are labelled; adding, renaming or retiring a tag. NOT for: putting a tag on a record (tag_entity).',
    category: 'crm',
    handler: 'db:tags',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'manage_tag',
        description: 'CRUD on tags.',
        parameters: {
          type: 'object',
          properties: {
            action: { type: 'string', enum: ['list', 'get', 'create', 'update', 'delete'] },
            tag_id: { type: 'string', format: 'uuid', description: 'The row (get, update, delete).' },
            name: { type: 'string' },
            slug: { type: 'string', description: 'Unique; derived from the name when omitted.' },
            color: { type: 'string', description: 'Hex colour.' },
            scope: { type: 'string', description: 'What it is meant for, e.g. contact, deal; empty = anything.' },
            description: { type: 'string' },
          },
          required: ['action'],
          'x-action-required': { create: ['name'], update: ['tag_id'] },
        },
      },
    },
    instructions: 'Look for an existing tag (list with search) before creating one: two tags with one meaning split every list.',
  },
];

export const crmModule = defineModule<CRMLeadInput, CRMLeadOutput>({
  id: 'leads',
  name: 'CRM',
  version: '1.0.0',
  processes: ['lead-to-customer'],
  maturity: 'L4',
  description: 'Create and manage leads',
  capabilities: ['content:receive', 'data:write', 'webhook:trigger'],
  tier: 'standard',
  inputSchema: crmLeadInputSchema,
  outputSchema: crmLeadOutputSchema,

  skills: [ 'manage_tag',
    'add_lead',
    'manage_leads',
    'lead_pipeline_review',
    // 'lead_nurture_sequence' is owned by newsletter-module — declared there only.
    'crm_task_list',
    'crm_task_create',
    'crm_task_update',
    // Cross-cutting platform skills (polymorphic across entities) — owned here.
    'manage_activities',
    'manage_tags',
    'tag_entity',
    'follow_entity',
    'manage_saved_views',
    'manage_pipeline_stage',
    'find_duplicate_leads',
    'merge_leads',
  ],
  data: {
    tables: ['lead_activities', 'leads', 'crm_tasks', 'activities'],
  },
  skillSeeds: CRM_SKILLS,

  automations: [
    {
      name: 'qualify_new_leads',
      description:
        'Sweeps unqualified leads (ai_qualified_at is null) every 15 minutes and scores them. Replaces the old browser-side trigger, which called an internal skill with the anon key and therefore never ran for actual visitors — the only people forms exist for.',
      trigger_type: 'cron',
      trigger_config: { expression: '*/15 * * * *', work_probe: 'leads_to_qualify' },
      skill_name: 'qualify_lead',
      skill_arguments: {},
      executor: 'platform',
    },
  ],

  async publish(input: CRMLeadInput): Promise<CRMLeadOutput> {
    try {
      const validated = crmLeadInputSchema.parse(input);

      const { data: existingLead } = await supabase
        .from('leads')
        .select('id, score, status')
        .eq('email', validated.email)
        .maybeSingle();

      if (existingLead) {
        const newScore = (existingLead.score || 0) + (validated.initial_score || 5);
        await supabase
          .from('leads')
          .update({ score: newScore, updated_at: new Date().toISOString() })
          .eq('id', existingLead.id);

        return { success: true, lead_id: existingLead.id, is_new: false, score: newScore, status: existingLead.status };
      }

      const leadData: {
        email: string; name: string | null; phone: string | null;
        source: string; source_id: string | null; score: number; status: 'lead';
      } = {
        email: validated.email,
        name: validated.name || null,
        phone: validated.phone || null,
        source: validated.source,
        source_id: validated.source_id || null,
        score: validated.initial_score || 10,
        status: 'lead',
      };

      const { data, error } = await supabase
        .from('leads')
        .insert(leadData)
        .select('id, score, status')
        .single();

      if (error) {
        logger.error('[CRMModule] Insert error:', error);
        return { success: false, error: error.message };
      }

      try {
        await triggerWebhook({
          event: 'form.submitted',
          data: { type: 'lead_created', id: data.id, email: validated.email, source: validated.source, source_module: validated.meta?.source_module },
        });
      } catch (webhookError) {
        logger.warn('[CRMModule] Webhook trigger failed:', webhookError);
      }

      return { success: true, lead_id: data.id, is_new: true, score: data.score, status: data.status };
    } catch (error) {
      logger.error('[CRMModule] Error:', error);
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  },
});
