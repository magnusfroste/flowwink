/**
 * The browser tab says where you are (2026-12-25): every admin tab was called
 * "Website". AdminLayout names it from the page's heading and the business.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join } from 'node:path';
import { adminTabTitle } from '@/hooks/useAdminTabTitle';

const root = join(__dirname, '..', '..', '..');

describe('the tab says where you are', () => {
  it('names the page and the business', () => {
    expect(adminTabTitle('Erik Lund', 'Nordbrygg')).toBe('Erik Lund · Nordbrygg');
    expect(adminTabTitle('  Contacts \n', 'Nordbrygg')).toBe('Contacts · Nordbrygg');
    expect(adminTabTitle('', 'Nordbrygg')).toBe('Nordbrygg');
    expect(adminTabTitle(null, 'Nordbrygg')).toBe('Nordbrygg');
    expect(adminTabTitle('x'.repeat(80), 'N').length).toBeLessThanOrEqual(64);
  });

  it('AdminLayout names every admin tab, and no admin page sets its own <title>', () => {
    expect(readFileSync(join(root, 'src/components/admin/AdminLayout.tsx'), 'utf8')).toContain('useAdminTabTitle()');
    const hits = execSync('grep -rl "<title>" src/pages/admin src/components/admin || true', { cwd: root }).toString().trim();
    expect(hits).toBe('');
  });
});
