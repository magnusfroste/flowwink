import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * See or manage (2026-12-18). A grant in the role matrix is 'view' or
 * 'manage': can_view_module() answers reads, can_access_module() writes. The
 * read rules are derived — matrix_view_policies() gives every policy that asks
 * can_access_module a read twin asking can_view_module — so a policy added
 * later reads nothing for a view grant unless its migration asks for the
 * derivation again. The customer calls the salesperson about the invoice;
 * the salesperson sees it and changes nothing.
 */
const root = resolve(__dirname, '../../..');
const migrationsDir = join(root, 'supabase/migrations');
const THE_LEVEL = '20261218100000';
const read = (p: string) => readFileSync(join(root, p), 'utf8');

const later = readdirSync(migrationsDir)
  .filter((f) => f.endsWith('.sql') && f.slice(0, 14) > THE_LEVEL)
  .map((f) => ({ f, sql: readFileSync(join(migrationsDir, f), 'utf8') }));

describe('a policy that asks the write question gets its read twin', () => {
  it.each(later.length ? later.map((m) => [m.f, m.sql] as const) : [['(none yet)', ''] as const])(
    '%s',
    (_f, sql) => {
      const asksWrite = /CREATE POLICY[\s\S]*?can_access_module\s*\(/i.test(sql);
      if (!asksWrite) return;
      expect(sql, 'call public.matrix_view_policies() after creating a can_access_module policy').toMatch(
        /matrix_view_policies\s*\(\s*\)/,
      );
    },
  );
});

describe('the migration that brings the level', () => {
  const sql = readFileSync(
    join(migrationsDir, readdirSync(migrationsDir).find((f) => f.startsWith(THE_LEVEL))!),
    'utf8',
  );

  it('keeps every existing grant a manage grant', () => {
    expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS access_level text NOT NULL DEFAULT 'manage'/);
  });

  it('asks the level only where it writes', () => {
    const write = sql.slice(sql.indexOf('FUNCTION public.can_access_module'));
    expect(write.slice(0, write.indexOf('$$;'))).toMatch(/access_level = 'manage'/);
    const view = sql.slice(sql.indexOf('FUNCTION public.can_view_module'));
    expect(view.slice(0, view.indexOf('$$;'))).not.toMatch(/access_level/);
  });

  it('a reset keeps the level', () => {
    for (const fn of ['reset_role_module_access', 'reset_all_role_module_access']) {
      const body = sql.slice(sql.indexOf(`FUNCTION public.${fn}`));
      expect(body.slice(0, body.indexOf('$$;'))).toMatch(/INSERT INTO public\.role_module_access \(role, module_id, access_level\)/);
    }
  });

  it('gives sales a view of invoicing, never more', () => {
    expect(sql).toMatch(/'sales'::public\.app_role, 'invoicing', 'view'/);
    expect(sql).not.toMatch(/'sales'::public\.app_role, 'invoicing', 'manage'/);
  });
});

describe('the admin follows the same two questions', () => {
  it('the invoice page changes nothing without a manage grant', () => {
    const page = read('src/pages/admin/InvoiceDetailPage.tsx');
    expect(page).toMatch(/const manage = canManage\('invoicing'\)/);
    expect(page).toMatch(/<fieldset disabled=\{!manage\}/);
    for (const gate of [
      /const canRecordPayment = manage &&/,
      /const canIssueCreditNote = manage &&/,
      /const actions = manage \?/,
      /\{manage && invoice\.status === 'draft' && !isCreditNote \? \(/,
    ]) expect(page).toMatch(gate);
  });

  it('the invoice list offers nothing to create without a manage grant', () => {
    const page = read('src/pages/admin/InvoicesPage.tsx');
    expect(page).toMatch(/const manage = canManage\('invoicing'\)/);
    expect(page.indexOf('{manage && (')).toBeLessThan(page.indexOf('New Invoice'));
  });

  it('creating from the menu or the palette takes a manage grant', () => {
    expect(read('src/components/admin/QuickCreateMenu.tsx')).toMatch(/canManage\(a\.moduleId\)/);
    expect(read('src/components/admin/AdminSearchCommand.tsx')).toMatch(/canManage\(a\.moduleId\)/);
  });

  it('a PDF is a read', () => {
    expect(read('supabase/functions/generate-invoice-pdf/index.ts')).toMatch(
      /requireServiceOrModule\(req, supabase, "invoicing", "view"\)/,
    );
  });
});
