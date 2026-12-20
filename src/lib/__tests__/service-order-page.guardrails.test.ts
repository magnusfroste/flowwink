/**
 * A service order (a field-service work order) is a record with an address
 * (docs/contributing/admin-surfaces.md): the job in the middle — where, when,
 * what, its visits and lines; Activity — history, notes and tasks, agents —
 * open by default; the side panel — customer, SLA, recurrence, links,
 * packages, Ask — closed until opened; the order number is the menu.
 *
 * Before (until 2026-12-20): a dialog with five tabs over the Field Service
 * list, with no address.
 */
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serviceOrderHistory } from '@/lib/service-order-record';
import { entityLink } from '@/lib/entity-link';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8');
const page = read('src/pages/admin/ServiceOrderDetailPage.tsx');
const list = read('src/pages/admin/FieldServicePage.tsx');

describe('a service order has an address', () => {
  it('is a page of its own, the list opens it, and the dialog is gone', () => {
    expect(read('src/App.tsx')).toMatch(/path: "\/admin\/field-service\/:id", element: <ServiceOrderDetailPage \/>/);
    expect(existsSync(join(process.cwd(), 'src/components/admin/field-service/ServiceOrderDetailDialog.tsx'))).toBe(false);
    expect(list).not.toContain('ServiceOrderDetailDialog');
    expect(list).toContain('to={`/admin/field-service/${order.id}`}');
    expect(list).toContain('navigate(`/admin/field-service/${order.id}`)');
    expect(entityLink('service_order', 'x')).toBe('/admin/field-service/x');
  });

  it('has the record\'s two panels, and the number is the menu', () => {
    expect(page).toContain('<RecordTitleMenu');
    expect(page).toContain('<ReadingColumn width="record"');
    expect(page.match(/<SidePanel\b/g)?.length).toBe(2);
    expect(page).toContain("useSidePanelState('service-order-activity', 'history', true)");
    expect(page).toContain('<AskTab');
    const menu = page.slice(page.indexOf('<RecordTitleMenu'), page.indexOf('</RecordTitleMenu>'));
    expect(menu.lastIndexOf('<DropdownMenuSeparator />')).toBeLessThan(menu.lastIndexOf('Cancel order'));
  });

  it('the agents\' work is found by both names the skills give an order', () => {
    const agentWork = read('src/components/admin/crm/RecordAgentWork.tsx');
    expect(agentWork).toContain('input->>p_order_id.eq.${serviceOrderId}');
    expect(agentWork).toContain('and(skill_name.eq.manage_service_order,input->>id.eq.${serviceOrderId})');
    const mig = read('supabase/migrations/20261220090000_agentens-arbete-pa-en-serviceorder.sql');
    expect(mig).toMatch(/agent_activity_input_p_order_id_idx[\s\S]*input->>'p_order_id'/);
    expect(mig).toMatch(/agent_activity_service_order_id_idx[\s\S]*skill_name = 'manage_service_order'/);
  });
});

describe('a service order tells what happened with it', () => {
  it('newest first, from the order and its visits', () => {
    const h = serviceOrderHistory(
      { created_at: '2026-01-01T08:00:00Z', status: 'completed', completed_at: '2026-01-02T12:00:00Z' },
      [{ id: 'v', scheduled_start: '2026-01-02T09:00:00Z', actual_start: '2026-01-02T09:05:00Z', actual_end: '2026-01-02T11:00:00Z', signed_at: '2026-01-02T11:01:00Z' }],
    );
    expect(h.map((e) => e.kind)).toEqual(['completed', 'signed-v', 'end-v', 'start-v', 'created']);
  });
});
