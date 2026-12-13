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
 * - `document` — running text: wiki, KB, blog, reports. 720 px (was 680,
 *   Magnus 2026-12-13): ~85 characters at 17 px, Notion's width — a wiki is
 *   skimmed, and its tables and lists were what felt cramped.
 * - `record`   — a record with sections: contact, company, deal, invoice.
 * - `full`     — a layout of its own (an agent's HTML report, side-by-side preview).
 */
const READING_WIDTHS = {
  document: 'max-w-[720px]',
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
