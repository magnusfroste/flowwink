/**
 * A contract template keeps its versions (2026-12-20). The history is the
 * row's: a trigger writes one whoever saves — the admin, an agent through
 * manage_contract_template, an import — so no writer can forget it, and the
 * template page shows it as its Activity.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8');
const sql = read('supabase/migrations/20261220230000_mallens-versioner.sql');

describe('a contract template keeps its versions', () => {
  it('the row writes a version when its name or text changes, and only then', () => {
    expect(sql).toMatch(/AFTER INSERT OR UPDATE OF body_markdown, name ON public\.contract_templates/);
    expect(sql).toMatch(/NEW\.body_markdown IS NOT DISTINCT FROM OLD\.body_markdown/);
  });

  it('staff read them by the contracts grant, and a view grant gets its read twin', () => {
    expect(sql).toMatch(/can_access_module\(auth\.uid\(\), 'contracts'\)/);
    expect(sql).toMatch(/SELECT public\.matrix_view_policies\(\);/);
  });

  it('no session writes a version: the table has only a read policy', () => {
    expect(sql).not.toMatch(/ON public\.contract_template_versions\s+FOR (INSERT|UPDATE|DELETE|ALL)/);
  });

  it('the page reads them as Activity, and a restore is a save (a new version)', () => {
    const page = read('src/pages/admin/ContractTemplatesPage.tsx');
    expect(page).toMatch(/label: 'Versions'/);
    expect(page).toMatch(/Restoring writes the old wording as the newest version/);
    expect(read('src/hooks/useContractTemplates.ts')).toMatch(/from\('contract_template_versions' as never\)/);
  });

  it('the module declares the table', () => {
    expect(read('src/lib/modules/contracts-module.ts')).toContain("'contract_template_versions'");
  });
});
