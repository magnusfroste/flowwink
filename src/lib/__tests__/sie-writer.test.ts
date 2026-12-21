/**
 * The SIE writer and its round trip through the reader.
 *
 * A SIE file declares #FORMAT PC8 (IBM CP437). Until 2026-12-21 the admin's
 * exporter wrote UTF-8 under that header, so å ä ö broke in every system that
 * imported it, and no agent could get the file at all. One writer now serves
 * the admin and the skill `export_sie_file`; these tests hold that what it
 * writes, the reader reads back unchanged.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildSie4, encodeCp437, sieAmount } from '../../../supabase/functions/_shared/sie-writer';
import { readSieFile, parseSie, decodeSie } from '../../../supabase/functions/_shared/sie-reader';
import { generateSie4 } from '@/lib/locale-packs/se/sie4-adapter';
import type { AccountingExportPayload } from '@/lib/locale-packs/types';

type Report = {
  encoding: { detected: string; agrees: boolean };
  integrity: { replacement_chars: number };
  company: { name: string };
  contains: Record<string, number>;
  verifications: Array<{ series: string; number: string }>;
};
const read = (bytes: Uint8Array) => readSieFile(bytes) as unknown as Report;

const year = {
  kind: '4E' as const,
  company: { name: 'Bolaget Åäö AB', org_number: '559000-0000', currency: 'SEK' },
  generated: '2026-12-21',
  fiscal_year: { from: '2026-01-01', to: '2026-12-31' },
  accounts: [
    { code: '1930', name: 'Företagskonto', type: 'asset' },
    { code: '2081', name: 'Aktiekapital', type: 'equity' },
    { code: '2611', name: 'Utgående moms 25 %', type: 'liability' },
    { code: '3001', name: 'Försäljning inom Sverige, 25 % moms', type: 'revenue' },
    { code: '6570', name: 'Bankkostnader', type: 'expense' },
  ],
  opening: new Map([['1930', 2_500_000], ['2081', -2_500_000]]),
  verifications: [
    { series: 'A', number: 1, date: '2026-03-01', text: 'Försäljning "konsult" — mars', lines: [
      { account: '1930', amount_cents: 12_500_00 },
      { account: '3001', amount_cents: -10_000_00 },
      { account: '2611', amount_cents: -2_500_00 },
    ] },
    { series: 'A', number: 2, date: '2026-03-31', text: 'Bankavgift', lines: [
      { account: '6570', amount_cents: 125_50 },
      { account: '1930', amount_cents: -125_50 },
    ] },
  ],
};

describe('the file is CP437, as its header says', () => {
  it('å ä ö are single CP437 bytes, never UTF-8 pairs', () => {
    const { bytes, replaced } = encodeCp437('Åäö');
    expect([...bytes]).toEqual([0x8f, 0x84, 0x94]);
    expect(replaced).toBe(0);
  });

  it('a character CP437 lacks is folded or written as "?" and counted', () => {
    expect(new TextDecoder().decode(encodeCp437('a — b').bytes)).toBe('a - b');
    const { bytes, replaced } = encodeCp437('🚀');
    expect([...bytes]).toEqual([0x3f]);
    expect(replaced).toBe(1);
  });

  it('amounts are dot-decimal and debit-positive', () => {
    expect(sieAmount(12550)).toBe('125.50');
    expect(sieAmount(-5)).toBe('-0.05');
    expect(sieAmount(0)).toBe('0.00');
  });
});

describe('4E: what is written is what an importer reads', () => {
  const built = buildSie4(year);
  const bytes = encodeCp437(built.text).bytes;
  const report = read(bytes);
  const parsed = parseSie(decodeSie(bytes).text);

  it('the reader detects cp437, agrees with the header, and finds no damage', () => {
    expect(report.encoding.detected).toBe('cp437');
    expect(report.encoding.agrees).toBe(true);
    expect(report.integrity.replacement_chars).toBe(0);
    expect(report.company.name).toBe('Bolaget Åäö AB');
  });

  it('names, quotes and verifications survive the round trip', () => {
    expect(parsed.accounts.find((a) => a.code === '3001')?.name).toBe('Försäljning inom Sverige, 25 % moms');
    expect(parsed.verifications).toHaveLength(2);
    expect(parsed.verifications[0].text).toBe('Försäljning "konsult" - mars');
    expect(parsed.verifications.every((v) => v.balanced)).toBe(true);
  });

  it('#UB is #IB plus the year, #RES is the year of the result accounts', () => {
    const ub = Object.fromEntries(parsed.closing_balances.map((b) => [b.account, b.amount]));
    expect(ub['1930']).toBeCloseTo(25_000 + 12_500 - 125.5, 2);
    expect(ub['2081']).toBe(-25_000);
    expect(ub['2611']).toBe(-2_500);
    const res = Object.fromEntries(parsed.results.map((b) => [b.account, b.amount]));
    expect(res).toEqual({ '3001': -10_000, '6570': 125.5 });
  });

  it('the summary says the file balances', () => {
    expect(built.summary.opening_sum_cents).toBe(0);
    expect(built.summary.closing_plus_result_sum_cents).toBe(0);
    expect(built.summary.unbalanced_verifications).toEqual([]);
  });

  it('an unclosed earlier year shows in Σ #IB', () => {
    const open = buildSie4({ ...year, opening: new Map([['1930', 100], ['2081', -50]]) });
    expect(open.summary.opening_sum_cents).toBe(50);
  });
});

describe('4I: verifications only', () => {
  it('carries no balances', () => {
    const parsed = parseSie(decodeSie(encodeCp437(buildSie4({ ...year, kind: '4I' }).text).bytes).text);
    expect(parsed.opening_balances).toHaveLength(0);
    expect(parsed.closing_balances).toHaveLength(0);
    expect(parsed.verifications).toHaveLength(2);
  });
});

describe('the admin export runs the same writer', () => {
  const payload: AccountingExportPayload = {
    company: { name: 'Bolaget Åäö AB', org_number: null, currency: 'SEK' },
    fiscal_year: { start: '2026-01-01', end: '2026-12-31' },
    chart: [
      { account_code: '1930', account_name: 'Företagskonto', account_type: 'asset', account_category: 'bank', normal_balance: 'debit' },
      { account_code: '3001', account_name: 'Försäljning', account_type: 'revenue', account_category: 'sales', normal_balance: 'credit' },
    ],
    entries: [{ entry_number: 7, voucher_series: 'GEN', entry_date: '2026-02-01', description: 'Sålt', lines: [
      { account_code: '1930', debit_cents: 1000, credit_cents: 0 },
      { account_code: '3001', debit_cents: 0, credit_cents: 1000 },
    ] }],
  };

  it('writes CP437 bytes, a 4E file when the year has opening balances', () => {
    const bytes = generateSie4({ ...payload, opening_balances: [{ account_code: '1930', balance_cents: 500 }] });
    expect(bytes).toBeInstanceOf(Uint8Array);
    const r = read(bytes);
    expect(r.encoding.detected).toBe('cp437');
    expect(r.contains.closing_balances).toBe(1);
    expect(r.verifications[0].series).toBe('GEN');
    expect(r.verifications[0].number).toBe('7');
  });

  it('a window inside the year (no opening balances) is a 4I file', () => {
    const r = read(generateSie4(payload));
    expect(r.contains.opening_balances).toBe(0);
    expect(r.contains.closing_balances).toBe(0);
  });
});

describe('wiring', () => {
  const core = readFileSync(resolve(__dirname, '../../../supabase/functions/_shared/execute/core.ts'), 'utf-8');
  const mod = readFileSync(resolve(__dirname, '../../../src/lib/modules/accounting-module.ts'), 'utf-8');
  const handler = readFileSync(resolve(__dirname, '../../../supabase/functions/_shared/handlers/export-sie.ts'), 'utf-8');

  it('export_sie_file is a seeded skill with its internal handler', () => {
    expect(mod).toMatch(/name: 'export_sie_file'/);
    expect(mod).toMatch(/handler: 'internal:export_sie_file'/);
    expect(core).toMatch(/'internal:export_sie_file': \(/);
  });

  it('the opening balance is derived, never read from a stored later year', () => {
    expect(handler).toContain("rpc('opening_balances_for_year'");
    expect(handler).not.toMatch(/from\('opening_balances'\)/);
  });

  it('the file is read back before it is returned', () => {
    expect(handler).toMatch(/readSieFile\(bytes\)/);
  });

  it('no skill instruction names an export skill that does not exist', () => {
    expect(mod).not.toMatch(/\bexport_accounting\b/);
  });
});
