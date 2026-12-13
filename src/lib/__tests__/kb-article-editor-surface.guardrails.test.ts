/**
 * The KB article editor follows the admin-surface rule
 * (docs/contributing/admin-surfaces.md, 2026-12-13): the text in the middle
 * under its title and ONE line, the settings in a side panel closed until
 * asked for, and the same actions in the same place.
 *
 * Before: a back button, a filled Save, and the form in two columns of cards — Settings (category, audience, published, featured) and version history beside the text.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const page = readFileSync(join(process.cwd(), 'src/pages/admin/KbArticleEditorPage.tsx'), 'utf-8');
const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
const bar = page.slice(page.indexOf('aria-label="Breadcrumb"'), page.indexOf('<main'));

describe('the KB article editor', () => {
  it('the title is the shared TitleField — heading-sized, and it wraps a long title instead of cutting it off', () => {
    expect(main).toMatch(/<TitleField(?:(?!\/>)[\s\S])*aria-label="(Contract title|Title)"/);
    expect(main).not.toMatch(/<Input\b[^>]*aria-label="(Contract title|Title)"/);
    const field = readFileSync(join(process.cwd(), 'src/components/admin/TitleField.tsx'), 'utf-8');
    expect(field).toMatch(/<textarea/);
    expect(field).toMatch(/text-3xl/);
  });

  it('the middle is the text — no cards, no columns of settings', () => {
    for (const m of ['aria-label="Title"', '<Textarea', '<EditorContent', '<AITiptapToolbar']) expect(main, m).toContain(m);
    expect(main).not.toMatch(/<Card\b|<Badge\b|lg:grid-cols/);
    expect(main).not.toContain('KbVersionHistoryCard');
  });

  it('the settings are a tab of the platform panel, closed by default', () => {
    expect(page).toMatch(/from "@\/components\/admin\/side-panel\/SidePanel"/);
    expect(page).toMatch(/useSidePanelState\("kb-article", "settings"\)/);
    expect(page.slice(page.indexOf('const tabs'), page.indexOf('<main'))).toContain('KbVersionHistoryCard');
    expect(page).toMatch(/onClick=\{panel\.toggle\}/);
  });

  it('top right: Save · Share · panel · ··· — no filled button', () => {
    const order = ['Share', 'panel.toggle', 'More actions'].map((m) => bar.indexOf(m));
    expect(bar.indexOf('Save')).toBeGreaterThan(0);
    expect(bar.indexOf('Save')).toBeLessThan(order[0]);
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(bar).not.toMatch(/<Button(?![^>]*variant=)[^>]*>/);
  });

  it('Ask hands off to FlowChat through the shared tab — no AI call of its own', () => {
    expect(page).toMatch(/<AskTab/);
    expect(page).toMatch(/hidden: !isWriter/);
    expect(page).not.toMatch(/functions\.invoke\('chat-completion'|functions\/v1\/chat-completion/);
  });
});
