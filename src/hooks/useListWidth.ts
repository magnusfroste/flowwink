import { useState } from 'react';

/**
 * The list on the left of a record page, as a mail client has its message list
 * beside the reading pane (Magnus 2026-12-21: "man kan inte läsa vad avtalen
 * heter"). It starts at 288 px and the person drags its RIGHT edge between
 * MIN and MAX — with the mouse, or the arrow keys once focused; a double click
 * puts it back. Remembered per surface and device, like the side panel's width
 * (SidePanel's ResizeEdge is the mirror of this one).
 */
export const LIST_WIDTH = { start: 288, min: 224, max: 520 } as const;

export function useListWidth(surface: string) {
  const key = `list-width:${surface}`;
  const clamp = (n: number) => Math.round(Math.min(LIST_WIDTH.max, Math.max(LIST_WIDTH.min, n)));
  const [width, setWidth] = useState<number>(() => {
    try {
      const raw = Number(localStorage.getItem(key));
      if (Number.isFinite(raw) && raw > 0) return clamp(raw);
    } catch {
      // Blocked storage: the starting width.
    }
    return LIST_WIDTH.start;
  });
  const set = (n: number) => {
    const next = clamp(n);
    setWidth(next);
    try { localStorage.setItem(key, String(next)); } catch { /* ignore */ }
  };
  return { width, set };
}
