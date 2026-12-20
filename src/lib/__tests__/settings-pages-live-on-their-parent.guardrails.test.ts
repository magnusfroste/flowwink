/**
 * A settings page of a module is opened from the module's own page, not from
 * the sidebar (2026-12-20). Nine of them — stages, templates, units, audit,
 * currencies, dunning, polls, social posts — made the menu read like a machine
 * room. They stay in `navigationGroups` (the route gate and ⌘K search read
 * it), marked `inMenu: false`, and the sidebar skips them.
 *
 * Discovered, not enumerated: every item marked `inMenu: false` must be
 * reachable from a page that IS in the menu — some file under src/pages/admin
 * links to its href — or the page has no door at all.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { navigationGroups } from '@/components/admin/adminNavigation';

const root = join(__dirname, '..', '..', '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.tsx') ? [p] : [];
  });
}

const hidden = navigationGroups.flatMap((g) => g.items).filter((i) => i.inMenu === false);
const pageSources = walk(join(root, 'src', 'pages', 'admin')).map((p) => readFileSync(p, 'utf8'));

describe('settings pages live on their parent page', () => {
  it('the sidebar skips an item marked inMenu: false', () => {
    const sidebar = read('src/components/admin/AdminSidebar.tsx');
    expect(sidebar).toMatch(/item\.inMenu === false\) return false/);
  });

  it('the settings pages are out of the menu', () => {
    const hrefs = hidden.map((i) => i.href).sort();
    for (const href of [
      '/admin/pipelines/stages',
      '/admin/quotes/templates',
      '/admin/subscriptions/dunning',
      '/admin/pos/audit',
      '/admin/currencies',
      '/admin/products/units',
      '/admin/contracts/templates',
      '/admin/bookings/polls',
      '/admin/growth/social',
    ]) {
      expect(hrefs).toContain(href);
    }
  });

  it.each(hidden.map((i) => [i.name, i.href] as const))(
    '%s (%s) has a door on a page in the menu',
    (_name, href) => {
      const linked = pageSources.some(
        (src) => src.includes(`to="${href}`) || src.includes(`'${href}'`) || src.includes(`\`${href}`),
      );
      expect(linked).toBe(true);
    },
  );

  it('automations are the admin\'s: the item is admin-only (menu and route)', () => {
    const automations = navigationGroups
      .flatMap((g) => g.items)
      .find((i) => i.href === '/admin/automations');
    expect(automations?.allowedRoles).toEqual(['admin']);
  });

  it('agents stay open to every colleague (each may connect their own)', () => {
    const agents = navigationGroups.flatMap((g) => g.items).find((i) => i.href === '/admin/agents');
    expect(agents?.allowedRoles).toBeUndefined();
  });
});
