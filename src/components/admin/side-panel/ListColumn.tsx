import { type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { LIST_WIDTH, useListWidth } from '@/hooks/useListWidth';
import { cn } from '@/lib/utils';

/**
 * The list on the left of a record page, as a mail client's message list
 * beside the reading pane. Its width is useListWidth's.
 */
export function ListColumn({ surface, label, className, children }: {
  /** Where the width is remembered: one per page. */
  surface: string;
  label: string;
  className?: string;
  children: ReactNode;
}) {
  const { width, set } = useListWidth(surface);
  const start = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const x0 = e.clientX;
    const w0 = width;
    const move = (ev: PointerEvent) => set(w0 + (ev.clientX - x0));
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.style.removeProperty('cursor');
      document.body.style.removeProperty('user-select');
    };
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return (
    <aside
      aria-label={label}
      style={{ width }}
      className={cn('relative shrink-0 lg:sticky lg:top-20 lg:max-h-[calc(100vh-7rem)]', className)}
    >
      <div className="h-full overflow-y-auto pr-3 lg:max-h-[calc(100vh-7rem)]">{children}</div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={`Resize ${label.toLowerCase()}`}
        aria-valuemin={LIST_WIDTH.min}
        aria-valuemax={LIST_WIDTH.max}
        aria-valuenow={width}
        tabIndex={0}
        title="Drag to resize · double-click to reset"
        onPointerDown={start}
        onDoubleClick={() => set(LIST_WIDTH.start)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') { e.preventDefault(); set(width + 16); }
          if (e.key === 'ArrowLeft') { e.preventDefault(); set(width - 16); }
        }}
        className="group absolute -right-1.5 top-0 z-10 flex h-full w-3 cursor-col-resize justify-center focus-visible:outline-none"
      >
        <span className="h-full w-px bg-border/60 transition-colors group-hover:bg-primary/40 group-focus-visible:bg-primary" />
      </div>
    </aside>
  );
}
