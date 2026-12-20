import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * What every pipeline board's column does the same (contacts, cases, deals):
 * a folded stage (Lost, Closed, Won …) is a narrow strip with its count that
 * a click opens and the browser remembers, still a place to drop a card; an
 * open column has a height and draws its cards a page at a time.
 */

/** Cards a column draws before "Show more" — a column of a thousand cards is a page nobody scrolls. */
export const COLUMN_PAGE = 50;

/** The height of an open column: the board scrolls inside the column, not the page. */
export const COLUMN_HEIGHT = 'max-h-[calc(100vh-14rem)]';

/** The folded stage: its count and name as a strip. `dropRef` keeps it a drop target. */
export function FoldedStage({
  name, count, isOver, dropRef, onOpen,
}: {
  name: string;
  count: number;
  isOver: boolean;
  dropRef: (el: HTMLElement | null) => void;
  onOpen: () => void;
}) {
  return (
    <div ref={dropRef} className="w-12 shrink-0">
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          'flex h-full min-h-[200px] w-full flex-col items-center gap-3 rounded-lg border bg-card py-3 text-muted-foreground hover:text-foreground',
          isOver && 'ring-2 ring-primary bg-primary/5',
        )}
        aria-label={`Show ${name} (${count})`}
        title={`Show ${name}`}
      >
        <span className="text-xs tabular-nums">{count}</span>
        <span className="text-xs font-medium [writing-mode:vertical-rl] rotate-180">{name}</span>
      </button>
    </div>
  );
}

/** The header's "Fold" for a fold stage that is open. */
export function FoldButton({ onFold }: { onFold: () => void }) {
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onFold(); }}
      className="ml-auto text-xs font-normal text-muted-foreground hover:text-foreground"
    >
      Fold
    </button>
  );
}

/** "Show N more of M" under a column's last drawn card; nothing when all are drawn. */
export function ShowMore({ total, shown, onMore }: { total: number; shown: number; onMore: () => void }): ReactNode {
  if (total <= shown) return null;
  return (
    <button
      type="button"
      onClick={onMore}
      className="w-full py-2 text-xs text-muted-foreground hover:text-foreground"
    >
      Show {Math.min(COLUMN_PAGE, total - shown)} more of {total - shown}
    </button>
  );
}
