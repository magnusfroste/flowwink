import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { SidebarProvider, useSidebar } from '@/components/ui/sidebar';
import {
  SIDEBAR_DEFAULT_PX,
  SIDEBAR_MAX_PX,
  SIDEBAR_MIN_PX,
  SIDEBAR_STEP_PX,
  clampSidebarWidth,
  readSidebarWidth,
  saveSidebarWidth,
} from '@/lib/sidebar-width';

/**
 * The admin's SidebarProvider with a width the person can drag
 * (src/lib/sidebar-width.ts says why and how far).
 */
export function ResizableSidebarProvider({ children }: { children: ReactNode }) {
  const [width, setWidth] = useState(readSidebarWidth);
  const [resizing, setResizing] = useState(false);
  return (
    <SidebarProvider
      style={{ '--sidebar-width': `${width}px` } as CSSProperties}
      data-resizing={resizing ? 'true' : undefined}
      className={resizing ? 'select-none cursor-col-resize' : undefined}
    >
      {children}
      <SidebarResizeHandle width={width} onWidth={setWidth} onResizing={setResizing} />
    </SidebarProvider>
  );
}

function SidebarResizeHandle({
  width,
  onWidth,
  onResizing,
}: {
  width: number;
  onWidth: (px: number) => void;
  onResizing: (on: boolean) => void;
}) {
  const { state, isMobile } = useSidebar();
  const drag = useRef<{ x: number; width: number; last: number } | null>(null);
  if (isMobile || state !== 'expanded') return null;

  const commit = (px: number) => {
    const next = clampSidebarWidth(px);
    onWidth(next);
    saveSidebarWidth(next);
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, width, last: width };
    onResizing(true);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const next = clampSidebarWidth(drag.current.width + e.clientX - drag.current.x);
    drag.current.last = next;
    onWidth(next);
  };
  const end = () => {
    if (!drag.current) return;
    saveSidebarWidth(drag.current.last);
    drag.current = null;
    onResizing(false);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') commit(width - SIDEBAR_STEP_PX);
    else if (e.key === 'ArrowRight') commit(width + SIDEBAR_STEP_PX);
    else if (e.key === 'Home') commit(SIDEBAR_MIN_PX);
    else if (e.key === 'End') commit(SIDEBAR_MAX_PX);
    else return;
    e.preventDefault();
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Menu width"
      aria-valuemin={SIDEBAR_MIN_PX}
      aria-valuemax={SIDEBAR_MAX_PX}
      aria-valuenow={width}
      tabIndex={0}
      title="Drag to resize · double-click to reset"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onPointerCancel={end}
      onDoubleClick={() => commit(SIDEBAR_DEFAULT_PX)}
      onKeyDown={onKeyDown}
      style={{ left: 'calc(var(--sidebar-width) - 3px)' }}
      className="fixed inset-y-0 z-20 hidden w-1.5 cursor-col-resize touch-none transition-colors hover:bg-sidebar-border focus-visible:bg-ring focus-visible:outline-none md:block"
    />
  );
}
