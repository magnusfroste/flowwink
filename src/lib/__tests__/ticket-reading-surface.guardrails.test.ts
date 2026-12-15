/**
 * A support case is a record with an address (docs/contributing/admin-surfaces.md):
 * the conversation with the customer and the answer box in the middle; what
 * happens with the case in the Activity panel; what we know about it in the
 * side panel; the case number in the breadcrumb is its menu.
 *
 * Before (until 2026-12-15): a 520 px drawer over the board, with no address
 * of its own — status, owner, team, facts, tags, the description, article
 * suggestions, a timeline and time tracking stacked above the conversation,
 * which came last.
 */
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8');
const page = read('src/pages/admin/TicketDetailPage.tsx');
const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
const bar = page.slice(page.indexOf('aria-label="Breadcrumb"'), page.indexOf('<main'));

describe('a case has an address', () => {
  it('is a page of its own, and the board and the list open it', () => {
    expect(read('src/App.tsx')).toMatch(/path: "\/admin\/tickets\/:id", element: <TicketDetailPage \/>/);
    expect(existsSync(join(process.cwd(), 'src/components/admin/tickets/TicketDetailDrawer.tsx'))).toBe(false);
    for (const list of ['TicketsKanban', 'TicketsTable']) {
      expect(read(`src/components/admin/tickets/${list}.tsx`), list).toMatch(/navigate\(`\/admin\/tickets\/\$\{/);
    }
  });

  it('every link to a case goes to its page, and the old ?ticket= address forwards there', () => {
    for (const p of ['src/lib/entity-link.ts', 'src/lib/agent-work.ts', 'src/lib/inbox-items.ts', 'src/components/admin/MyDayWidget.tsx', 'src/pages/admin/EmailPage.tsx']) {
      expect(read(p), p).not.toContain('/admin/tickets?ticket=');
    }
    expect(read('src/pages/admin/TicketsPage.tsx')).toMatch(/navigate\(`\/admin\/tickets\/\$\{deepLinkTicketId\}`, \{ replace: true \}\)/);
  });
});

describe('the middle is the conversation', () => {
  it('the subject, one line under it, the description and the conversation', () => {
    expect(main).toMatch(/<h1[^>]*>\{ticket\.subject\}<\/h1>/);
    expect(main).toMatch(/Opened \{day\(ticket\.created_at\)\}/);
    expect(main).toContain('ticket.description');
    expect(main).toContain('<TicketConversation ticket={ticket} />');
  });

  it('status, owner, tags, time and suggestions are panel sections, not the middle', () => {
    for (const c of ['<Select', 'TicketTimeEntriesPanel', 'TicketKbSuggestions', 'EntityActivityTimeline', 'removeTag']) {
      expect(main, c).not.toContain(c);
    }
  });
});

describe('two panels and a name menu, as a contact', () => {
  it('Activity is open by default and tells what happens; the side panel is what we know, closed', () => {
    expect(page).toMatch(/useSidePanelState\('ticket-activity', 'timeline', true\)/);
    expect(page).toMatch(/useSidePanelState\('ticket', 'case'\)/);
    const activity = page.slice(page.indexOf('const activitySections'), page.indexOf('const sections'));
    expect(activity).toContain('<EntityActivityTimeline entityType="ticket"');
    expect(activity).toContain('<TicketTimeEntriesPanel');
    expect(activity).toContain('<AgentWorkList scope={{ ticketId: ticket.id }}');
    const details = page.slice(page.indexOf('const sections'), page.indexOf('const ask'));
    for (const c of ["id: 'case'", "id: 'articles'", 'Assigned to', '>Requester<', '>Tags<', '<TicketSlaBadge']) {
      expect(details, c).toContain(c);
    }
    expect(page).toMatch(/ask=\{ask\}/);
  });

  it('one panel at a time on a narrow window', () => {
    expect(page).toMatch(/const BOTH_FIT = 1600/);
    expect(page).toMatch(/other\.open && window\.innerWidth < BOTH_FIT/);
  });

  it('the case number is its menu; no ··· in the top bar', () => {
    expect(bar).toMatch(/<RecordTitleMenu name=\{number\}/);
    expect(bar).not.toContain('MoreHorizontal');
    expect(bar).toContain('Copy link');
  });

  it("the agents' work on a case is found by its own index", () => {
    expect(read('src/components/admin/crm/RecordAgentWork.tsx')).toMatch(/\['ticket_id', scope\.ticketId\]/);
    expect(read('supabase/migrations/20261215140000_agentens-arbete-pa-ett-arende.sql')).toMatch(/agent_activity_input_ticket_id_idx[\s\S]*input->>'ticket_id'/);
  });
});

describe('what lives only in a panel draws no card or title of its own', () => {
  for (const f of ['TicketKbSuggestions', 'TicketTimeEntriesPanel']) {
    it(f, () => {
      const src = read(`src/components/admin/tickets/${f}.tsx`);
      expect(src).not.toMatch(/from '@\/components\/ui\/card'|from "@\/components\/ui\/card"/);
      expect(src).not.toMatch(/<h4/);
    });
  }
});
