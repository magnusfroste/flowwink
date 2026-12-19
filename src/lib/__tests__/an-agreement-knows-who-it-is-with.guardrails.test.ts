/**
 * An agreement knows who it is with (2026-12-19).
 *
 * Found on Optic, drafting AGR-0005 from QUO-0003: the skill refused the draft
 * for want of counterparty_name although the quote carried the customer's
 * company, and the order printed the customer's e-mail empty although the quote
 * carried that too. The customer is the sale's: the quote's, else the deal's.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf-8');
const core = read('supabase/functions/_shared/execute/core.ts');
const skill = read('src/lib/modules/contracts-module.ts');

/** The newest definition of a function across the migrations, comments stripped. */
function newest(fn: string): string {
  const dir = resolve(root, 'supabase/migrations');
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().reverse();
  for (const f of files) {
    const sql = readFileSync(resolve(dir, f), 'utf-8');
    const at = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${fn}(`);
    if (at >= 0) {
      const body = sql.slice(at);
      return body.slice(0, body.indexOf('$function$;') + 1).replace(/--[^\n]*/g, '');
    }
  }
  return '';
}

describe('the draft takes the customer from the sale', () => {
  const draft = newest('create_contract_from_template');
  const body = draft.slice(draft.indexOf('BEGIN'));

  it('fills the name and e-mail from the quote, then the deal, and what was given wins', () => {
    expect(draft).toMatch(/COALESCE\(v_cp_name, NULLIF\(trim\(q\.customer_company\), ''\), NULLIF\(trim\(q\.customer_name\), ''\)\)/);
    expect(draft).toMatch(/COALESCE\(v_cp_email, NULLIF\(trim\(q\.customer_email\), ''\)\)/);
    expect(draft).toMatch(/COALESCE\(v_cp_name, NULLIF\(trim\(co\.name\), ''\), NULLIF\(trim\(l\.name\), ''\)\)/);
    expect(draft).toMatch(/COALESCE\(v_cp_email, NULLIF\(trim\(l\.email\), ''\)\)/);
  });

  it('every reader after the lookup uses the resolved customer, never the bare argument', () => {
    const afterDeclare = body.replace(/NULLIF\(trim\(p_counterparty_(name|email)\), ''\)/g, '');
    expect(afterDeclare).not.toMatch(/p_counterparty_(name|email)/);
    expect(body).toMatch(/'counterparty_name', v_cp_name, 'counterparty_email', v_cp_email/);
    expect(body).toMatch(/\(v_title, v_cp_name, v_cp_email,/);
  });

  it('still refuses an agreement with nobody on the other side', () => {
    expect(body).toMatch(/IF v_cp_name IS NULL THEN\s+RAISE EXCEPTION 'counterparty_name is required/);
  });

  it('the skill does not ask for a name the sale already has', () => {
    expect(core).toMatch(/const fromSale = Boolean\(a\.template_id && \(a\.quote_id \|\| a\.deal_id\)\);/);
    expect(core).toMatch(/if \(!a\.counterparty_name && !fromSale\) throw/);
    expect(core).toMatch(/p_counterparty_name: a\.counterparty_name \|\| null,/);
    const def = skill.slice(skill.indexOf("name: 'manage_contract'"), skill.indexOf("instructions: 'Contracts track"));
    expect(def).not.toMatch(/'x-action-required':\s*\{\s*create: \['counterparty_name'\]/);
  });
});
