import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { deliveryOutcome } from '@/lib/service-delivery';

// An agreement could invoice, and nothing started it: delivery changed a word on
// the service, the invoice was one line without the customer's company, the
// installation was never charged, and "sent" mailed nobody (2026-12-15).
const root = join(__dirname, '../../..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const migrations = readdirSync(join(root, 'supabase/migrations')).filter((f) => f.endsWith('.sql')).sort();
/** The body of a function as the newest migration that defines it leaves it. */
const body = (fn: string) => {
  const head = new RegExp(`CREATE OR REPLACE FUNCTION public\\.${fn}\\(`);
  const file = migrations.filter((f) => head.test(read(`supabase/migrations/${f}`))).pop()!;
  const sql = read(`supabase/migrations/${file}`);
  const from = sql.slice(sql.search(head));
  const quote = /AS (\$\w*\$)/.exec(from)![1];
  return from.slice(0, from.indexOf(quote, from.indexOf(quote) + quote.length));
};

describe('a delivered service is invoiced', () => {
  it('delivery starts the billing, and keeps a later date somebody promised', () => {
    const deliver = body('mark_service_delivered');
    expect(deliver).toMatch(/SET billing_enabled = true, billing_next_date = GREATEST\(v_day, COALESCE\(billing_next_date, v_day\)\)/);
    // Billing a person switched off stays off; a module that is off invoices nothing.
    expect(deliver).toMatch(/NOT p_start_billing OR c\.billing_last_invoice_id IS NOT NULL\) THEN 'off'/);
    expect(deliver).toMatch(/v_modules->'invoicing'->>'enabled'/);
  });

  it('the invoice, the preview and the sweeps ask one function what is due', () => {
    for (const fn of ['generate_contract_invoice', 'preview_contract_invoice', 'enqueue_contract_billing_tasks', 'run_contract_billing']) {
      expect(body(fn), fn).toContain('public._contract_invoice_lines(');
    }
    // The edge job had a loop of its own; it asks the sweep.
    const job = read('supabase/functions/contract-billing-cron/index.ts');
    expect(job).toContain('rpc("run_contract_billing")');
    expect(job).not.toContain('generate_contract_invoice');
  });

  it('a service awaiting delivery is not invoiced, unless the agreement billed it before this rule', () => {
    expect(body('_contract_invoice_lines')).toMatch(/b\.status::text = 'provisioning' AND b\.billed_through IS NOT NULL/);
  });

  it('the invoice carries the company and tells the bus', () => {
    const generate = body('generate_contract_invoice');
    expect(generate).toMatch(/contract_id, company_id\s*\) VALUES/);
    expect(generate).toContain("emit_platform_event('contract.invoiced'");
  });

  it('the customer is mailed whoever made the invoice, and once', () => {
    const seed = read('src/lib/modules/contracts-module.ts');
    expect(seed).toMatch(/trigger_config: \{ event: 'contract\.invoiced' \},\s+skill_name: 'send_contract_invoice'/);
    expect(read('supabase/functions/comms-send/index.ts')).toContain("send_contract_invoice: 'invoice_email'");
    const mail = read('supabase/functions/comms-send/invoice_email.ts');
    // Claimed before the send, given back when nothing went out.
    expect(mail.indexOf("claim.is('emailed_at', null)")).toBeGreaterThan(0);
    expect(mail.indexOf("claim.is('emailed_at', null)")).toBeLessThan(mail.indexOf("invoke('email-send'"));
    expect(mail).toMatch(/if \(claimed\) \{[\s\S]{0,120}emailed_at: null/);
  });

  it('the person is told what happened to the invoicing', () => {
    const say = (billing: string, next_invoice_date: string | null = null) => deliveryOutcome({ delivered: true, billing: billing as never, next_invoice_date }, (d) => d);
    expect(say('started', '2026-12-16')).toBe('The agreement is invoiced from 2026-12-16.');
    expect(say('joins', '2027-01-16')).toContain('next invoice, 2027-01-16');
    expect(say('no_recurring_fee')).toContain('no recurring fee');
    expect(deliveryOutcome({ delivered: false, note: 'Nothing was changed.' }, (d) => d)).toBe('Nothing was changed.');
    // Every answer the database gives has its sentence.
    const answers = [...body('mark_service_delivered').matchAll(/THEN '(\w+)'|ELSE '(\w+)' END;/g)].map((m) => m[1] ?? m[2]);
    expect(answers.length).toBeGreaterThanOrEqual(7);
    for (const a of answers.filter((x) => x !== 'no_agreement')) expect(say(a, '2026-01-01'), a).toBeTruthy();
  });
});
