/**
 * SIE 4 export adapter (Swedish standard).
 * SIE = Standard Import Export, the de facto file format used by Swedish
 * accounting software, auditors and Skatteverket for system handoff.
 * Spec: https://sie.se/format/
 *
 * The file is built by the platform's one SIE writer
 * (supabase/functions/_shared/sie-writer.ts) — the same code the agent skill
 * `export_sie_file` runs — and encoded as IBM CP437, which is what `#FORMAT
 * PC8` declares. Until 2026-12-21 this adapter wrote UTF-8 under that header,
 * so every å ä ö arrived broken in the system that imported it.
 *
 * With opening balances (the whole fiscal year) it is a 4E file: chart, #IB,
 * #UB, #RES and every verification. Without them (a window inside the year) it
 * is a 4I file — verifications only, since a mid-year window has no #IB.
 */
import type { AccountingExportAdapter, AccountingExportPayload, AccountingExportOptions } from '../types';
import { businessToday } from '@/lib/platform-fallbacks';
import { buildSie4, encodeCp437 } from '../../../../supabase/functions/_shared/sie-writer';

function inDateRange(date: string, from?: string, to?: string): boolean {
  if (from && date < from) return false;
  if (to && date > to) return false;
  return true;
}

export function generateSie4(payload: AccountingExportPayload, opts: AccountingExportOptions = {}): Uint8Array {
  const full = Array.isArray(payload.opening_balances);
  const built = buildSie4({
    kind: full ? '4E' : '4I',
    company: {
      name: payload.company.name,
      org_number: payload.company.org_number ?? null,
      currency: payload.company.currency,
    },
    generated: businessToday(),
    program: opts.generated_by ?? 'FlowWink',
    fiscal_year: { from: payload.fiscal_year.start, to: payload.fiscal_year.end },
    accounts: payload.chart.map((a) => ({ code: a.account_code, name: a.account_name, type: a.account_type })),
    opening: full
      ? new Map(payload.opening_balances!.map((o) => [o.account_code, o.balance_cents]))
      : undefined,
    verifications: payload.entries
      .filter((e) => inDateRange(e.entry_date, opts.date_from, opts.date_to))
      .map((e, i) => ({
        series: e.voucher_series ?? 'A',
        number: e.entry_number ?? i + 1,
        date: e.entry_date,
        text: e.description,
        lines: e.lines
          .map((l) => ({ account: l.account_code, amount_cents: l.debit_cents - l.credit_cents, text: l.description }))
          .filter((l) => l.amount_cents !== 0),
      })),
  });
  return encodeCp437(built.text).bytes;
}

export const sie4Adapter: AccountingExportAdapter = {
  id: 'sie4',
  label: 'SIE 4 (Sweden)',
  description: 'Standard Import Export — Swedish standard for auditor handoff and system migration.',
  extension: 'se',
  mime: 'text/plain;charset=IBM437',
  purpose: 'auditor_handoff',
  generate: generateSie4,
};
