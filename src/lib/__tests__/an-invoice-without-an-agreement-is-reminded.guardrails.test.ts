import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_INVOICE_REMINDERS, readInvoiceReminderSettings, reminderPlanInWords } from '@/lib/reminder-plan';
import { invoicingModule } from '@/lib/modules/invoicing-module';

/**
 * An invoice with no agreement is reminded too (2026-12-17).
 *
 * An agreement's invoices were reminded by themselves; an invoice made by
 * hand, from a quote or from timesheets was not. The sweep that would do it
 * was never scheduled and could not be: it wrote a reminder for every overdue
 * invoice every day it ran. Now there is one rule for every invoice, and the
 * business's own plan for the invoices of no agreement.
 */
const root = join(__dirname, '../../..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const migration = read('supabase/migrations/20261217160000_fakturan-utan-avtal-paminns.sql');
const sweep = read('supabase/functions/comms-send/invoice_reminders.ts');
const rail = read('supabase/functions/comms-send/index.ts');

describe('one rule for every invoice', () => {
  it('the plan is the agreement\'s, or the business\'s for an invoice that has none', () => {
    expect(migration).toMatch(/unnest\(CASE WHEN i\.contract_id IS NULL THEN v_business ELSE c\.billing_reminder_offsets END\)/);
    expect(migration).toMatch(/THEN i\.contract_id IS NOT NULL AND c\.billing_reminders_enabled\s+ELSE i\.contract_id IS NULL/);
    expect(migration).toContain("v_business integer[] := public.invoice_reminder_days();");
  });

  it('the agreements\' own name asks the same rule', () => {
    expect(migration).toMatch(/FUNCTION public\.claim_contract_invoice_reminders\([^)]*\)[\s\S]{0,160}SELECT public\.claim_invoice_reminders\(p_dry_run, p_limit, 'agreement'\);/);
  });

  it('a subscription being chased for a failed payment is left to that sequence', () => {
    expect(migration).toMatch(/dunning_sequences d\s+WHERE d\.subscription_id = i\.subscription_id AND d\.status IN \('active', 'paused'\)/);
  });

  it('the daily ladder is gone, and nothing calls it', () => {
    expect(migration).toContain('DROP FUNCTION IF EXISTS public.send_dunning_reminders(boolean);');
    const callers: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(join(root, dir), { withFileTypes: true })) {
        const p = `${dir}/${e.name}`;
        if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p); continue; }
        if (!/\.tsx?$/.test(e.name) || /\.test\.tsx?$/.test(e.name) || p.endsWith('integrations/supabase/types.ts')) continue;
        const src = read(p);
        if (/rpc\(\s*['"]send_dunning_reminders['"]/.test(src) || /from\(\s*['"]invoice_dunning_actions['"]\)/.test(src)) callers.push(p);
      }
    };
    walk('supabase/functions');
    walk('src');
    walk('scripts');
    expect(callers).toEqual([]);
  });

  it('nothing but the rule reads the business\'s plan to decide a send', () => {
    const readers: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(join(root, dir), { withFileTypes: true })) {
        const p = `${dir}/${e.name}`;
        if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p); continue; }
        if (/\.ts$/.test(e.name) && /['"]invoice_reminders['"]/.test(read(p))) readers.push(p);
      }
    };
    walk('supabase/functions');
    // The catalogue describes the setting, and the mail rail has a kind of the
    // same word (the agreements' sweep). Neither reads the plan.
    const named = ['supabase/functions/_shared/settings/catalog.ts', 'supabase/functions/comms-send/index.ts'];
    expect(readers.filter((p) => !named.includes(p)).sort()).toEqual([]);
    expect(read('supabase/functions/comms-send/index.ts')).not.toMatch(/site_settings/);
  });
});

