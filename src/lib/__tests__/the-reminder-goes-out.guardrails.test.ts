import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The reminder goes out (2026-12-17).
 *
 * An agreement's switch "Send payment reminders" was read by a loop in an edge
 * function no schedule called, which wrote its own English mail: no customer
 * was ever reminded. Which invoice is due is one rule in the database, the
 * mail is the invoice mail rail's, and an automation runs it every morning.
 */
const root = join(__dirname, '../../..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const migration = read('supabase/migrations/20261217110000_paminnelsen-gar-ut.sql');
const sweep = read('supabase/functions/comms-send/invoice_reminders.ts');
const rail = read('supabase/functions/comms-send/index.ts');
const contracts = read('src/lib/modules/contracts-module.ts');

describe('one rule says which invoice is due for a reminder', () => {
  it('the agreement\'s switch and plan, an invoice the customer was mailed, unpaid', () => {
    expect(migration).toContain('AND c.billing_reminders_enabled');
    expect(migration).toContain('unnest(c.billing_reminder_offsets)');
    expect(migration).toMatch(/COALESCE\(i\.paid_amount_cents, 0\) < i\.total_cents/);
    expect(migration).toMatch(/IF r\.emailed_at IS NULL THEN[\s\S]{0,200}'never_mailed'/);
  });

  it('never a burst, never in hindsight, never twice within two days', () => {
    expect(migration).toMatch(/SELECT max\(o\) FROM unnest\(c\.billing_reminder_offsets\) AS o WHERE i\.due_date \+ o <= v_today/);
    expect(migration).toMatch(/v_today - \(o\.due_date \+ o\.offset_days\) <= 3/);
    expect(migration).toMatch(/a\.action = 'invoice\.reminder_sent' AND a\.created_at > now\(\) - interval '2 days'/);
  });

  it('the day is the business\'s, and the rule is the service role\'s to ask', () => {
    expect(migration).toContain('v_today date := public.platform_today();');
    expect(migration).not.toMatch(/CURRENT_DATE/);
    expect(migration).toMatch(/REVOKE ALL ON FUNCTION public\.claim_contract_invoice_reminders\(boolean, integer\) FROM PUBLIC, anon, authenticated;/);
  });

  it('a reminder is claimed before the mail and settled after', () => {
    expect(migration).toMatch(/CHECK \(status IN \('claimed', 'sent'\)\)/);
    expect(sweep).toMatch(/update\(\{ status: 'sent', sent_at: [^}]+\}\)\.eq\('id', r\.reminder_id\)/);
    expect(sweep).toMatch(/delete\(\)\.eq\('id', r\.reminder_id\)\.eq\('status', 'claimed'\)/);
  });

  it('no later migration redefines the rule without its three never', () => {
    // The agreements' name may hand over to the one rule for every invoice
    // (claim_invoice_reminders, 2026-12-17); whichever function holds the rule
    // holds all three.
    const dir = join(root, 'supabase/migrations');
    const body = (sql: string, name: string) => {
      const at = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
      return at < 0 ? null : sql.slice(at, sql.indexOf('\n$$;', at));
    };
    let rule = '';
    for (const f of readdirSync(dir).filter((x) => x > '20261217110000_paminnelsen-gar-ut.sql' && x.endsWith('.sql')).sort()) {
      const sql = readFileSync(join(dir, f), 'utf8');
      const own = body(sql, 'claim_contract_invoice_reminders');
      if (own && !/public\.claim_invoice_reminders\(p_dry_run, p_limit, 'agreement'\)/.test(own)) {
        expect(own, f).toMatch(/<= 3/);
        expect(own, f).toMatch(/interval '2 days'/);
        expect(own, f).toMatch(/SELECT max\(o\)/);
      }
      rule = body(sql, 'claim_invoice_reminders') ?? rule;
    }
    expect(rule).toMatch(/<= 3/);
    expect(rule).toMatch(/interval '2 days'/);
    expect(rule).toMatch(/SELECT max\(o\)/);
    expect(rule).toMatch(/c\.billing_reminders_enabled/);
  });
});

describe('one sender', () => {
  it('the sweep hands each due reminder to the invoice mail rail, in the customer\'s language', () => {
    expect(sweep).toContain("supabase.rpc('claim_invoice_reminders', { p_dry_run: dry, p_limit: limit, p_scope: scope })");
    expect(sweep).toContain("export const handler = sweep('agreement');");
    expect(sweep).toMatch(/invoiceEmail\(new Request\(/);
    expect(sweep).toContain('reminder: true');
    expect(sweep).not.toMatch(/<html|<p>|subject:/);
  });

  it('it is a kind of the mail rail, behind the contracts module, and a skill', () => {
    expect(rail).toContain('invoice_reminders: invoiceReminders,');
    expect(rail).toContain("invoice_reminders: 'contracts',");
    expect(rail).toContain("send_contract_invoice_reminders: 'invoice_reminders',");
    expect(contracts).toMatch(/name: 'send_contract_invoice_reminders',[\s\S]{0,1400}handler: 'edge:comms-send'/);
  });

  it('the function that had a loop and an English mail of its own asks the same sweep', () => {
    const job = read('supabase/functions/contract-billing-cron/index.ts');
    expect(job).toContain('comms-send?kind=invoice_reminders');
    expect(job).not.toContain('log_contract_invoice_reminder');
    expect(job).not.toContain('billing_reminder_offsets');
    expect(job).not.toMatch(/<html|Payment overdue/);
  });

  it('nothing else reads the agreement\'s plan to decide a send', () => {
    const readers: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(join(root, dir), { withFileTypes: true })) {
        const p = `${dir}/${e.name}`;
        if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p); continue; }
        if (!/\.ts$/.test(e.name)) continue;
        if (/billing_reminder_offsets|billing_reminders_enabled/.test(read(p))) readers.push(p);
      }
    };
    walk('supabase/functions');
    // The executor only lets an agent WRITE the two fields (manage_contract).
    expect(readers.sort()).toEqual(['supabase/functions/_shared/execute/core.ts']);
  });
});

describe('it runs by itself, and the agreement says so', () => {
  it('an automation runs the skill every morning', () => {
    expect(contracts).toMatch(/name: 'Payment reminders on agreement invoices',[\s\S]{0,700}trigger_type: 'cron',[\s\S]{0,120}skill_name: 'send_contract_invoice_reminders'/);
    expect(contracts).toMatch(/skills: \[[^\]]*'send_contract_invoice_reminders'/);
  });

  it('the billing panel reads the plan back in words, and shows only what went out', () => {
    const panel = read('src/components/admin/contracts/ContractBillingPanel.tsx');
    expect(panel).toContain('reminderPlanInWords(parseOffsets())');
    expect(panel).not.toMatch(/Parsed:|Reminder offsets/);
    expect(read('src/hooks/useContractsParity.ts')).toMatch(/from\('contract_invoice_reminders'\)[\s\S]{0,260}\.eq\('status', 'sent'\)/);
    expect(read('src/components/admin/invoices/InvoiceTimeline.tsx')).toMatch(/from\('contract_invoice_reminders'\)[\s\S]{0,260}\.eq\('status', 'sent'\)/);
  });

  it('a new agreement reminds after the due date, not before it', () => {
    expect(migration).toMatch(/ALTER COLUMN billing_reminder_offsets SET DEFAULT ARRAY\[7, 14\]::integer\[\]/);
    expect(read('src/components/admin/contracts/ContractBillingPanel.tsx')).not.toContain('-3, 7, 14');
  });
});
