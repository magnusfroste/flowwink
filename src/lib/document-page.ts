/**
 * The page a document is printed on — one setting, three readers
 * (Magnus 2026-12-21: "i google docs finns det en setting för det … hur man
 * annars skall kunna se utan att göra en pdf export"):
 *
 *  1. the sheet in the admin (`DocumentSheet`): an agreement's text and a
 *     template's text are shown on the paper they are printed on, with its
 *     margins, so what is seen is what prints;
 *  2. the customer's page (agreement, quote, invoice) when it is printed
 *     (`PrintPageRule` → `@page`);
 *  3. the invoice PDF (`generate-invoice-pdf`, the same numbers in points).
 *
 * `site_settings.document_page` = `{ paper: 'A4' | 'Letter', margin_mm }`.
 * Nothing stored is A4 with 25 mm margins. Screen-only documents (wiki, KB,
 * blog, reports) are never printed and have no sheet.
 *
 * Mirrored for the edge in supabase/functions/_shared/documents/page.ts —
 * a guard keeps the two tables the same.
 */

export type Paper = 'A4' | 'Letter';

export interface DocumentPage {
  paper: Paper;
  /** The same margin on all four sides, in millimetres. */
  margin_mm: number;
}

export const DEFAULT_DOCUMENT_PAGE: DocumentPage = { paper: 'A4', margin_mm: 25 };

/** Paper size in millimetres (portrait). */
export const PAPER_MM: Record<Paper, { width: number; height: number }> = {
  A4: { width: 210, height: 297 },
  Letter: { width: 215.9, height: 279.4 },
};

export const MARGIN_MM = { min: 5, max: 50 } as const;

/** CSS pixels per millimetre (96 dpi). */
const PX_PER_MM = 96 / 25.4;

export const mmToPx = (mm: number) => Math.round(mm * PX_PER_MM);

/** Whatever is stored, a page that can be drawn: an unknown paper is A4, a margin is kept within reason. */
export function readDocumentPage(value: unknown): DocumentPage {
  const v = (value && typeof value === 'object' ? value : {}) as Partial<Record<keyof DocumentPage, unknown>>;
  const paper: Paper = v.paper === 'Letter' ? 'Letter' : 'A4';
  const raw = typeof v.margin_mm === 'number' ? v.margin_mm : Number(v.margin_mm);
  const margin_mm = Number.isFinite(raw)
    ? Math.min(MARGIN_MM.max, Math.max(MARGIN_MM.min, raw))
    : DEFAULT_DOCUMENT_PAGE.margin_mm;
  return { paper, margin_mm };
}

/** The sheet on screen: the paper's width, and the margin as a share of it so a narrow window scales both. */
export function sheetGeometry(page: DocumentPage) {
  const { width } = PAPER_MM[page.paper];
  return {
    widthPx: mmToPx(width),
    /** Margin ÷ paper width — the sheet's padding is this share of its own width. */
    marginRatio: page.margin_mm / width,
    /** The text line, in pixels, at full width. */
    textWidthPx: mmToPx(width - 2 * page.margin_mm),
  };
}

/** The print rule the browser follows: paper and margins. */
export function printPageCss(page: DocumentPage): string {
  return `@page { size: ${page.paper} portrait; margin: ${page.margin_mm}mm; }`;
}