describe('the plan as it is read', () => {
  it('nothing stored is on, 7 and 14 days after the due date', () => {
    expect(readInvoiceReminderSettings(undefined)).toEqual(DEFAULT_INVOICE_REMINDERS);
    expect(readInvoiceReminderSettings(null)).toEqual({ enabled: true, days: [7, 14] });
    expect(migration).toMatch(/IF p_setting IS NULL OR jsonb_typeof\(p_setting\) <> 'object' THEN RETURN ARRAY\[7, 14\]; END IF;/);
  });

  it('the browser reads the stored setting as the database does', () => {
    expect(readInvoiceReminderSettings({ enabled: false, days: [7, 14] })).toEqual({ enabled: false, days: [7, 14] });
    expect(readInvoiceReminderSettings({ enabled: true, days: [20, 5, 5, 'x', 2.5, 4000] }).days).toEqual([5, 20]);
    expect(readInvoiceReminderSettings({ days: [] })).toEqual({ enabled: true, days: [] });
    expect(readInvoiceReminderSettings({ days: '7, 14' }).days).toEqual([7, 14]);
    expect(readInvoiceReminderSettings([7, 14])).toEqual(DEFAULT_INVOICE_REMINDERS);
  });

  it('the card reads it back in words, and saves the two fields the rule reads', () => {
    const card = read('src/components/admin/invoices/PaymentRemindersCard.tsx');
    expect(card).toContain('reminderPlanInWords(days)');
    expect(card).toContain('save.mutate({ enabled, days })');
    expect(reminderPlanInWords([7, 14])).toBe('While an invoice is unpaid, the customer is e-mailed a reminder 7 and 14 days after the due date.');
    // Above the report, not under it: the list grows with every customer, the plan is one card.
    expect(read('src/pages/admin/InvoicesPage.tsx')).toMatch(/<PaymentRemindersCard \/>\}?\s*<ArAgingReportTab \/>/);
  });

  it('the invoicing people set it, and a person not an agent', () => {
    expect(migration).toMatch(/WITH CHECK \(key = 'invoice_reminders' AND public\.can_access_module\(auth\.uid\(\), 'invoicing'\)\);/);
    expect(read('supabase/functions/_shared/settings/catalog.ts')).toMatch(/invoice_reminders: \{[\s\S]{0,420}module: 'invoicing', access: 'person'/);
  });
});

describe('it runs by itself', () => {
  it('the same sweep, by scope, as a kind of the mail rail behind the invoicing module', () => {
    expect(sweep).toContain("export const paymentReminders = sweep('business');");
    expect(rail).toContain('payment_reminders: paymentReminders,');
    expect(rail).toContain("payment_reminders: 'invoicing',");
    expect(rail).toContain("send_dunning_reminders: 'payment_reminders',");
  });

  it('the skill runs it, and an automation runs the skill every morning', () => {
    const seeds = (invoicingModule as unknown as { skillSeeds: Array<{ name: string; handler: string; tool_definition: { risk?: string; reversible?: boolean } }> }).skillSeeds;
    const skill = seeds.find((x) => x.name === 'send_dunning_reminders');
    expect(skill?.handler).toBe('edge:comms-send');
    // An unattended run of a write declared irreversible waits for a person
    // (high-stakes.ts): this one must not, or the morning never sends.
    expect(skill?.tool_definition.reversible).toBeUndefined();
    expect(skill?.tool_definition.risk).toBe('low');
    const src = read('src/lib/modules/invoicing-module.ts');
    expect(src).toMatch(/name: 'Payment reminders on invoices',[\s\S]{0,900}trigger_type: 'cron',[\s\S]{0,120}skill_name: 'send_dunning_reminders'/);
  });

  it('the invoice page may read what went out', () => {
    expect(migration).toMatch(/CREATE POLICY "Invoicing staff read invoice reminders"\s+ON public\.contract_invoice_reminders FOR SELECT TO authenticated\s+USING \(public\.can_access_module\(auth\.uid\(\), 'invoicing'\)\);/);
  });
});
