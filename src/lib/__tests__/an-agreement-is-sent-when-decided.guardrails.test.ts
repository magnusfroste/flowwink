/**
 * Until 2026-12-15 the send check stopped a [bracket] only when it began with a
 * capital letter: optic's order would have reached a customer with "version
 * [x.x]" and "[36] månader" in it.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = join(process.cwd(), 'supabase/migrations');
const latest = (fn: string) => {
  const head = `CREATE OR REPLACE FUNCTION public.${fn}(`;
  const sql = readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()
    .map((n) => readFileSync(join(dir, n), 'utf-8')).filter((s) => s.includes(head)).pop()!;
  return sql.slice(sql.lastIndexOf(head)).split('\n$$;')[0];
};

describe('every undecided value stops the send', () => {
  it('the send check asks the one reader, with no pattern of its own', () => {
    const fn = latest('_contract_signing_readiness');
    expect(fn).toMatch(/_contract_undecided_values\(v_doc\.body\)/);
    expect(fn).not.toContain('A-ZÅÄÖ');
    expect(fn).toContain("'unrendered_token'");
    expect(fn).toContain("'appendix_not_attached'");
  });

  it('the reader takes any bracket, and reads an escaped one', () => {
    const fn = latest('_contract_undecided_values');
    expect(fn).toContain(String.raw`(\[[^]\[\n]{1,160}\])(?!\()`);
    expect(fn).toContain(String.raw`'\[', '['`);
  });
});
