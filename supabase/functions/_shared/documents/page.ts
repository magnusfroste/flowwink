/**
 * The page a document is printed on, for the edge (the invoice PDF). The
 * rule and its reasons live in src/lib/document-page.ts — this is the same
 * table in PDF points; a guard keeps the two the same.
 *
 * `site_settings.document_page` = `{ paper: 'A4' | 'Letter', margin_mm }`;
 * nothing stored is A4 with 25 mm margins.
 */

export type Paper = 'A4' | 'Letter';

export const PAPER_MM: Record<Paper, { width: number; height: number }> = {
  A4: { width: 210, height: 297 },
  Letter: { width: 215.9, height: 279.4 },
};

export const MARGIN_MM = { min: 5, max: 50 } as const;

const PT_PER_MM = 72 / 25.4;

export function readDocumentPage(value: unknown): { paper: Paper; margin_mm: number } {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const paper: Paper = v.paper === 'Letter' ? 'Letter' : 'A4';
  const raw = typeof v.margin_mm === 'number' ? v.margin_mm : Number(v.margin_mm);
  const margin_mm = Number.isFinite(raw) ? Math.min(MARGIN_MM.max, Math.max(MARGIN_MM.min, raw)) : 25;
  return { paper, margin_mm };
}

/** pdf-lib's numbers: the page size and the margin, in points. */
export function pdfPage(value: unknown): { size: [number, number]; margin: number } {
  const page = readDocumentPage(value);
  const mm = PAPER_MM[page.paper];
  return {
    size: [mm.width * PT_PER_MM, mm.height * PT_PER_MM],
    margin: page.margin_mm * PT_PER_MM,
  };
}
