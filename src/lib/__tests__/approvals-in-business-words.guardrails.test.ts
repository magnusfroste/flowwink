/**
 * An approver reads WHAT they say yes to in the business's words
 * (2026-12-20): "Purchase order PO-0042 · Acme AB" with a link, the role by
 * its label, an agent's action as words — never the entity type key, a uuid
 * or the proposal as one JSON block.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { approvalSubject, approvalTypeLabel, skillInWords, approvalSubjectHref } from '@/lib/approval-subject';

const root = join(__dirname, '..', '..', '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');

describe('an approval is named by its record', () => {
  it('the kind, the number and who it concerns', () => {
    const s = approvalSubject('purchase_order', 'u-1', { number: 'PO-0042', party: 'Acme AB' });
    expect(s).toEqual({ title: 'Purchase order PO-0042', party: 'Acme AB', href: '/admin/purchase-orders' });
  });

  it('an agreement is named by its title', () => {
    expect(approvalSubject('contract', 'c-1', { title: 'Fibre 36 months', party: 'Hamnen AB' }).title).toBe('Agreement Fibre 36 months');
  });

  it('a record it could not read keeps its kind in words, never a uuid', () => {
    const s = approvalSubject('expense_report', '3f2a9c1e-0000-4000-8000-000000000000', undefined);
    expect(s.title).toBe('Expense report');
    expect(s.title).not.toMatch(/[0-9a-f]{8}-/);
  });

  it('an unknown type reads as words', () => {
    expect(approvalTypeLabel('stock_adjustment')).toBe('Stock adjustment');
    expect(skillInWords('manage_purchase_order')).toBe('Manage purchase order');
  });

  it('records with a page of their own link to it', () => {
    expect(approvalSubjectHref('invoice', 'i-1')).toBe('/admin/invoices/i-1');
    expect(approvalSubjectHref('quote', 'q-1')).toBe('/admin/quotes/q-1');
    expect(approvalSubjectHref('journal_entry', 'j-1')).toBe('/admin/accounting?tab=journal');
  });
});

describe('the approval queues print no machine words', () => {
  const page = read('src/pages/admin/ApprovalsPage.tsx');
  const agentCard = read('src/components/admin/approvals/AgentSkillApprovalCard.tsx');
  const staged = read('src/components/admin/PendingOperationsList.tsx');

  it('a request title is its subject, not the type key and the id', () => {
    expect(page).toMatch(/useApprovalSubjects\(/);
    expect(page).toMatch(/approvalSubject\(req\.entity_type, req\.entity_id/);
    expect(page).not.toMatch(/<Badge[^>]*>\{req\.entity_type\}<\/Badge>/);
    expect(page).not.toMatch(/font-mono[^"]*">\{req\.entity_id\}/);
  });

  it('the role is its label', () => {
    expect(page).not.toMatch(/requires <span className="font-medium">\{req\.required_role\}/);
    expect(agentCard).not.toMatch(/Requires <span className="font-medium">\{requiredRole\}/);
  });

  it('an agent action is words, not the agent_skill key or a snake_case skill', () => {
    expect(agentCard).not.toMatch(/>agent_skill</);
    expect(agentCard).toMatch(/skillInWords\(/);
    expect(staged).not.toMatch(/<Badge variant="outline">\{op\.skill_name\}<\/Badge>/);
  });

  it('a proposal is a field list; JSON only as the fallback for a non-object', () => {
    expect(agentCard).toMatch(/<ArgumentList /);
    expect(staged).toMatch(/<ArgumentList /);
  });
});
