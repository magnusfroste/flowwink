import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { ChevronRight, LayoutList, Sparkles, X } from 'lucide-react';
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
 * One part of a panel drawn as SECTIONS — stacked under each other, each with
 * its name and a count, folded away by a click (Claude's activity panel:
 * "it says what it is, and it has several parts", Magnus 2026-12-13). Tabs
 * hide everything but one part; sections show them all and let the person put
 * away what they do not need.
 */
export interface SidePanelSection {
  id: string;
  label: string;
  /** Shown beside the name: how many there are ("3"), or a short figure. */
  count?: ReactNode;
  content: ReactNode;
  /** Left out when there is nothing to show (a module that is off). */
  hidden?: boolean;
  /** Folded until the person opens it — drill-downs, not the first read. */
  collapsed?: boolean;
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

/**
 * How wide the docked panel is, in px: 384 to start (2026-12-14 — at 320 the
 * activity and the deals were cramped beside the Modules drawer's 512), and
 * the person drags it between MIN and MAX by its left edge. Remembered per
 * panel and device, like the folds. Never more than WINDOW_SHARE of the
 * window, so the record in the middle keeps its column.
 */
const PANEL_WIDTH = { start: 384, min: 320, max: 560 } as const;
const WINDOW_SHARE = 0.4;

function usePanelWidth(label: string) {
  const key = `side-panel-width:${label}`;
  const clamp = (n: number) => Math.round(Math.min(PANEL_WIDTH.max, Math.max(PANEL_WIDTH.min, n)));
  const [width, setWidth] = useState<number>(() => {
    try {
      const raw = Number(localStorage.getItem(key));
      if (Number.isFinite(raw) && raw > 0) return clamp(raw);
    } catch {
      // Blocked storage: the starting width.
    }
    return PANEL_WIDTH.start;
  });
  const set = (n: number) => {
    const next = clamp(n);
    setWidth(next);
    try { localStorage.setItem(key, String(next)); } catch { /* ignore */ }
  };
  return { width, set };
}

/**
 * The panel's left edge, dragged to widen or narrow it — with the mouse, or
 * with the arrow keys once focused. A double click puts it back.
 */
function ResizeEdge({ label, width, onWidth }: { label: string; width: number; onWidth: (n: number) => void }) {
  const start = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const x0 = e.clientX;
    const w0 = width;
    const move = (ev: PointerEvent) => onWidth(w0 + (x0 - ev.clientX));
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
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize ${label.toLowerCase()}`}
      aria-valuemin={PANEL_WIDTH.min}
      aria-valuemax={PANEL_WIDTH.max}
      aria-valuenow={width}
      tabIndex={0}
      title="Drag to resize · double-click to reset"
      onPointerDown={start}
      onDoubleClick={() => onWidth(PANEL_WIDTH.start)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') { e.preventDefault(); onWidth(width + 16); }
        if (e.key === 'ArrowRight') { e.preventDefault(); onWidth(width - 16); }
      }}
      className="group absolute -left-1.5 top-0 z-10 flex h-full w-3 cursor-col-resize justify-center focus-visible:outline-none"
    >
      <span className="h-full w-px bg-transparent transition-colors group-hover:bg-primary/40 group-focus-visible:bg-primary" />
    </div>
  );
}

export function SidePanel({
  label,
  tabs,
  sections,
  ask,
  title,
  focus,
  onCloseFocus,
  edge = false,
  active,
  onActiveChange,
  open,
  onOpenChange,
}: {
  /** What the panel is about, for screen readers ("Page details"). */
  label: string;
  /** The panel as tabs: one part at a time (the wiki, documents). */
  tabs?: SidePanelTab[];
  /**
   * The panel as sections, all parts at once (a record: contact, deal). The
   * page's `active` names the section to bring into view; `'ask'` shows Ask.
   */
  sections?: SidePanelSection[];
  /** Sections only: the Ask view, opened by the button in the panel's head. */
  ask?: ReactNode;
  /** Sections only: the panel's heading ("Contact"). */
  title?: string;
  /**
   * Something opened in the panel fills it — what a chat made (a document, a
   * post), Claude's artifact — with "Overview" back to the sections. The
   * panel widens for it.
   */
  focus?: { title: string; content: ReactNode } | null;
  onCloseFocus?: () => void;
  /**
   * Docked from top to bottom at the page's edge (a chat, which runs edge to
   * edge) instead of beside a reading column.
   */
  edge?: boolean;
  active: string;
  onActiveChange: (id: string) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const isMobile = useIsMobile();
  const wide = useMinWidth(DOCKS_AT);
  const panelWidth = usePanelWidth(label);
  const asSheet = isMobile || !wide;
  const shown = (tabs ?? []).filter((t) => !t.hidden);
  const current = shown.find((t) => t.id === active) ?? shown[0];

  const closeButton = !asSheet && (
    <button
      type="button"
      onClick={() => onOpenChange(false)}
      aria-label={`Close ${label.toLowerCase()}`}
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
    >
      <X className="h-3.5 w-3.5" />
    </button>
  );

  const body = focus ? (
    <>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onCloseFocus}
          className="flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <LayoutList className="h-3.5 w-3.5" /> Overview
        </button>
        <span className="min-w-0 flex-1 truncate text-xs font-medium">{focus.title}</span>
        {closeButton}
      </div>
      <div className="mt-2 flex min-h-0 flex-1 flex-col">{focus.content}</div>
    </>
  ) : sections ? (
    <SectionsBody
      label={label}
      title={title ?? label}
      sections={sections.filter((sec) => !sec.hidden)}
      ask={ask}
      active={active}
      onActiveChange={onActiveChange}
      open={open}
      closeButton={closeButton}
    />
  ) : (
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
        {closeButton}
      </div>
      <div role="tabpanel" className="mt-4 min-h-0 flex-1 overflow-y-auto">
        {current?.content}
      </div>
    </>
  );

  if (asSheet) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" className={cn('flex w-full flex-col', focus ? 'sm:max-w-xl' : 'sm:max-w-sm')}>
          <SheetHeader className="sr-only">
            <SheetTitle>{label}</SheetTitle>
            <SheetDescription>{focus ? focus.title : sections ? (title ?? label) : current?.label}</SheetDescription>
          </SheetHeader>
          <div className="mt-6 flex min-h-0 flex-1 flex-col">{body}</div>
        </SheetContent>
      </Sheet>
    );
  }

  if (!open) return null;
  // What a chat opened in the panel takes at least the room it had before
  // the panel could be dragged; the person's own width wins when wider.
  const docked = Math.min(
    focus ? Math.max(panelWidth.width, 448) : panelWidth.width,
    Math.round((typeof window === 'undefined' ? 1440 : window.innerWidth) * WINDOW_SHARE),
  );
  return (
    <aside
      aria-label={label}
      style={{ width: docked }}
      className={cn(
        // Slides in beside the page, as the Modules drawer does over it —
        // without dimming the page, which stays the thing being worked on.
        'relative flex shrink-0 flex-col animate-in fade-in-0 slide-in-from-right-4 duration-200',
        edge
          ? 'h-full border-l border-border/40 px-3 py-3'
          : 'sticky top-4 max-h-[calc(100vh-6rem)] self-start border-l border-border/60 pl-4',
      )}
    >
      <ResizeEdge label={label} width={panelWidth.width} onWidth={panelWidth.set} />
      {body}
    </aside>
  );
}

/** Which sections a person folded away, per panel and device. */
function useFolded(label: string, sections: SidePanelSection[]) {
  const key = `side-panel-folded:${label}`;
  const [folded, setFolded] = useState<Record<string, boolean>>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(key) ?? 'null');
      if (raw && typeof raw === 'object') return raw;
    } catch {
      // Blocked storage: every section starts as the page drew it.
    }
    return {};
  });
  const isFolded = (sec: SidePanelSection) => folded[sec.id] ?? !!sec.collapsed;
  const set = (id: string, value: boolean) => {
    const next = { ...folded, [id]: value };
    setFolded(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* ignore */ }
  };
  return { isFolded, set };
}

function SectionsBody({
  label,
  title,
  sections,
  ask,
  active,
  onActiveChange,
  open,
  closeButton,
}: {
  label: string;
  title: string;
  sections: SidePanelSection[];
  ask?: ReactNode;
  active: string;
  onActiveChange: (id: string) => void;
  open: boolean;
  closeButton: ReactNode;
}) {
  const folded = useFolded(label, sections);
  const asking = !!ask && active === 'ask';
  const refs = useRef<Record<string, HTMLElement | null>>({});

  // "Where in the process" opens the panel on a section: unfold it and bring
  // it into view. Only when asked — a remembered choice does not scroll.
  const asked = useRef(active);
  useEffect(() => {
    if (!open || asking || active === asked.current) { asked.current = active; return; }
    asked.current = active;
    const sec = sections.find((x) => x.id === active);
    if (!sec) return;
    if (folded.isFolded(sec)) folded.set(sec.id, false);
    requestAnimationFrame(() => refs.current[sec.id]?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, open]);

  return (
    <>
      <div className="flex items-center gap-1.5">
        <p className="min-w-0 flex-1 truncate font-sans text-sm font-medium">{asking ? 'Ask FlowPilot' : title}</p>
        {ask && (
          <button
            type="button"
            onClick={() => onActiveChange(asking ? 'overview' : 'ask')}
            aria-pressed={asking}
            className={cn(
              'flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors',
              asking ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            <Sparkles className="h-3.5 w-3.5" /> Ask
          </button>
        )}
        {closeButton}
      </div>
      <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
        {asking ? (
          ask
        ) : (
          sections.map((sec) => {
            const isFolded = folded.isFolded(sec);
            const bodyId = `side-panel-section-${sec.id}`;
            return (
              <section
                key={sec.id}
                ref={(el) => { refs.current[sec.id] = el; }}
                aria-label={sec.label}
                className="border-t border-border/60 first:border-t-0"
              >
                <button
                  type="button"
                  onClick={() => folded.set(sec.id, !isFolded)}
                  aria-expanded={!isFolded}
                  aria-controls={bodyId}
                  className="group flex w-full items-center gap-1.5 py-2.5 text-left"
                >
                  <ChevronRight
                    className={cn('h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform', !isFolded && 'rotate-90')}
                  />
                  <span className="flex-1 text-[13px] font-medium group-hover:text-foreground">{sec.label}</span>
                  {sec.count != null && sec.count !== '' && (
                    <span className="text-xs tabular-nums text-muted-foreground">{sec.count}</span>
                  )}
                </button>
                {/* Folded, not unmounted: a section's dialogs and listeners
                    (the process's "Create deal") still work. */}
                <div id={bodyId} hidden={isFolded} className="pb-4 pl-5">
                  {sec.content}
                </div>
              </section>
            );
          })
        )}
      </div>
    </>
  );
}
