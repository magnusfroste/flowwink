import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  DEFAULT_DOCUMENT_PAGE,
  MARGIN_MM,
  PAPER_MM,
  printPageCss,
  readDocumentPage,
  sheetGeometry,
} from '@/lib/document-page';
import * as edge from '../../../supabase/functions/_shared/documents/page';

/**
 * One page, three readers (Magnus 2026-12-21: "hur man annars skall kunna se
 * utan att göra en pdf export"): the admin's sheet, the customer's printout
 * and the invoice PDF read the same setting, so what is seen is what prints.
 */
const REPO = resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(resolve(REPO, p), 'utf-8');

describe('the page a document is printed on', () => {
  it('nothing stored is A4 with 25 mm margins', () => {
    expect(readDocumentPage(undefined)).toEqual({ paper: 'A4', margin_mm: 25 });
    expect(readDocumentPage({})).toEqual(DEFAULT_DOCUMENT_PAGE);
  });

  it('an unknown paper is A4 and a margin is kept within reason', () => {
    expect(readDocumentPage({ paper: 'A3', margin_mm: 0 })).toEqual({ paper: 'A4', margin_mm: MARGIN_MM.min });
    expect(readDocumentPage({ paper: 'Letter', margin_mm: '200' })).toEqual({ paper: 'Letter', margin_mm: MARGIN_MM.max });
  });

  it('an A4 sheet is 794 px wide with a 605 px text line at 25 mm', () => {
    const g = sheetGeometry(DEFAULT_DOCUMENT_PAGE);
    expect(g.widthPx).toBe(794);
    expect(g.textWidthPx).toBe(605);
    expect(g.marginRatio).toBeCloseTo(25 / 210);
  });

  it('the printout follows the same paper and margins', () => {
    expect(printPageCss({ paper: 'Letter', margin_mm: 20 })).toBe('@page { size: Letter portrait; margin: 20mm; }');
  });

  it('the edge (the invoice PDF) reads the same table, in points', () => {
    expect(edge.PAPER_MM).toEqual(PAPER_MM);
    expect(edge.MARGIN_MM).toEqual(MARGIN_MM);
    expect(edge.readDocumentPage({ paper: 'x', margin_mm: 99 })).toEqual(readDocumentPage({ paper: 'x', margin_mm: 99 }));
    const a4 = edge.pdfPage(undefined);
    expect(a4.size[0]).toBeCloseTo(595.28, 1);
    expect(a4.size[1]).toBeCloseTo(841.89, 1);
    expect(a4.margin).toBeCloseTo(70.87, 1);
  });

  it('every reader asks the setting', () => {
    const pdf = read('supabase/functions/generate-invoice-pdf/index.ts');
    expect(pdf).toMatch(/pdfPage\(/);
    expect(pdf, 'the PDF draws its own paper size').not.toMatch(/addPage\(\s*\[/);
    for (const p of ['src/pages/PublicContractPage.tsx', 'src/pages/PublicQuotePage.tsx', 'src/pages/PublicInvoicePage.tsx']) {
      const src = read(p);
      expect(src, `${p} prints without the page setting`).toMatch(/<PrintPageRule \/>/);
      expect(src, `${p} keeps its screen frame on paper`).toMatch(/data-print-document/);
    }
    expect(read('src/pages/admin/ContractTemplatesPage.tsx')).toMatch(/<DocumentSheet>/);
    expect(read('src/pages/admin/ContractEditorPage.tsx')).toMatch(/<DocumentSheet>/);
    expect(read('src/lib/contract-template-print.ts')).toMatch(/printPageCss\(/);
  });

  it('the setting is described, and a customer may read it', () => {
    expect(read('supabase/functions/_shared/settings/catalog.ts')).toMatch(/document_page: \{/);
    expect(read('supabase/migrations/20261221120000_sidan-dokumenten-skrivs-ut-pa.sql')).toMatch(/'document_page'/);
  });
});
