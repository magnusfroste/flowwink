import { useState } from 'react';
import { COLUMN_PAGE } from '@/components/admin/board/BoardColumnParts';

/** A pipeline board column's state — see BoardColumnParts. */

/** A folded stage is opened by a click and remembered per browser and board. */
export function useUnfolded(board: string, stageId: string) {
  const key = `${board}:unfolded:${stageId}`;
  const [open, setOpen] = useState<boolean>(() => {
    try { return localStorage.getItem(key) === '1'; } catch { return false; }
  });
  const set = (v: boolean) => {
    setOpen(v);
    try { if (v) localStorage.setItem(key, '1'); else localStorage.removeItem(key); } catch { /* blocked storage: not remembered */ }
  };
  return [open, set] as const;
}

/** How many of a column's cards are drawn; grows by a page per click. */
export function useColumnPage() {
  return useState(COLUMN_PAGE);
}
