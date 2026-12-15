/**
 * Until 2026-12-15 nothing attached the general terms to optic's order, whose
 * text says they are part of it, and nothing noticed: the send check looks for
 * "Bilaga N", and the order calls its documents by name.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseBundle, buildBundle, resolveAttachments, toTransferable } from '../contract-template-transfer';

const dir = join(process.cwd(), 'supabase/migrations');
const migrations = readdirSync(dir).filter((n) => n.endsWith('.sql')).sort().map((n) => readFileSync(join(dir, n), 'utf-8'));
const latest = (fn: string) => {
  const head = `CREATE OR REPLACE FUNCTION public.${fn}(`;
  const sql = migrations.filter((s) => s.includes(head)).pop()!;
  return sql.slice(sql.lastIndexOf(head)).split('\n$$;')[0];
};

describe('an agreement is born with the documents its template always attaches', () => {
  it('the rule is the row\'s, so it holds whoever drafts it', () => {
    const trigger = migrations.filter((s) => s.includes('CREATE TRIGGER contract_brings_its_documents_trg')).pop()!;
    expect(trigger).toMatch(/AFTER INSERT ON public\.contracts/);
    const fn = latest('contract_brings_its_documents');
    expect(fn).toContain('_render_appendix_body(');
    expect(fn).toContain('attached_template_ids');
  });

  it('and is not sent without them', () => {
    const fn = latest('_contract_signing_readiness');
    expect(fn).toContain("'attached_document_missing'");
    expect(fn).toMatch(/v_blocking := v_blocking \|\| jsonb_build_object\('part', 'Not attached'/);
  });
});

describe('the list travels with exported templates, by name', () => {
  const row = { name: 'Order', body_markdown: 'x', attached_template_ids: ['t1', 'gone'] };
  const order = toTransferable(row, (id) => (id === 't1' ? 'Terms' : undefined));

  it('carries names, never ids', () => {
    expect(order.attached_templates).toEqual(['Terms']);
    expect(order).not.toHaveProperty('attached_template_ids');
    expect(parseBundle(JSON.stringify(buildBundle([order]))).templates[0].attached_templates).toEqual(['Terms']);
  });

  it('a file from before the list still imports', () => {
    const old = { ...buildBundle([toTransferable({ name: 'NDA', body_markdown: 'x' })]), version: 1 };
    expect(parseBundle(JSON.stringify(old)).templates).toHaveLength(1);
  });

  it('is matched to the receiving instance\'s rows, and says what it could not find', () => {
    const rows = [
      { id: 'a', name: 'Order', is_active: true }, { id: 'b', name: 'terms', is_active: true }, { id: 'c', name: 'Guide', is_active: false },
    ];
    expect(resolveAttachments([{ ...order, attached_templates: ['Terms', 'Guide'] }], rows))
      .toEqual({ updates: [{ id: 'a', attached_template_ids: ['b'] }], missing: ['Guide'] });
  });
});
