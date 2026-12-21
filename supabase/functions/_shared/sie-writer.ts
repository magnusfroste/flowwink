/**
 * sie-writer — the books as a SIE 4 file, encoded as the spec says: IBM CP437.
 *
 * The twin of sie-reader.ts. One writer for every door: the admin's Export tab
 * and the agent skill `export_sie_file` both build the file here, so what an
 * auditor gets from the browser and what an agent hands over are the same
 * bytes.
 *
 * WHY CP437 AND NOT UTF-8. The file says `#FORMAT PC8`, and PC8 IS CP437. The
 * old browser exporter wrote that header over UTF-8 bytes, so every å ä ö came
 * out as two garbage characters in Fortnox, Visma or Bokio — the same damage
 * sie-reader exists to detect on the way in. A file that declares an encoding
 * is encoded in it. A character CP437 cannot hold (an emoji, an em dash) is
 * written as '?' and counted, never silently dropped.
 *
 * 4E vs 4I. Both carry `#SIETYP 4`. 4E is the complete year — chart, #IB, #UB,
 * #RES and every verification — what an auditor or a year-end tool reads.
 * 4I is verifications only, for handing transactions to another system that
 * keeps its own balances.
 *
 * Signs: SIE amounts are positive on the debit side, which is exactly how
 * FlowWink signs `net_cents` (debit − credit). No flipping anywhere.
 *
 * Pure: no imports, so the app and its tests use it unchanged.
 */

export type SieKind = '4E' | '4I';

export interface SieWriterAccount {
  code: string;
  name: string;
  /** asset | liability | equity | revenue | income | expense */
  type: string;
}

export interface SieWriterLine {
  account: string;
  /** Signed against the debit side, in öre. */
  amount_cents: number;
  text?: string | null;
}

export interface SieWriterVerification {
  series: string;
  number: string | number;
  /** YYYY-MM-DD */
  date: string;
  text: string;
  lines: SieWriterLine[];
}

export interface SieWriterInput {
  kind: SieKind;
  company: { name: string; org_number?: string | null; currency: string };
  /** YYYY-MM-DD, the day the file was made. */
  generated: string;
  program?: string;
  fiscal_year: { from: string; to: string };
  accounts: SieWriterAccount[];
  /** Balance-sheet accounts at the start of the year, öre, debit-signed. */
  opening?: Map<string, number>;
  verifications: SieWriterVerification[];
}

export interface SieWriterOutput {
  text: string;
  /** What the file holds — the figures the caller reports. */
  summary: {
    kind: SieKind;
    accounts: number;
    verifications: number;
    transaction_lines: number;
    opening_rows: number;
    closing_rows: number;
    result_rows: number;
    unbalanced_verifications: Array<{ series: string; number: string; sum_cents: number }>;
    /** Σ #IB — zero when every earlier year's result was closed to equity. */
    opening_sum_cents: number;
    /** Σ #UB + Σ #RES — zero when #IB sums to zero and every verification balances. */
    closing_plus_result_sum_cents: number;
  };
}

const BALANCE_TYPES = new Set(['asset', 'liability', 'equity']);

export function sieAccountType(type: string): 'T' | 'S' | 'I' | 'K' {
  if (type === 'asset') return 'T';
  if (type === 'liability' || type === 'equity') return 'S';
  if (type === 'revenue' || type === 'income') return 'I';
  return 'K';
}

