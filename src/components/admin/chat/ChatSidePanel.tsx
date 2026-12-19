import { useEffect, type ReactNode } from 'react';
import { SidePanel } from '@/components/admin/side-panel/SidePanel';

export interface PanelSection {
  id: string;
  title: string;
  /** Shown beside the title (e.g. "72%", "3 cited"). */
  meta?: ReactNode;
  /** false = folded until the person opens it. */
  defaultOpen?: boolean;
  /** Hidden when there is nothing to show (no outputs yet, nothing staged). */
  hidden?: boolean;
  content: ReactNode;
}

/**
 * The right side of a chat — an overview of THIS session, in stacked
 * sections that fold: Context, Sources, Outputs, Changes, Running. When an
 * output is opened (a document, a post) it takes the whole panel — the
 * artifact — with a way back to the overview.
 *
 * It is the platform's side panel (`SidePanel`, sections + focus), the one a
 * contact has (2026-12-14): shown or hidden with the button in the chat's
 * head, folded sections remembered, open by default where it docks, a sheet
 * on a phone or a narrow window. Before, the chats had a panel of their own
 * that could not be closed and vanished below 768 px, so a document written
 * on a phone could not be seen at all.
 *
 * Sessions are not here: they are the chat's history and live on the LEFT.
 */
export function ChatSidePanel({
  label,
  title = 'Overview',
  sections,
  focus,
  onCloseFocus,
  open,
  onOpenChange,
}: {
  /** Which chat's panel ("FlowChat"): names it for screen readers and keeps its folds apart. */
  label: string;
  /** The panel's heading: "Overview" (the side panel) or "Activity". */
  title?: string;
  sections: PanelSection[];
  /** An opened output — fills the panel. */
  focus?: { title: string; content: ReactNode } | null;
  onCloseFocus?: () => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  // What the chat just made opens beside it, as Claude's artifacts do — where
  // the panel docks. On a phone it waits for the card in the conversation or
  // the panel button: a sheet that opens by itself covers the answer.
  const focusKey = focus?.title ?? null;
  useEffect(() => {
    if (focusKey && !open && typeof window !== 'undefined' && window.innerWidth >= 1024) onOpenChange(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey]);

  return (
    <SidePanel
      label={`${label} panel`}
      title={title}
      edge
      focus={focus}
      onCloseFocus={onCloseFocus}
      sections={sections.map((s) => ({
        id: s.id,
        label: s.title,
        count: s.meta,
        hidden: s.hidden,
        collapsed: s.defaultOpen === false,
        content: <div className="text-xs">{s.content}</div>,
      }))}
      active="overview"
      onActiveChange={() => {}}
      open={open}
      onOpenChange={onOpenChange}
    />
  );
}
