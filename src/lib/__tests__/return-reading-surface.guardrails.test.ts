/**
 * A return (RMA) is a record with an address (docs/contributing/admin-surfaces.md):
 * what comes back, why and where the money stands in the middle; history,
 * pickups, what goes back to the supplier, notes and agents in the Activity
 * panel; the customer, the order, the label and mail and internal notes in
 * the side panel; the RMA number in the breadcrumb is its menu; the next step
 * (approve, receive, inspect, refund) is the page's primary action.
 *
 * Before (until 2026-12-17): a drawer with four tabs over the returns list,
 * with no address, product lines without product names, and every part
 * drawn as a card with a title of its own.
 */
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { canRefund, nextReturnStep, returnHistory, returnRemaining } from '@/lib/return-labels';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8');
const page = read('src/pages/admin/ReturnDetailPage.tsx');
const list = read('src/pages/admin/ReturnsPage.tsx');
const parts = read('src/components/admin/returns/ReturnParts.tsx');
const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
const bar = page.slice(page.indexOf('aria-label="Breadcrumb"'), page.indexOf('<main'));

describe('a return has an address', () => {
  it('is a page of its own, and the list opens it', () => {
    expect(read('src/App.tsx')).toMatch(/path: "\/admin\/returns\/:id", element: <ReturnDetailPage \/>/);
    expect(existsSync(join(process.cwd(), 'src/components/admin/returns/ReturnDetailDrawer.tsx'))).toBe(false);
    expect(list).not.toContain('ReturnDetailDrawer');
    expect(list).toContain('to={`/admin/returns/${r.id}`}');
    expect(list).toContain('navigate(`/admin/returns/${r.id}`)');
  });

  it('a link to a return goes to its page', () => {
    expect(read('src/lib/entity-link.ts')).toMatch(/case 'return': return `\/admin\/returns\/\$\{entityId\}`/);
    expect(read('src/lib/agent-work.ts')).toMatch(/param: 'return_id', entity: 'return'[\s\S]{0,80}`\/admin\/returns\/\$\{id\}`/);
  });

  it('the list and the page share one set of steps and words', () => {
    for (const src of [list, page]) {
      expect(src).toContain("from '@/components/admin/returns/ReturnActions'");
      expect(src).toContain("from '@/hooks/useReturnSteps'");
      expect(src).toContain("from '@/lib/return-labels'");
    }
    expect(list).not.toMatch(/function (InspectDialog|RefundDialog)\(/);
  });
});

describe('the middle is the return', () => {
  it('the RMA number, one line, what the customer said, the items with names, the refund', () => {
    expect(main).toMatch(/<h1[^>]*>\{ret\.rma_number\}<\/h1>/);
    for (const c of ['data-return-reason', '<ReturnItemsList', 'names={names}', 'data-return-refund', 'Left to refund']) {
      expect(main, c).toContain(c);
    }
    // the item names are the order's lines
    expect(page).toMatch(/from\('order_items'\)\.select\('id, product_name'\)/);
  });

  it('keeps forms and panels out of the middle', () => {
    for (const c of ['<ReturnPickups', '<ReturnVendorReturns', '<ReturnLabelForm', '<EntityActivityTimeline', 'internal_notes']) {
      expect(main, c).not.toContain(c);
    }
  });

  it('the parts draw no card and no title of their own', () => {
    expect(parts).not.toMatch(/<Card|CardTitle|<h[1-6]/);
  });
});

describe('two panels and a name menu, as a contact', () => {
  it('Activity is open by default and tells what happens; the side panel is what we know, closed', () => {
    expect(page).toMatch(/useSidePanelState\('return-activity', 'history', true\)/);
    expect(page).toMatch(/useSidePanelState\('return', 'return'\)/);
    const activity = page.slice(page.indexOf('const activitySections'), page.indexOf('const sections'));
    for (const c of ['history.map(', '<ReturnPickups', '<ReturnVendorReturns', '<EntityActivityTimeline entityType="return"', '<AgentWorkList scope={{ returnId: ret.id }}']) {
      expect(activity, c).toContain(c);
    }
    const details = page.slice(page.indexOf('const sections'), page.indexOf('const ask'));
    for (const c of ['Customer', 'Order', 'Internal notes', '<ReturnLabelForm']) {
      expect(details, c).toContain(c);
    }
    expect(page).toContain('ask={ask}');
  });

  it('the RMA number is the menu, and the next step is the primary action', () => {
    expect(bar).toContain('<RecordTitleMenu name={ret.rma_number}');
    expect(bar).toContain('{primary}');
    expect(page).toContain('<InspectDialog returnRow={ret} trigger="primary" />');
    expect(page).toContain('<RefundDialog returnRow={ret} trigger="primary" />');
  });

  it('agent calls that name the return are found by an index', () => {
    expect(read('src/components/admin/crm/RecordAgentWork.tsx')).toContain("['return_id', scope.returnId]");
    expect(read('supabase/migrations/20261217130000_agentens-arbete-pa-en-retur.sql'))
      .toMatch(/agent_activity_input_return_id_idx[\s\S]*input->>'return_id'/);
  });
});

describe('the return rules', () => {
  it('the next step follows the status', () => {
    expect(nextReturnStep('requested')).toBe('approve');
    expect(nextReturnStep('approved')).toBe('receive');
    expect(nextReturnStep('received')).toBe('inspect');
    expect(nextReturnStep('inspected')).toBe('refund');
    expect(nextReturnStep('partially_refunded')).toBe('refund');
    expect(nextReturnStep('refunded')).toBeNull();
    expect(nextReturnStep('rejected')).toBeNull();
  });

  it('a refund is possible from receipt until settled', () => {
    expect(canRefund('approved')).toBe(false);
    expect(canRefund('received')).toBe(true);
    expect(canRefund('refunded')).toBe(false);
  });

  it('what is left is the items less the fee less what was paid, never below zero', () => {
    expect(returnRemaining({ total_amount_cents: 10000, restocking_fee_cents: 1000, refunded_cents: 4000 })).toBe(5000);
    expect(returnRemaining({ total_amount_cents: 1000, restocking_fee_cents: 0, refunded_cents: 2000 })).toBe(0);
    expect(returnRemaining({})).toBe(0);
  });

  it('history is newest first, from the stamps the row carries', () => {
    const h = returnHistory({
      created_at: '2026-12-01T10:00:00Z',
      approved_at: '2026-12-02T10:00:00Z',
      received_at: '2026-12-04T10:00:00Z',
      inspected_at: null,
      refund_processed_at: '2026-12-05T10:00:00Z',
      status: 'refunded',
    });
    expect(h.map((e) => e.kind)).toEqual(['refunded', 'received', 'approved', 'requested']);
    const closed = returnHistory({ created_at: '2026-12-01T10:00:00Z', status: 'rejected', updated_at: '2026-12-02T10:00:00Z' });
    expect(closed[0].label).toBe('Rejected');
  });
});