export function sieAmount(cents: number): string {
  const neg = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const s = `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
  return neg ? `-${s}` : s;
}

export function sieDate(iso: string): string {
  return iso.slice(0, 10).replace(/-/g, '');
}

/** A quoted SIE field: one line, quotes escaped, control characters gone. */
export function sieQuote(s: string | null | undefined): string {
  const clean = String(s ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    // deno-lint-ignore no-control-regex
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .trim();
  return `"${clean}"`;
}

export function buildSie4(input: SieWriterInput): SieWriterOutput {
  const out: string[] = [];
  const full = input.kind === '4E';

  out.push('#FLAGGA 0');
  out.push(`#PROGRAM ${sieQuote(input.program ?? 'FlowWink')} ${sieQuote('1.0')}`);
  out.push('#FORMAT PC8');
  out.push(`#GEN ${sieDate(input.generated)}`);
  out.push('#SIETYP 4');
  out.push(`#FNAMN ${sieQuote(input.company.name)}`);
  if (input.company.org_number) out.push(`#ORGNR ${input.company.org_number.replace(/\s+/g, '')}`);
  out.push(`#RAR 0 ${sieDate(input.fiscal_year.from)} ${sieDate(input.fiscal_year.to)}`);
  out.push(`#VALUTA ${input.company.currency.toUpperCase()}`);

  const typeOf = new Map(input.accounts.map((a) => [a.code, a.type]));
  for (const a of input.accounts) {
    out.push(`#KONTO ${a.code} ${sieQuote(a.name)}`);
    out.push(`#KTYP ${a.code} ${sieAccountType(a.type)}`);
  }

  // Movements of the year per account, from the verifications themselves, so
  // #UB and #RES can never disagree with the #VER rows in the same file.
  const movement = new Map<string, number>();
  const unbalanced: SieWriterOutput['summary']['unbalanced_verifications'] = [];
  let transLines = 0;
  for (const v of input.verifications) {
    let sum = 0;
    for (const l of v.lines) {
      movement.set(l.account, (movement.get(l.account) ?? 0) + l.amount_cents);
      sum += l.amount_cents;
    }
    if (sum !== 0) unbalanced.push({ series: v.series, number: String(v.number), sum_cents: sum });
  }

  let openingRows = 0, closingRows = 0, resultRows = 0, openingSum = 0, closingPlusResult = 0;
  if (full) {
    const opening = input.opening ?? new Map<string, number>();
    for (const [code, cents] of [...opening.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      if (cents === 0) continue;
      out.push(`#IB 0 ${code} ${sieAmount(cents)}`);
      openingRows++;
      openingSum += cents;
    }
    const balanceCodes = new Set<string>([...opening.keys()]);
    for (const code of movement.keys()) if (BALANCE_TYPES.has(typeOf.get(code) ?? '')) balanceCodes.add(code);
    for (const code of [...balanceCodes].sort()) {
      const ub = (opening.get(code) ?? 0) + (movement.get(code) ?? 0);
      if (ub === 0) continue;
      out.push(`#UB 0 ${code} ${sieAmount(ub)}`);
      closingRows++;
      closingPlusResult += ub;
    }
    for (const code of [...movement.keys()].sort()) {
      if (BALANCE_TYPES.has(typeOf.get(code) ?? '')) continue;
      const res = movement.get(code) ?? 0;
      if (res === 0) continue;
      out.push(`#RES 0 ${code} ${sieAmount(res)}`);
      resultRows++;
      closingPlusResult += res;
    }
  }

  for (const v of input.verifications) {
    out.push(`#VER ${sieQuote(v.series)} ${sieQuote(String(v.number))} ${sieDate(v.date)} ${sieQuote(v.text)}`);
    out.push('{');
    for (const l of v.lines) {
      const text = l.text ? ` ${sieQuote(l.text)}` : '';
      out.push(`   #TRANS ${l.account} {} ${sieAmount(l.amount_cents)}${text}`);
      transLines++;
    }
    out.push('}');
  }

  return {
    text: out.join('\r\n') + '\r\n',
    summary: {
      kind: input.kind,
      accounts: input.accounts.length,
      verifications: input.verifications.length,
      transaction_lines: transLines,
      opening_rows: openingRows,
      closing_rows: closingRows,
      result_rows: resultRows,
      unbalanced_verifications: unbalanced,
      opening_sum_cents: openingSum,
      closing_plus_result_sum_cents: closingPlusResult,
    },
  };
}

/** CP437 0x80–0xFF — the same table sie-reader decodes with. */
const CP437_HIGH =
  'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ';
const CP437_BYTE = new Map<string, number>([...CP437_HIGH].map((ch, i) => [ch, 0x80 + i]));

/** Common characters CP437 lacks, written as their nearest ASCII. */
const FOLD: Record<string, string> = {
  '–': '-', '—': '-', '‘': "'", '’': "'", '“': '"', '”': '"', '…': '...', '€': 'EUR',
  'Ø': 'O', 'ø': 'o',
};

export function encodeCp437(text: string): { bytes: Uint8Array; replaced: number } {
  const bytes: number[] = [];
  let replaced = 0;
  for (const ch of text.normalize('NFC')) {
    const code = ch.codePointAt(0)!;
    if (code < 0x80) { bytes.push(code); continue; }
    const b = CP437_BYTE.get(ch);
    if (b !== undefined) { bytes.push(b); continue; }
    const folded = FOLD[ch];
    if (folded) {
      for (const c of folded) bytes.push(c.charCodeAt(0));
      continue;
    }
    bytes.push(0x3f); // '?'
    replaced++;
  }
  return { bytes: Uint8Array.from(bytes), replaced };
}
