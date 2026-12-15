/**
 * Reports is a reading surface (docs/contributing/admin-surfaces.md): the
 * report in the middle with one line of who and when, and — since 2026-12-15,
 * like a contact and a wiki page — two panels closed until opened: Activity
 * (its versions) and Details (what it is, with Ask in the head). The
 * report's name in the breadcrumb is its menu, archive last.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { readFileSync } from 'node:fs';
import type { ReactNode } from 'react';

const report = {
  id: 'r1', slug: 'q3-costs', title: 'Q3 costs', description: 'What we spent', category: 'Finance',
  tags: ['costs'], audience_module: 'accounting', subject_type: null, subject_id: null, status: 'active' as const,
  current_version: 2, locked_fields: [], created_by: null, requested_by_user_id: null, updated_at: '2026-12-10T08:00:00Z',
};
const versions = [
  { version: 2, title: 'Q3 costs', format: 'markdown' as const, content: '# Costs\n\nRent went up.', note: null, published_by: 'FlowPilot', published_by_kind: 'flowpilot', requested_by: 'Anna', created_at: '2026-12-10T08:00:00Z' },
  { version: 1, title: 'Q3 costs', format: 'markdown' as const, content: 'First draft.', note: 'draft', published_by: 'FlowPilot', published_by_kind: 'flowpilot', requested_by: null, created_at: '2026-12-01T08:00:00Z' },
];
const mutation = { mutate: vi.fn(), isPending: false };

vi.mock('@/components/admin/AdminLayout', () => ({ AdminLayout: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('@/components/admin/LensToggle', () => ({ LensToggle: () => null }));
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => false }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ isAdmin: true }) }));
vi.mock('@/hooks/useOwnershipLens', () => ({ useOwnershipLens: () => ({ lens: 'all', uid: 'u1', coveredUids: [] }) }));
vi.mock('@/components/admin/reports/ReportBody', () => ({ ReportBody: ({ content }: { content: string }) => <div data-testid="body">{content}</div> }));
vi.mock('@/hooks/useReports', () => ({
  useReports: () => ({ data: [report, { ...report, id: 'r2', slug: 'overview', title: 'Overview' }], isLoading: false, isError: false }),
  useReportVersions: (id?: string) => ({ data: id ? versions : [], isLoading: false }),
  useArchiveReport: () => mutation,
  useRestoreReportVersion: () => mutation,
  useSetReportDetails: () => mutation,
}));

import ReportsPage from '../ReportsPage';

function renderAt(path: string) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/admin/reports" element={<ReportsPage />} />
          <Route path="/admin/reports/:slug" element={<ReportsPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('reports read like the wiki', () => {
  beforeEach(() => localStorage.clear());

  it('the middle is the report and one line of who and when', () => {
    renderAt('/admin/reports/q3-costs');
    const article = screen.getByRole('article');
    expect(within(article).getByRole('heading', { level: 1 })).toHaveTextContent('Q3 costs');
    expect(within(article).getByText(/Anna via FlowPilot · .* · Version 2/)).toBeInTheDocument();
    expect(within(article).getByTestId('body')).toHaveTextContent('Rent went up.');
    // Category, audience and description are the panel's, not the page's.
    expect(within(article).queryByText('Finance')).toBeNull();
    expect(within(article).queryByText('What we spent')).toBeNull();
  });

  it('both panels are closed until opened: Details shows Info with Ask in its head, Activity the versions', () => {
    renderAt('/admin/reports/q3-costs');
    expect(screen.queryByRole('complementary', { name: 'Report details' })).toBeNull();
    expect(screen.queryByRole('complementary', { name: 'Report activity' })).toBeNull();
    const toggle = screen.getByRole('button', { name: 'Show report details' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(toggle);
    const panel = screen.getByRole('complementary', { name: 'Report details' });
    expect(within(panel).getByRole('region', { name: 'Info' })).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: /Ask/ })).toBeInTheDocument();
    expect(within(panel).getByText('Finance')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('side-panel:reports')!)).toMatchObject({ open: true });

    fireEvent.click(screen.getByRole('button', { name: 'Show activity' }));
    const activity = screen.getByRole('complementary', { name: 'Report activity' });
    expect(within(activity).getByText('Version 2 · current')).toBeInTheDocument();
  });

  it('the row under the report opens the matching panel', () => {
    renderAt('/admin/reports/q3-costs');
    fireEvent.click(screen.getByRole('button', { name: '2 versions' }));
    const activity = screen.getByRole('complementary', { name: 'Report activity' });
    expect(within(activity).getByText('Version 2 · current')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    expect(screen.getByRole('complementary', { name: 'Report details' })).toBeInTheDocument();
  });

  it('each report is listed once, and the list can be put away', () => {
    renderAt('/admin/reports/q3-costs');
    const list = screen.getByRole('complementary', { name: 'Reports' });
    expect(within(list).getAllByRole('link').map((a) => a.textContent)).toEqual([
      expect.stringContaining('Q3 costs'), expect.stringContaining('Overview'),
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Hide report list' }));
    expect(screen.queryByRole('complementary', { name: 'Reports' })).toBeNull();
    expect(localStorage.getItem('reports:list-open')).toBe('false');
  });
});

describe('the actions keep their place', () => {
  const page = readFileSync('src/pages/admin/ReportsPage.tsx', 'utf8');
  const bar = page.slice(page.indexOf('{/* The top bar'), page.indexOf('<div className="mt-4 flex gap-6">'));

  it('primary, Share, the two panel toggles — the name is the menu, archive last after a separator', () => {
    const order = ['Edit details', '> Share', 'aria-pressed={activity.open}', 'aria-pressed={panel.open}'].map((s) => bar.indexOf(s));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    const menu = bar.slice(bar.indexOf('<RecordTitleMenu'), bar.indexOf('</RecordTitleMenu>'));
    expect(menu.lastIndexOf('<DropdownMenuSeparator />')).toBeLessThan(menu.indexOf("'Archive report'"));
    expect(bar).not.toContain('More actions');
  });

  it('no badge above the report and no filled button on the reading screen', () => {
    expect(page).not.toMatch(/<Badge\b/);
    // Save in the details dialog is the one filled button: the person is doing something.
    const reading = page.slice(0, page.indexOf('function DetailsDialog('));
    expect(reading).not.toMatch(/<Button(?![^>]*variant=)[^>]*>/);
  });

  it('Ask hands off to FlowChat and never calls a model itself', () => {
    const ask = readFileSync('src/components/admin/side-panel/AskTab.tsx', 'utf8');
    expect(page).toMatch(/<AskTab\s+subject=\{`the report/);
    expect(ask).toMatch(/navigate\(`\/admin\/flowchat\?prompt=\$\{encodeURIComponent/);
    expect(ask).not.toMatch(/chat-completion|functions\.invoke|fetch\(/);
  });
});
