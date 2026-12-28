/**
 * Two finds from the chain test on optic (2026-12-27).
 *
 * 1. An action a skill does not have is the caller's word, not a broken skill:
 *    "Unknown contracts action: get" was HANDLER_ERROR, and three in a row
 *    switch a skill off. manage_contract gets the `get` it lacked.
 * 2. manage_deal create dropped a company_name that matched nothing, and the
 *    agreement drafted from the deal was the contact person's.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { classifyAgentError } from '../../../supabase/functions/_shared/agent-errors';

const ROOT = resolve(__dirname, '../../..');
const CORE = readFileSync(join(ROOT, 'supabase/functions/_shared/execute/core.ts'), 'utf8');

describe('an unknown action is the caller\'s', () => {
  it.each([
    'Unknown contracts action: get. Supported: list, create, update, search.',
    'Unknown action "stop" — use pause | resume | complete | update',
    'Unknown blog posts action: archive. Supported: list, get',
    'Unknown opening_balances action: x',
  ])('%s', (m) => {
    expect(classifyAgentError(m).code).toBe('INVALID_INPUT');
  });
  it('an unknown account is not an unknown action', () => {
    expect(classifyAgentError('Unknown account 9999 — not in the chart of accounts.').code).not.toBe('INVALID_INPUT');
  });
});

describe('manage_contract get', () => {
  it('reads one agreement whole and says when there is none', () => {
    const i = CORE.indexOf("if (action === 'get') {\n        const contract_id = (args as { contract_id?: string }).contract_id;");
    expect(i).toBeGreaterThan(-1);
    const body = CORE.slice(i, i + 1400);
    expect(body).toContain("from('contracts')");
    expect(body).toContain('body_markdown');
    expect(body).toContain('line_facts');
    expect(body).toContain('found: false');
  });
});

describe('manage_deal create names its company', () => {
  const i = CORE.indexOf('// The company the caller named is the deal\'s customer.');
  const block = CORE.slice(i, i + 2600);
  it('is exact first, refuses several and creates none-found', () => {
    expect(i).toBeGreaterThan(-1);
    expect(block).toContain("ilike('name', escapeIlike(wanted))");
    expect(block).toContain("code: 'INVALID_INPUT'");
    expect(block).toContain(".from('companies').insert({ name: wanted, ...(callerId ? { created_by: callerId } : {}) })");
    expect(CORE).not.toContain(".ilike('name', `%${company_name}%`).limit(1)");
  });
  it('joins a company-less contact and never moves one', () => {
    expect(CORE).toContain(".update({ company_id: resolvedCompanyId }).eq('id', lead_id).is('company_id', null)");
    expect(CORE).toContain('company: { ...dealCompany, created: companyCreated }');
  });
});

describe('the seller is whoever put the deal up', () => {
  const MIG = readFileSync(join(ROOT, 'supabase/migrations/20261228090000_saljaren-ar-den-som-lagger-upp-affaren.sql'), 'utf8');
  it('stamps the person behind the call on the deal, its contact and its company', () => {
    expect(CORE).toContain('...(callerId ? { created_by: callerId } : {}),\n      ...(typeof (args as { owner_id?: unknown }).owner_id');
    expect((CORE.match(/callerId \? \{ created_by: callerId \}/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });
  it('the row\'s rule: given > creator (session, else created_by) > the contact\'s owner', () => {
    expect(MIG).toContain("COALESCE(auth.uid(), NULLIF(to_jsonb(NEW)->>'created_by', '')::uuid)");
    const deals = MIG.slice(MIG.indexOf("TG_TABLE_NAME = 'deals'"), MIG.indexOf("TG_TABLE_NAME = 'quotes'"));
    expect(deals.indexOf('NEW.owner_id := v_uid')).toBeLessThan(deals.indexOf('FROM public.leads'));
  });
});
