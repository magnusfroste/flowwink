import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useIsMobile } from '@/hooks/use-mobile';
import { useMinWidth } from '@/hooks/use-min-width';
import { cn } from '@/lib/utils';

export interface SidePanelTab {
  id: string;
  label: string;
  content: ReactNode;
  /** Left out when there is nothing to show. */
  hidden?: boolean;
}

/**
 * The right-hand panel — what a page knows ABOUT the thing in the middle,
 * kept out of the way until asked for (Magnus 2026-12-12: "fokus ska ligga på
 * själva innehållet", the right drawer Claude's app has for files, terminal and
 * changes). The page decides its tabs; the panel decides how they look, so
 * every surface that adopts it — the wiki first, a contact or an invoice later —
 * opens the same way, in the same place.
 *
 * On a phone it is a sheet over the page instead of a column beside it, and
 * so it is below DOCKS_AT: beside the admin menu and the page's own list, a
 * docked 20rem column left a 768 px window a 136 px column of text
 * (2026-12-13, measured on Reports).
 */
const DOCKS_AT = 1024;

export function SidePanel({
  label,
  tabs,
  active,
  onActiveChange,
  open,
  onOpenChange,
}: {
  /** What the panel is about, for screen readers ("Page details"). */
  label: string;
  tabs: SidePanelTab[];
  active: string;
  onActiveChange: (id: string) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const isMobile = useIsMobile();
  const wide = useMinWidth(DOCKS_AT);
  const asSheet = isMobile || !wide;
  const shown = tabs.filter((t) => !t.hidden);
  const current = shown.find((t) => t.id === active) ?? shown[0];

  const body = (
    <>
      <div className="flex items-center gap-1.5">
        <div role="tablist" aria-label={label} className="flex flex-1 gap-0.5 rounded-lg bg-muted p-0.5">
          {shown.map((t) => {
            const on = t.id === current?.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => onActiveChange(t.id)}
                className={cn(
                  'h-7 flex-1 rounded-md px-1.5 text-xs font-medium transition-colors',
                  on ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t.label}
              </button>
            );
          })}
        </div>
        {!asSheet && (
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label={`Close ${label.toLowerCase()}`}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <div role="tabpanel" className="mt-4 min-h-0 flex-1 overflow-y-auto">
        {current?.content}
      </div>
    </>
  );

  if (asSheet) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" className="flex w-full flex-col sm:max-w-sm">
          <SheetHeader className="sr-only">
            <SheetTitle>{label}</SheetTitle>
            <SheetDescription>{current?.label}</SheetDescription>
          </SheetHeader>
          <div className="mt-6 flex min-h-0 flex-1 flex-col">{body}</div>
        </SheetContent>
      </Sheet>
    );
  }

  if (!open) return null;
  return (
    <aside
      aria-label={label}
      className="sticky top-4 flex max-h-[calc(100vh-6rem)] w-80 shrink-0 flex-col self-start border-l border-border/60 pl-4"
    >
      {body}
    </aside>
  );
}
