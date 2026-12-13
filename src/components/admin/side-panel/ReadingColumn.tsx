import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * The reading column of an admin surface — one rule for the whole platform
 * (docs/contributing/admin-surfaces.md, Magnus 2026-12-13): centred in the
 * space beside the list, as Claude, Notion and Apple Notes do. A narrower
 * window moves it left with its margins; no surface sets its own width or
 * position. Change it here and every content surface follows.
 *
 * - `document` — running text: wiki, KB, blog, reports.
 * - `record`   — a record with sections: contact, company, deal, invoice.
 * - `full`     — a layout of its own (an agent's HTML report, side-by-side preview).
 */
const READING_WIDTHS = {
  document: 'max-w-[680px]',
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
  return <Tag className={cn('mx-auto w-full min-w-0', READING_WIDTHS[width], className)}>{children}</Tag>;
}
