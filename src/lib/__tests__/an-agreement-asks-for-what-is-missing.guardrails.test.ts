/**
 * An agreement asks for what is missing (2026-12-16).
 *
 * Found by the owner, walking the sales chain as the seller: the draft read
 * "[KUNDENS ORGNR]" and "[KUNDENS ADRESS]" and nothing had asked for either;
 * the dialog asked instead for a type, a status, a renewal and notes that the
 * draft never took. What was typed into the text stayed there: the company
 * record had none, so the next agreement asked again.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf-8');
const migration = read('supabase/migrations/20261216210000_avtalet-fragar-efter-det-som-saknas.sql');
const dialog = read('src/components/admin/contracts/NewContractDialog.tsx');
const core = read('supabase/functions/_shared/execute/core.ts');
const skill = read('src/lib/modules/contracts-module.ts');

/** The newest definition of a function across the migrations. */
function newest(fn: string): string {
  const dir = resolve(root, 'supabase/migrations');
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().reverse();
  for (const f of files) {
    const sql = readFileSync(resolve(dir, f), 'utf-8');
    const at = sql.search(new RegExp(`CREATE OR REPLACE FUNCTION (public\\.|"public"\\.)?"?${fn}"?\\(`));
    if (at >= 0) return sql.slice(at, at + 9000);
  }
  return '';
}

describe('the draft asks before it is written', () => {
  it('the question is the database\'s: what the template\'s texts print and the company lacks', () => {
    expect(migration).toMatch(/FUNCTION public\.contract_draft_asks\(/);
    // The template's own text and every text it brings.
    expect(migration).toMatch(/t\.id = m\.id OR t\.id = ANY\(m\.attached_template_ids\)/);
    for (const token of ['{{counterparty.org_number}}', '[KUNDENS ORGNR]', '{{counterparty.address}}', '[KUNDENS ADRESS]']) {
      expect(migration, token).toContain(`position('${token}' in v_text)`);
    }
    // A person's session, so it says who may ask.
    expect(migration).toMatch(/contract_draft_asks[\s\S]{0,900}can_access_module\(auth\.uid\(\), 'contracts'\)/);
  });

  it('the question and the draft find the company by the same ladder', () => {
    const draft = newest('create_contract_from_template');
    expect(draft).toContain('public._contract_company_for(');
    expect(migration).toMatch(/contract_draft_asks[\s\S]*?public\._contract_company_for\(p_company_id, p_quote_id, p_counterparty_name\)/);
    // The name is the last rung and exact.
    expect(migration).toMatch(/lower\(name\) = lower\(trim\(p_counterparty_name\)\)/);
    expect(migration).not.toMatch(/ILIKE|similarity\(/i);
  });

  it('the company keeps what was given, and only where it had none', () => {
    const draft = newest('create_contract_from_template');
    expect(draft).toMatch(/org_number = COALESCE\(NULLIF\(trim\(org_number\), ''\), v_given_org\)/);
    expect(draft).toMatch(/address = COALESCE\(NULLIF\(trim\(address\), ''\), v_given_addr\)/);
    // The renderer is handed the same two values.
    expect(draft).toMatch(/'org_number', v_org,\s+'counterparty_address', v_cp_addr/);
  });
});

describe('the dialog asks for what the draft takes, and nothing else', () => {
  it('asks the database, and shows the two fields only when they are asked for', () => {
    expect(dialog).toMatch(/supabase\.rpc\('contract_draft_asks'/);
    expect(dialog).toMatch(/asksFor\('org_number'\) && \(/);
    expect(dialog).toMatch(/asksFor\('address'\) && \(/);
    expect(dialog).toContain('data-testid="contract-draft-asks"');
  });

  it('every field drawn for a new agreement is sent with the draft', () => {
    // Discover, do not enumerate: what a new agreement's form registers, against
    // what the draft call carries. A field the draft never takes is not drawn.
    const createOnly = dialog.replace(/\{isEdit && \([\s\S]*?\n {10}\)\}\n/g, '');
    const drawn = [...createOnly.matchAll(/register\('([a-z_]+)'/g)].map((m) => m[1]);
    const call = dialog.slice(dialog.indexOf("supabase.rpc('create_contract_from_template'"));
    const sent = call.slice(0, call.indexOf('if (error) throw error;'));
    expect(drawn.length).toBeGreaterThan(5);
    for (const field of new Set(drawn)) {
      expect(sent, `the draft does not take "${field}"`).toMatch(new RegExp(`data\\.${field}\\b`));
    }
  });

  it('opens the draft it made', () => {
    expect(dialog).toMatch(/navigate\(`\/admin\/contracts\/\$\{newId\}`\)/);
  });

  it('an edit never writes the company\'s facts as columns of the agreement', () => {
    expect(dialog).toMatch(/delete columns\.org_number;\s+delete columns\.counterparty_address;/);
  });
});

describe('an agent has the same two facts', () => {
  it('manage_contract declares them and hands them to the draft', () => {
    for (const p of ['org_number', 'counterparty_address', 'company_id']) {
      expect(skill, p).toMatch(new RegExp(`\\b${p}: \\{ type: 'string'`));
      expect(core).toMatch(new RegExp(`for \\(const k of \\[[^\\]]*'${p}'[^\\]]*\\]\\) \\{\\s+if \\(a\\[k\\] !== undefined\\) overrides\\[k\\] = a\\[k\\];`));
    }
  });

  it('and is told what the text still leaves open when the draft is made', () => {
    expect(core).toMatch(/rpc\('_contract_signing_readiness', \{ p_contract_id: row\?\.contract_id \}\)/);
    expect(core).toMatch(/undecided,\s+undecided_hint:/);
  });
});
