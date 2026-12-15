/**
 * An order is a record with an address (docs/contributing/admin-surfaces.md):
 * what was bought, where it goes and how far it has come in the middle; what
 * happens with it in the Activity panel; what we know about it in the side
 * panel; the order number in the breadcrumb is its menu.
 *
 * Before (until 2026-12-15): a dialog over the order list with no address of
 * its own — tags, facts, a status picker, delivery, fulfillment, products,
 * the total, a confirmation button, Stripe ids, the event history and notes
 * stacked in one column.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8');
const page = read('src/pages/admin/OrderDetailPage.tsx');
const list = read('src/pages/admin/OrdersPage.tsx');
const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
const bar = page.slice(page.indexOf('aria-label="Breadcrumb"'), page.indexOf('<main'));

describe('an order has an address', () => {
  it('is a page of its own, and the list opens it', () => {
    expect(read('src/App.tsx')).toMatch(/path: "\/admin\/orders\/:id", element: <OrderDetailPage \/>/);
    expect(list).not.toContain('<Dialog');
    expect(list).toMatch(/navigate\(`\/admin\/orders\/\$\{order\.id\}`\)/);
  });

  it('every link to an order goes to its page, and the old ?order= address forwards there', () => {
    for (const p of ['src/lib/entity-link.ts', 'src/lib/agent-work.ts', 'src/pages/admin/ShippingPage.tsx']) {
      expect(read(p), p).not.toContain('/admin/orders?order=');
    }
    expect(list).toMatch(/navigate\(`\/admin\/orders\/\$\{oldAddress\}`, \{ replace: true \}\)/);
  });
});

describe('the middle is the order', () => {
  it('who bought it, one line under it, the products, delivery and fulfillment', () => {
    expect(main).toMatch(/<h1[^>]*>\{order\.customer_name/);
    expect(main).toMatch(/Placed \{day\(order\.created_at\)\}/);
    for (const c of ['Products', 'Total', 'Deliver to', '<FulfillmentStepper', '<FulfillmentActions', '<OrderLineFulfillment']) {
      expect(main, c).toContain(c);
    }
  });

  it('status, tags, followers, history and notes are panel sections, not the middle', () => {
    for (const c of ['<Select', '<EntityTags', '<EntityFollowers', '<OrderEventHistory', '<EntityActivityTimeline', 'stripe_payment_intent']) {
      expect(main, c).not.toContain(c);
    }
  });
});

describe('two panels and a name menu, as a contact', () => {
  it('Activity is open by default and tells what happens; the side panel is what we know, closed', () => {
    expect(page).toMatch(/useSidePanelState\('order-activity', 'timeline', true\)/);
    expect(page).toMatch(/useSidePanelState\('order', 'order'\)/);
    const activity = page.slice(page.indexOf('const activitySections'), page.indexOf('const sections'));
    expect(activity).toContain('<EntityActivityTimeline entityType="order"');
    expect(activity).toContain('<OrderEventHistory');
    expect(activity).toContain('<AgentWorkList scope={{ orderId: order.id }}');
    const details = page.slice(page.indexOf('const sections'), page.indexOf('const ask'));
    for (const c of ['Payment status', '>Customer<', '>Invoice<', '<EntityTags', '<EntityFollowers', 'stripe_checkout_id']) {
      expect(details, c).toContain(c);
    }
    expect(page).toMatch(/ask=\{ask\}/);
  });

  it('one panel at a time on a narrow window', () => {
    expect(page).toMatch(/const BOTH_FIT = 1600/);
    expect(page).toMatch(/other\.open && window\.innerWidth < BOTH_FIT/);
  });

  it('the order number is its menu; no ··· in the top bar', () => {
    expect(bar).toMatch(/<RecordTitleMenu name=\{number\}/);
    expect(bar).not.toContain('MoreHorizontal');
    for (const c of ['Copy link', 'Send order confirmation', 'Create invoice']) expect(bar, c).toContain(c);
  });

  it("the order's invoice is read as the list reads it — a cancelled one is not the order's", () => {
    const q = page.slice(page.indexOf(".from('invoices')"));
    expect(q.slice(0, q.indexOf(';'))).toMatch(/order_id\.eq\.\$\{id\},notes\.ilike\.\*order:\$\{id\}\*[\s\S]*\.neq\('status', 'cancelled'\)/);
  });

  it("the agents' work on an order is found by its own index", () => {
    expect(read('src/components/admin/crm/RecordAgentWork.tsx')).toMatch(/\['order_id', scope\.orderId\]/);
    expect(read('supabase/migrations/20261215150000_agentens-arbete-pa-en-order.sql')).toMatch(/agent_activity_input_order_id_idx[\s\S]*input->>'order_id'/);
  });
});
