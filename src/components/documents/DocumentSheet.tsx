import type { CSSProperties, ReactNode } from 'react';
import { Helmet } from 'react-helmet-async';
import { useDocumentPage } from '@/hooks/useSiteSettings';
import { printPageCss, sheetGeometry } from '@/lib/document-page';
import { cn } from '@/lib/utils';

/**
 * A printed document's text, shown on the paper it is printed on: the
 * paper's width and its margins (Settings → Documents, src/lib/document-page.ts),
 * so the line breaks where it breaks on paper and nobody exports a PDF to see
 * it. A narrower window scales the sheet and its margins together: the
 * padding is a share of the sheet's own width (container units).
 *
 * For a document that is printed — an agreement, a contract template. A
 * screen-only document (wiki, KB, blog, report) has no sheet.
 */
export function DocumentSheet({ className, children }: { className?: string; children: ReactNode }) {
  const { page } = useDocumentPage();
  const g = sheetGeometry(page);
  const outer = { maxWidth: g.widthPx, containerType: 'inline-size' } as CSSProperties;
  const inner = { padding: `calc(${(g.marginRatio * 100).toFixed(3)}cqw)` } as CSSProperties;
  return (
    <div
      style={outer}
      className="mx-auto w-full"
      data-document-sheet={page.paper}
      data-margin-mm={page.margin_mm}
    >
      <div
        style={inner}
        className={cn(
          'min-h-[24rem] rounded-sm border border-border/70 bg-card shadow-sm',
          'print:border-0 print:p-0 print:shadow-none',
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * The browser's print rule for the page this is mounted on: the paper and
 * margins of Settings → Documents. Mounted by every page a customer prints
 * (agreement, quote, invoice) — the same numbers as the sheet and the PDF.
 */
export function PrintPageRule() {
  const { page } = useDocumentPage();
  return (
    <Helmet>
      <style>{printPageCss(page)}</style>
    </Helmet>
  );
}
