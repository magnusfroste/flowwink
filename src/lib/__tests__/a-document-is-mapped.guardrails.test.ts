/**
 * A document is mapped before it is a template (2026-12-30).
 *
 * The configurator's read (contract_template_mapping) and the token check
 * must agree on what a token is: both read _contract_fixed_tokens(). A later
 * migration that writes the fixed list out again as a literal NOT IN would
 * let the two drift — the check would accept a token the vocabulary does not
 * offer, or the other way round.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { contractsModule } from '@/lib/modules/contracts-module';
import { classifyCall } from '../../../supabase/functions/_shared/skills/read-surface';

const MIGRATIONS = join(__dirname, '../../../supabase/migrations');
const HOME = '20261230090000_mallen-kartlaggs.sql';

describe('a document is mapped before it is a template', () => {
  const sql = readFileSync(join(MIGRATIONS, HOME), 'utf8');

  it('the token check reads the one list of fixed tokens', () => {
    expect(sql).toMatch(/NOT IN \(SELECT e->>'token' FROM jsonb_array_elements\(public\._contract_fixed_tokens\(\)\) e\)/);
  });

  it('no later migration writes the fixed tokens out as a literal list again', () => {
    const later = readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql') && f > HOME);
    for (const f of later) {
      const text = readFileSync(join(MIGRATIONS, f), 'utf8');
      expect(text, f).not.toMatch(/NOT IN \('counterparty\.name'/);
    }
  });

  it('the mapping is a read, gated to staff, and names the five homes', () => {
    expect(sql).toMatch(/auth\.role\(\) = 'service_role' OR is_staff\(auth\.uid\(\)\)/);
    for (const home of ['token', 'delivery_field', 'customer_field', 'template_text', 'bracket']) {
      expect(sql).toContain(`'home', '${home}'`);
    }
    expect(sql).not.toMatch(/\b(INSERT INTO|UPDATE public\.|DELETE FROM)\b/);
  });

  it('the skill is a read the gateway and FlowWork can run', () => {
    const seed = (contractsModule.skillSeeds ?? []).find((s) => s.name === 'get_contract_template_mapping');
    expect(seed?.handler).toBe('rpc:contract_template_mapping');
    expect(classifyCall('get_contract_template_mapping', {})).toBe('read');
    expect(contractsModule.skills).toContain('get_contract_template_mapping');
  });
});
