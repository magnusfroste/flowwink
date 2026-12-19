/**
 * A service (a subscriptions row) and a product are records with an address
 * (docs/contributing/admin-surfaces.md): the middle is what is sold or held;
 * Activity — history, notes and tasks, agents — open by default; the side
 * panel — what we know, with Ask — closed until opened; the name in the
 * breadcrumb is the record's menu, delete last.
 *
 * Before (until 2026-12-19): a service was a table row with a ··· menu, a
 * product a card and a dialog, neither with a page of its own.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serviceHistory } from '@/lib/service-record';
import { entityLink } from '@/lib/entity-link';
import { OBJECT_ROUTES } from '@/lib/agent-work';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8');
const app = read('src/App.tsx');
const pages = {
  service: read('src/pages/admin/ServiceDetailPage.tsx'),
  product: read('src/pages/admin/ProductRecordPage.tsx'),
};

describe('a service and a product have an address', () => {
  it('are pages of their own, and their lists open them', () => {
    expect(app).toMatch(/path: "\/admin\/subscriptions\/:id", element: <ServiceDetailPage \/>/);
    expect(app).toMatch(/path: "\/admin\/products\/:id", element: <ProductRecordPage \/>/);
    expect(read('src/pages/admin/SubscriptionsPage.tsx')).toContain('to={`/admin/subscriptions/${sub.id}`}');
    expect(read('src/pages/admin/ProductsPage.tsx')).toContain('to={`/admin/products/${product.id}`}');
  });

  it('a link to either goes to its page', () => {
    expect(entityLink('subscription', 'x')).toBe('/admin/subscriptions/x');
    expect(entityLink('product', 'x')).toBe('/admin/products/x');
    expect(OBJECT_ROUTES.find((r) => r.param === 'subscription_id')?.href('x')).toBe('/admin/subscriptions/x');
    expect(OBJECT_ROUTES.find((r) => r.param === 'product_id')?.href('x')).toBe('/admin/products/x');
  });

  it('the agents\' work is found by an index of its own', () => {
    const agentWork = read('src/components/admin/crm/RecordAgentWork.tsx');
    expect(agentWork).toContain("['subscription_id', scope.subscriptionId]");
    expect(agentWork).toContain("['product_id', scope.productId]");
    const mig = read('supabase/migrations/20261219160000_agentens-arbete-pa-tjanst-och-produkt.sql');
    expect(mig).toMatch(/agent_activity_input_subscription_id_idx[\s\S]*input->>'subscription_id'/);
    expect(mig).toMatch(/agent_activity_input_product_id_idx[\s\S]*input->>'product_id'/);
  });

  for (const [kind, page] of Object.entries(pages)) {
    it(`the ${kind} page has the record's two panels and its name is the menu`, () => {
      expect(page).toContain('<RecordTitleMenu');
      expect(page).toContain('<ReadingColumn width="record"');
      expect(page.match(/<SidePanel\b/g)?.length).toBe(2);
      expect(page).toMatch(/useSidePanelState\('[a-z]+-activity', '[a-z]+', true\)/);
      expect(page).toContain('<AskTab');
      expect(page).toContain('BOTH_FIT = 1600');
      // Delete is last in the name's menu, after a separator — never beside the primary action.
      const menu = page.slice(page.indexOf('<RecordTitleMenu'), page.indexOf('</RecordTitleMenu>'));
      expect(menu.lastIndexOf('<DropdownMenuSeparator />')).toBeLessThan(menu.lastIndexOf('Delete'));
      const bar = page.slice(page.indexOf('</nav>'), page.indexOf('<main'));
      expect(bar).not.toMatch(/Delete/);
    });
  }

  it('the list and the page share one set of steps and words', () => {
    for (const src of [read('src/pages/admin/SubscriptionsPage.tsx'), pages.service]) {
      expect(src).toContain("from '@/lib/service-actions'");
      expect(src).toContain('SERVICE_STATUS[');
      expect(src).not.toContain("rpc('delete_subscription'");
      expect(src).not.toContain("rpc('cancel_manual_subscription'");
    }
  });
});

describe('a service tells what happened with it', () => {
  it('newest first, invoices issued and paid, drafts left out', () => {
    const h = serviceHistory(
      { created_at: '2026-01-01T10:00:00Z', delivered_on: '2026-01-15', canceled_at: '2026-06-01T00:00:00Z' },
      [
        { invoice_number: 'CTR-2026-00001', issue_date: '2026-02-01', status: 'paid', paid_at: '2026-02-10T00:00:00Z' },
        { invoice_number: 'CTR-2026-00002', issue_date: '2026-03-01', status: 'draft', paid_at: null },
      ],
    );
    expect(h.map((e) => e.kind)).toEqual(['canceled', 'paid-CTR-2026-00001', 'invoiced-CTR-2026-00001', 'delivered', 'created']);
  });
});
