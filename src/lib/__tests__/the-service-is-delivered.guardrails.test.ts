import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderAdminNotice } from '../../../supabase/functions/_shared/notices/admin-notice';
import { UI_TEXT_SV } from '../../../supabase/functions/_shared/locale/ui-text-pack-sv';

/**
 * The service is delivered (2026-12-17).
 *
 * Between the signature and the invoice nobody was told anything: the business
 * heard "Agreement signed" with a link to the list of agreements, the delivery
 * was marked in a table of every service, and the customer's first word about
 * it was the invoice.
 */
const root = join(__dirname, '../../..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const migration = read('supabase/migrations/20261217120000_tjansten-ar-levererad.sql');
const notice = read('supabase/functions/comms-send/service_delivered.ts');
const rail = read('supabase/functions/comms-send/index.ts');
const subscriptions = read('src/lib/modules/subscriptions-module.ts');

describe('delivery is an event of the row', () => {
  it('raised when a waiting service becomes a running one with a delivery day — whoever wrote it', () => {
    expect(migration).toMatch(/OLD\.status::text = 'provisioning' AND NEW\.status::text = 'active' AND NEW\.delivered_on IS NOT NULL/);
    expect(migration).toContain("emit_platform_event('subscription.delivered'");
    expect(migration).toMatch(/AFTER UPDATE OF status ON public\.subscriptions/);
    expect(read('supabase/functions/_shared/events/platform-raised.ts')).toContain("'subscription.delivered'");
  });

  it('the function that marks a service delivered raises nothing itself: one source', () => {
    // mark_service_delivered was last written before this rule; a later version must not add an emit of its own.
    expect(read('supabase/migrations/20261215220000_den-levererade-tjansten-faktureras.sql')).not.toContain('subscription.delivered');
  });
});

describe('the customer is told, once', () => {
  it('an automation on the event runs the skill — the mail is the step\'s, not the browser\'s', () => {
    expect(subscriptions).toMatch(/name: 'Delivery notice to the customer',[\s\S]{0,600}trigger_config: \{ event: 'subscription\.delivered' \},\s+skill_name: 'send_service_delivered'/);
    expect(subscriptions).toMatch(/name: 'send_service_delivered',[\s\S]{0,1400}handler: 'edge:comms-send'/);
    expect(rail).toContain('service_delivered: serviceDelivered,');
    expect(rail).toContain("service_delivered: 'subscriptions',");
    expect(rail).toContain("send_service_delivered: 'service_delivered',");
    expect(read('src/components/admin/subscriptions/DeliverServiceDialog.tsx')).not.toMatch(/comms-send|email-send/);
  });

  it('claimed before the send and given back when nothing went out', () => {
    expect(migration).toContain('ADD COLUMN IF NOT EXISTS delivery_notice_sent_at timestamptz');
    expect(notice).toMatch(/claim\.is\('delivery_notice_sent_at', null\)/);
    expect(notice).toMatch(/if \(release\) await release\(\);/);
    expect(notice).toMatch(/release = null;\s+return json\(\{ success: true, sent: 'delivered'/);
  });

  it('never in hindsight, never for a service that is not delivered', () => {
    expect(notice).toContain("return skipped('delivered_long_ago')");
    expect(notice).toContain("return skipped('not_delivered')");
    expect(notice).toMatch(/const NEWS_DAYS = 3;/);
  });

  it('in the agreement\'s language, with words the platform also speaks in Swedish', () => {
    expect(notice).toContain('agreementLanguage(supabase, contract)');
    const keys = [...notice.matchAll(/t\('(service\.mail\.[A-Za-z]+)'/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThanOrEqual(8);
    const sv = UI_TEXT_SV;
    for (const k of keys) expect(sv[k], k).toBeTruthy();
    expect(sv['service.mail.deliveredLead']).toContain('{service}');
    expect(sv['service.mail.deliveredLead']).toContain('{date}');
  });
});

describe('the business is told what the signature started', () => {
  const ctx = {
    t: (_k: string, en: string) => en,
    f: {} as never,
    siteUrl: 'https://example.test',
    business: 'Example AB',
  };
  const signed = {
    title: 'Order 1', signed: true, counterparty_name: 'Kund AB', signer_name: 'Kim', signer_email: 'kim@example.test',
    contract_id: 'c-1', deal_id: 'd-1', to_deliver: ['Internet – Open', 'Colocation × 2'],
  };

  it('the services to deliver, what marking them does, and the deal to open', () => {
    const { subject, html } = renderAdminNotice({ kind: 'contract.answered', contract: signed }, ctx as never);
    expect(subject).toBe('Agreement signed: Order 1');
    expect(html).toContain('To deliver');
    expect(html).toContain('Internet – Open, Colocation × 2');
    expect(html).toContain('That starts the invoicing and tells the customer.');
    expect(html).toContain('https://example.test/admin/deals/d-1');
    expect(html).not.toContain('https://example.test/admin/contracts"');
  });

  it('without a deal the agreement itself; a declined agreement lists nothing to deliver', () => {
    const noDeal = renderAdminNotice({ kind: 'contract.answered', contract: { ...signed, deal_id: null } }, ctx as never).html;
    expect(noDeal).toContain('https://example.test/admin/contracts/c-1');
    const declined = renderAdminNotice({ kind: 'contract.answered', contract: { ...signed, signed: false } }, ctx as never).html;
    expect(declined).not.toContain('To deliver');
    expect(declined).toContain('https://example.test/admin/contracts/c-1');
  });

  it('a signature whose services were not started says so', () => {
    const html = renderAdminNotice({ kind: 'contract.answered', contract: { ...signed, to_deliver: [], service_error: 'no price on line 2' } }, ctx as never).html;
    expect(html).toContain('its services were not started: no price on line 2');
  });

  it('the signing function hands the notice those facts', () => {
    const sign = read('supabase/functions/contract-sign/index.ts');
    expect(sign).toMatch(/\.eq\('contract_id', contract\.id\)\.eq\('status', 'provisioning'\)/);
    expect(sign).toContain('to_deliver: toDeliver,');
    expect(sign).toContain('deal_id: dealId,');
    expect(sign).toContain('service_error: serviceError,');
  });
});

describe('the step is taken on the deal', () => {
  it('a waiting service has its button there, and the deal is read again after it', () => {
    const card = read('src/components/admin/deals/DealTrailCard.tsx');
    expect(card).toMatch(/canEdit && s\.status === 'provisioning' && \(\s+<Button[^>]*onClick=\{\(\) => setDelivering/);
    expect(card).toContain('<DeliverServiceDialog');
    expect(read('src/components/admin/subscriptions/DeliverServiceDialog.tsx')).toMatch(/'contract-invoice-preview', 'deal'\]/);
  });

  it('the dialog says what the customer is told only while the automation is on', () => {
    const dialog = read('src/components/admin/subscriptions/DeliverServiceDialog.tsx');
    expect(dialog).toContain("const DELIVERY_NOTICE = 'Delivery notice to the customer';");
    expect(subscriptions).toContain("name: 'Delivery notice to the customer',");
    expect(dialog).toMatch(/\{noticeOn && \(/);
  });
});
