import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  buildBundle, parseBundle, planImport, unknownTokens, toTransferable,
  KNOWN_TOKENS, TOKEN_GROUPS, BUNDLE_FORMAT,
  type TransferableTemplate,
} from '../contract-template-transfer';

const tpl = (over: Partial<TransferableTemplate> = {}): TransferableTemplate => ({
  name: 'Avtal — Test',
  description: null,
  contract_type: 'service',
  language: 'sv',
  body_markdown: '# Avtal\n\n{{counterparty.name}}',
  default_currency: 'SEK',
  default_renewal_type: 'none',
  default_renewal_notice_days: 30,
  default_value_cents: null,
  is_public: false,
  is_active: true,
  ...over,
});

describe('the token list cannot drift from the renderer', () => {
  // KNOWN_TOKENS gates import warnings; the DB list gates authoring; the
  // renderer fills tokens. All three must agree — this reads the latest
  // migration's list of fixed tokens (_contract_fixed_tokens, the one list the
  // token check reads since 2026-12-30) and compares set-for-set.
  const dir = resolve(__dirname, '../../../supabase/migrations');
  const fn = 'FUNCTION public._contract_fixed_tokens';
  const sql = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().reverse()
    .map((f) => readFileSync(resolve(dir, f), 'utf-8'))
    .find((s) => s.includes(`CREATE OR REPLACE ${fn}`))!;
  const allowlistBlock = sql.slice(sql.indexOf(fn), sql.indexOf('$$;', sql.indexOf(fn)));
  const migrationTokens = [...allowlistBlock.matchAll(/"token":"([\w.]+)"/g)].map((m) => m[1]);

  it('every migration token is known to the transfer lib', () => {
    for (const t of migrationTokens) {
      expect(KNOWN_TOKENS as readonly string[]).toContain(t);
    }
  });

  it('every transfer-lib token exists in the migration allowlist', () => {
    for (const t of KNOWN_TOKENS) {
      expect(migrationTokens).toContain(t);
    }
  });

  it('the template editor shows every one of them, once', () => {
    expect(TOKEN_GROUPS.flatMap((g) => g.tokens).sort()).toEqual([...KNOWN_TOKENS].sort());
  });
});

describe('bundle round-trip', () => {
  it('export → parse yields the same templates', () => {
    const bundle = buildBundle([tpl(), tpl({ name: 'Annan mall' })]);
    const parsed = parseBundle(JSON.stringify(bundle));
    expect(parsed.templates).toHaveLength(2);
    expect(parsed.templates[0].name).toBe('Avtal — Test');
    expect(parsed.format).toBe(BUNDLE_FORMAT);
  });

  it('toTransferable strips identity — no ids or timestamps travel', () => {
    const out = toTransferable({
      id: 'abc', created_at: 'x', updated_at: 'y', is_default: true,
      name: 'N', body_markdown: 'B', contract_type: 'service',
    });
    expect('id' in out).toBe(false);
    expect('updated_at' in out).toBe(false);
    expect('is_default' in out).toBe(false);
  });

  it('rejects junk with human messages', () => {
    expect(() => parseBundle('not json')).toThrow(/JSON/);
    expect(() => parseBundle('{"format":"other"}')).toThrow(/Not a contract template bundle/);
    expect(() => parseBundle(JSON.stringify({ format: BUNDLE_FORMAT, version: 99, templates: [tpl()] })))
      .toThrow(/newer/);
    expect(() => parseBundle(JSON.stringify({ format: BUNDLE_FORMAT, version: 1, templates: [] })))
      .toThrow(/no templates/);
    expect(() => parseBundle(JSON.stringify(buildBundle([tpl({ body_markdown: ' ' })]))))
      .toThrow(/empty body/);
  });
});

describe('import plan', () => {
  it('collisions are skipped, never overwritten', () => {
    // An existing template may be a version-frozen reference from signed
    // agreements — an import must not be able to rewrite it.
    const plan = planImport(buildBundle([tpl(), tpl({ name: 'Ny mall' })]), ['avtal — test']);
    expect(plan.find((p) => p.template.name === 'Avtal — Test')?.status).toBe('exists');
    expect(plan.find((p) => p.template.name === 'Ny mall')?.status).toBe('new');
  });

  it('flags tokens the renderer will not fill', () => {
    expect(unknownTokens('{{counterparty.name}} {{quote.lines}}')).toEqual([]);
    expect(unknownTokens('{{made.up}} och {{quote.lines}}')).toEqual(['made.up']);
  });
});
