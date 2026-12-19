import { useEffect } from 'react';
import { useSidePanelState } from '@/hooks/useSidePanelState';

/** Below this width a chat shows one of its two panels at a time (sessions list, chat, panel). */
export const CHAT_BOTH_FIT = 1600;

const narrow = () => typeof window !== 'undefined' && window.innerWidth < CHAT_BOTH_FIT;

/**
 * A chat's two panels, as Claude has them and a contact has them
 * (2026-12-19): **Activity** — what happens in this session (running,
 * the last turn's steps, changes waiting for approval), open where it docks —
 * and the **side panel** — what the session made and knows (outputs, context,
 * sources), closed until asked for or until the chat makes something.
 * Below CHAT_BOTH_FIT opening one closes the other.
 */
export function useChatPanels(chat: 'flowchat' | 'flowwork') {
  const activity = useSidePanelState(`${chat}-activity`, 'activity', true);
  const panel = useSidePanelState(chat, 'overview', false);

  // Both remembered open, then the window shrank: keep Activity.
  useEffect(() => {
    if (activity.open && panel.open && narrow()) panel.setOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setActivityOpen = (open: boolean) => {
    if (open && panel.open && narrow()) panel.setOpen(false);
    activity.setOpen(open);
  };
  const setPanelOpen = (open: boolean) => {
    if (open && activity.open && narrow()) activity.setOpen(false);
    panel.setOpen(open);
  };

  return {
    activity: { open: activity.open, onToggle: () => setActivityOpen(!activity.open), setOpen: setActivityOpen },
    panel: { open: panel.open, onToggle: () => setPanelOpen(!panel.open), setOpen: setPanelOpen },
  };
}
