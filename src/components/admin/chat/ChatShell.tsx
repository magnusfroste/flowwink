import type { ReactNode, DragEvent } from 'react';
import { Activity, PanelRight } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * The frame FlowChat and Flowwork share — one layout, two assistants.
 *
 *   ┌▪┬ sessions ┬──────────── chat column ─────────────┬ panel ───────┐
 *   │▪│ (left)   │ header: icon · title      · actions  │ overview /   │
 *   │▪│          │ body: hero or messages + composer    │ output open  │
 *
 * Sessions on the left, where Claude and ChatGPT keep them, and on the right
 * two panels, as Claude has (2026-12-19): Activity — what happens in the
 * session — and the side panel — its outputs and what it knows (design: flowchat-flowwork-layout,
 * 2026-10-30). Both pages used to build this frame themselves and drifted.
 * The admin menu stays as the person left it: it used to fold to icons on the
 * way in, and switching between a chat and a page made the menu jump
 * (2026-12-12). Whoever wants the room folds it themselves.
 */
export function ChatShell({
  icon,
  title,
  mobileSessions,
  actions,
  sessions,
  aside,
  activityAside,
  panel,
  activity,
  session,
  children,
  onDrop,
}: {
  icon: ReactNode;
  title: string;
  /** The session picker shown in the header on phones (the aside is desktop-only). */
  mobileSessions?: ReactNode;
  actions?: ReactNode;
  /** The chat history, left of the conversation (desktop). */
  sessions?: ReactNode;
  /** Usually <ChatSidePanel …/>: the session's overview and its outputs. */
  aside?: ReactNode;
  /** The Activity panel (what happens in the session), left of the side panel. */
  activityAside?: ReactNode;
  /** The side panel's show/hide button, last in the head as on every surface. */
  panel?: { open: boolean; onToggle: () => void };
  /** The Activity panel's button, before the side panel's (useChatPanels). */
  activity?: { open: boolean; onToggle: () => void };
  /** The session's name as its menu (ChatSessionTitle), after the assistant's name. */
  session?: ReactNode;
  children: ReactNode;
  onDrop?: (e: DragEvent) => void;
}) {
  return (
    // AdminLayout pads its <main> with p-8; the chat runs edge to edge and
    // fills exactly the main's height (100% + the 2×2rem padding taken back).
    <div
      className="-m-8 flex h-[calc(100%+4rem)] min-h-0 bg-background"
      onDragOver={onDrop ? (e) => e.preventDefault() : undefined}
      onDrop={onDrop}
    >
      {sessions}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="border-b border-border/40 px-4 md:px-6 py-2.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-2 shrink-0">
              {icon}
              <span className="text-sm font-medium">{title}</span>
            </div>
            {session && (
              <div className="hidden min-w-0 items-center gap-1 text-[13px] md:flex">
                <span aria-hidden="true" className="text-muted-foreground/60">/</span>
                {session}
              </div>
            )}
            {mobileSessions && <div className="md:hidden">{mobileSessions}</div>}
          </div>
          {/* The actions may wrap on a narrow column; the panel button keeps
              its place, last on the first line, as on every surface. */}
          <div className="flex min-w-0 items-center gap-1.5">
            {actions && <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">{actions}</div>}
            {(panel || activity) && <span aria-hidden="true" className="mx-0.5 h-5 w-px shrink-0 bg-border" />}
            {activity && (
              <button
                type="button"
                onClick={activity.onToggle}
                aria-pressed={activity.open}
                aria-label={activity.open ? 'Hide activity' : 'Show activity'}
                title="Activity — running, steps, changes"
                className={cn(
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground',
                  activity.open && 'bg-muted text-foreground',
                )}
              >
                <Activity className="h-4 w-4" />
              </button>
            )}
            {panel && (
              <>
                <button
                  type="button"
                  onClick={panel.onToggle}
                  aria-pressed={panel.open}
                  aria-label={panel.open ? 'Hide the overview' : 'Show the overview'}
                  title="Overview and outputs"
                  className={cn(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground',
                    panel.open && 'bg-muted text-foreground',
                  )}
                >
                  <PanelRight className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        </div>
        <div className="flex-1 flex flex-col min-h-0">{children}</div>
      </div>
      {activityAside}
      {aside}
    </div>
  );
}

/** The hero of an empty chat: icon, question, line — the composer goes in `children`. */
export function ChatHero({ icon, heading, lead, children }: { icon: ReactNode; heading: string; lead: ReactNode; children: ReactNode }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center px-4 -mt-16 overflow-y-auto">
      <div className="w-full max-w-2xl space-y-8 text-center">
        <div className="space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 ring-1 ring-primary/20">
            {icon}
          </div>
          <h1 className="font-serif text-2xl font-bold text-foreground md:text-4xl">{heading}</h1>
          <div className="text-sm text-muted-foreground max-w-md mx-auto">{lead}</div>
        </div>
        {children}
      </div>
    </div>
  );
}

/** The composer's place under a running conversation. */
export function ChatComposerBar({ children }: { children: ReactNode }) {
  return (
    <div className="border-t border-border/40 bg-background/80 backdrop-blur px-4 py-3 shrink-0">
      <div className="max-w-3xl mx-auto w-full">{children}</div>
    </div>
  );
}
