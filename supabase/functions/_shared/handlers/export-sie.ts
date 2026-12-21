// export_sie_file — the books of one fiscal year as a SIE 4 file, for an agent.
//
// The admin's Export tab built SIE in the browser, so an agent (a year-end
// operator, an auditor's tool, a migration) had no way to get the file at all;
// optic's year-end session for LiteIT filed it as a missing feature
// (2026-12-21). This reads what the books say, builds the file with the one
// writer (_shared/sie-writer.ts), and then READS IT BACK with the one reader
// (sie-reader.ts) — the answer reports what an importer will see, not what we
// meant to write.
//
// Reads only. The opening balance is derived (`opening_balances_for_year`,
// UB blir IB) — never a stored later-year row.

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { readAllRows } from '../read-all-rows.ts';
import { buildSie4, encodeCp437, type SieKind, type SieWriterVerification } from '../sie-writer.ts';
import { readSieFile } from '../sie-reader.ts';
import { businessToday } from '../locale/load-home.ts';

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(bin);
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const kr = (cents: number) => (cents / 100).toFixed(2);

export async function executeExportSieFile(
  supabase: SupabaseClient,
  args: Record<string, unknown>,
): Promise<unknown> {
  const year = Number(args.p_year ?? args.year ?? args.fiscal_year);
  if (!Number.isInteger(year) || year < 1990 || year > 2100) {
    return {
      error: 'p_year is required — the fiscal year to export (the calendar year it ends in), e.g. 2026.',
      code: 'MISSING_REQUIRED_PARAMETER',
      retryable: false,
      status: 'failed',
    };
  }
  const kindArg = String(args.type ?? args.kind ?? '4E').toUpperCase();
  if (kindArg !== '4E' && kindArg !== '4I') {
    return { error: `type must be "4E" (the complete year) or "4I" (verifications only), not "${kindArg}".`, code: 'INVALID_INPUT', retryable: false, status: 'failed' };
  }
  const kind = kindArg as SieKind;
  const includeVerifications = args.include_verifications !== false;
  const fullChart = args.full_chart === true;

  // The year's dates.
  const { data: range, error: rangeErr } = await supabase.rpc('fiscal_year_range', { p_key: year });
  if (rangeErr) return { error: `Fiscal year ${year} could not be resolved: ${rangeErr.message}`, status: 'failed' };
  const r = Array.isArray(range) ? range[0] : range;
  const from = String(r?.date_from ?? `${year}-01-01`).slice(0, 10);
  const to = String(r?.date_to ?? `${year}-12-31`).slice(0, 10);

  // Who the file says it is. legal_name first: an accounting file names the
  // legal entity, not the brand — and empty beats wrong (export-identity.ts).
  const { data: profileRow, error: profileErr } = await supabase.from('site_settings').select('value').eq('key', 'company_profile').maybeSingle();
  if (profileErr) return { error: `Business Identity could not be read: ${profileErr.message}`, status: 'failed' };
  const p = ((profileRow as { value?: Record<string, unknown> } | null)?.value ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const companyName = str(p.legal_name) || str(p.company_name);
  const orgNumber = str(p.org_number) || null;
  const { data: cur, error: curErr } = await supabase.rpc('business_currency');
  if (curErr) return { error: `The business currency could not be read: ${curErr.message}`, status: 'failed' };
  const currency = typeof cur === 'string' && cur ? cur : 'SEK';

  // The chart — every page of it (a BAS chart is ~1 260 rows).
  const chartRead = await readAllRows<{ account_code: string; account_name: string; account_type: string }>(
    supabase, 'chart_of_accounts', { columns: 'account_code, account_name, account_type', orderBy: 'account_code', pageSize: 500, maxPages: 20 });
  if (chartRead.error || chartRead.truncated) {
    return { error: `The chart of accounts could not be read whole: ${chartRead.error ?? 'more than 10 000 accounts'}`, status: 'failed' };
  }

  // The year's posted verifications, lines included, every page.
  type EntryRow = {
    id: string; entry_date: string; description: string | null;
    voucher_series: string | null; voucher_number: number | null;
    journal_entry_lines: Array<{ account_code: string; debit_cents: number | null; credit_cents: number | null; description: string | null }>;
  };
  const entryRead = await readAllRows<EntryRow>(supabase, 'journal_entries', {
    columns: 'id, entry_date, description, voucher_series, voucher_number, journal_entry_lines(account_code, debit_cents, credit_cents, description)',
    orderBy: 'id',
    pageSize: 500,
    maxPages: 200,
    filter: <Q extends { eq: (c: string, v: unknown) => Q; gte: (c: string, v: unknown) => Q; lte: (c: string, v: unknown) => Q }>(q: Q) =>
      q.eq('status', 'posted').gte('entry_date', from).lte('entry_date', to),
  });
  if (entryRead.error || entryRead.truncated) {
    return { error: `The verifications of ${year} could not be read whole: ${entryRead.error ?? 'more than 100 000'}`, status: 'failed' };
  }
  const entries = entryRead.rows.sort((a, b) =>
    a.entry_date.localeCompare(b.entry_date)
    || String(a.voucher_series ?? '').localeCompare(String(b.voucher_series ?? ''))
    || Number(a.voucher_number ?? 0) - Number(b.voucher_number ?? 0)
    || a.id.localeCompare(b.id));

  const verifications: SieWriterVerification[] = entries.map((e, i) => ({
    series: e.voucher_series ?? 'A',
    number: e.voucher_number ?? i + 1,
    date: e.entry_date,
    text: e.description ?? '',
    lines: (e.journal_entry_lines ?? []).map((l) => ({
      account: l.account_code,
      amount_cents: Number(l.debit_cents || 0) - Number(l.credit_cents || 0),
      text: l.description,
    })).filter((l) => l.amount_cents !== 0),
  }));

  // UB blir IB: the year's opening balance, derived.
  const opening = new Map<string, number>();
  if (kind === '4E') {
    const { data: ib, error: ibErr } = await supabase.rpc('opening_balances_for_year', { p_year: year });
    if (ibErr) return { error: `Opening balances for ${year} could not be derived: ${ibErr.message}`, status: 'failed' };
    for (const row of (ib ?? []) as Array<{ account_code: string; net_cents: number }>) {
      opening.set(row.account_code, Number(row.net_cents || 0));
    }
  }

  // Which accounts go in: those the file mentions, unless the whole chart is asked for.
  const used = new Set<string>(opening.keys());
  for (const v of verifications) for (const l of v.lines) used.add(l.account);
  const chart = chartRead.rows.filter((a) => fullChart || used.has(a.account_code));
  const known = new Set(chart.map((a) => a.account_code));
  const missingFromChart = [...used].filter((c) => !known.has(c)).sort();

  const built = buildSie4({
    kind,
    company: { name: companyName, org_number: orgNumber, currency },
    generated: await businessToday(supabase),
    program: 'FlowWink',
    fiscal_year: { from, to },
    accounts: chart.map((a) => ({ code: a.account_code, name: a.account_name, type: a.account_type })),
    opening,
    verifications: includeVerifications ? verifications : [],
  });
  const { bytes, replaced } = encodeCp437(built.text);
  const sha256 = await sha256Hex(bytes);

  // Read it back as an importer will.
  const back = readSieFile(bytes) as {
    encoding: { detected: string; agrees: boolean };
    integrity: { replacement_chars: number; intact: boolean };
    contains: Record<string, unknown>;
  };

  const s = built.summary;
  const warnings: string[] = [];
  if (!companyName) warnings.push('No legal name in Business Identity (update_company_profile legal_name) — #FNAMN is empty. An importer will ask; a wrong name would have been imported.');
  if (replaced) warnings.push(`${replaced} characters CP437 cannot hold were written as "?".`);
  if (missingFromChart.length) warnings.push(`Accounts posted to but missing from the chart: ${missingFromChart.join(', ')} — they have no #KONTO row.`);
  if (s.unbalanced_verifications.length) warnings.push(`${s.unbalanced_verifications.length} verifications do not sum to zero.`);
  if (kind === '4E' && s.opening_sum_cents !== 0) warnings.push(`#IB sums to ${kr(s.opening_sum_cents)}, not 0 — an earlier year's result was not closed to equity (2099 → 2091).`);
  if (kind === '4E' && s.closing_plus_result_sum_cents !== 0) warnings.push(`#UB + #RES sums to ${kr(s.closing_plus_result_sum_cents)}, not 0.`);

  const fileName = `${(companyName || 'bokforing').replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_|_$/g, '')}_${year}_SIE${kind}.se`;

  return {
    action: 'export_sie_file',
    file_name: fileName,
    mime_type: 'text/plain; charset=IBM437',
    encoding: 'cp437',
    bytes: bytes.length,
    sha256,
    content_base64: toBase64(bytes),
    fiscal_year: { key: year, from, to },
    company: { name: companyName || null, org_number: orgNumber, currency },
    summary: {
      type: kind,
      accounts: s.accounts,
      verifications: s.verifications,
      transaction_lines: s.transaction_lines,
      opening_rows: s.opening_rows,
      closing_rows: s.closing_rows,
      result_rows: s.result_rows,
      opening_balances_to_zero: kind === '4E' ? s.opening_sum_cents === 0 : null,
      closing_and_result_balance: kind === '4E' ? s.closing_plus_result_sum_cents === 0 : null,
      unbalanced_verifications: s.unbalanced_verifications.slice(0, 10),
    },
    read_back: {
      encoding: back.encoding?.detected,
      declaration_agrees: back.encoding?.agrees,
      intact: back.integrity?.intact,
      contains: back.contains,
    },
    ok: warnings.length === 0,
    warnings,
    _next: 'Save content_base64 as BYTES (decode base64, write binary) — never as text, or å ä ö break. To verify independently: read_sie_file with the same content_base64, then compare with accounting_reports type=trial_balance for the year. To keep it in the archive: upload_document with content_base64 and mime_type text/plain.',
  };
}
