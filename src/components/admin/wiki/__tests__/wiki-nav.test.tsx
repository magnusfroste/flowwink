import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { WikiNav } from '../WikiNav';
import type { WikiPageListItem } from '@/hooks/useWiki';

/**
 * The page list: every page once, whatever its tags. Grouped by tag, a page
 * with three tags stood in the column three times (optic, 90 pages ≈ 190 rows).
 */
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('@/hooks/useWikiPins', () => ({
  useWikiPins: () => ({ pins: ['Produkt'], isPinned: (s: string) => s === 'Produkt', toggle: () => {}, atLimit: false, maxPins: 8 }),
}));

const page = (slug: string, all_tags: string[], updated_at: string): WikiPageListItem =>
  ({ slug, title: slug, all_tags, updated_at, parent_slug: null, updated_by: null, created_at: updated_at });

const pages = [
  page('Tisdagsmöte v39', ['tisdagsmöte', 'möte'], '2026-09-22'),
  page('Tisdagsmöte v38', ['tisdagsmöte', 'möte', 'sälj'], '2026-09-15'),
  page('Produkt', ['produkt'], '2026-08-21'),
  page('Lead-Vinge', [], '2026-09-07'),
];

const renderNav = (activeSlug = 'x') =>
  render(<MemoryRouter><WikiNav pages={pages} activeSlug={activeSlug} onSearch={() => {}} onNew={() => {}} /></MemoryRouter>);

describe('WikiNav', () => {
  it('lists a page with three tags once under All pages', () => {
    renderNav();
    expect(screen.getAllByRole('link', { name: 'Tisdagsmöte v38' })).toHaveLength(1);
    expect(screen.getByText('All pages · 4')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Produkt' })).toHaveLength(2); // pinned + all
  });

  it('puts search first and keeps New page a quiet icon with a name', () => {
    renderNav();
    expect(screen.getByRole('button', { name: /Search pages & content/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New page' })).toBeInTheDocument();
  });

  it('marks the open page', () => {
    renderNav('Lead-Vinge');
    expect(screen.getByRole('link', { name: 'Lead-Vinge' })).toHaveAttribute('aria-current', 'page');
  });
});
