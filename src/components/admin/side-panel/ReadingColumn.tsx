import type { CSSProperties, ReactNode } from 'react';
import { useReadingTextSize } from '@/hooks/useReadingTextSize';
import { cn } from '@/lib/utils';

/**
 * The reading column of an admin surface — one rule for the whole platform
 * (docs/contributing/admin-surfaces.md, Magnus 2026-12-13): centred in the
 * space beside the list, as Claude, Notion and Apple Notes do. A narrower
 * window moves it left with its margins; no surface sets its own width or
 * position. Change it here and every content surface follows.
 *
 * - `document` — a classic document a person reads: an agreement and its
 *   template, a quote, an invoice, a wiki page, a KB article, a blog post, a
 *   report (written or HTML), an uploaded file. An A4 sheet's width, 210 mm = 794 px at 96 dpi
 *   (Magnus 2026-12-21: "motsvara ett A4 i bredd — inte smalare, inte
 *   bredare … på alla sidor där man förväntas läsa ett klassiskt dokument").
 *   Was 720 px (2026-12-13), and the agreement, quote and invoice were records.
 * - `record`   — a record with sections: contact, company, deal, booking, ticket.
 * - `full`     — a layout of its own (side-by-side preview). A report, HTML
 *   or written, is a `document` (Magnus 2026-12-22).
 */
const READING_WIDTHS = {
  document: 'max-w-[794px]',
  record: 'max-w-3xl',
  full: 'max-w-none',
} as const;

export type ReadingWidth = keyof typeof READING_WIDTHS;

export function ReadingColumn({ as: Tag = 'div', width = 'document', className, children }: {
  as?: 'div' | 'article' | 'section';
  width?: ReadingWidth;
  className?: string;
  children: ReactNode;
}) {
  // The reader's text size (useReadingTextSize), for the running text inside
  // to take with READING_TEXT. The column itself keeps its width.
  const { size } = useReadingTextSize();
  const style = { '--reading-size': `${size}px` } as CSSProperties;
  return <Tag style={style} className={cn('mx-auto w-full min-w-0', READING_WIDTHS[width], className)}>{children}</Tag>;
}
