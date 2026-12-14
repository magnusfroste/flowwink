import { useCallback, useState } from 'react';

/**
 * Open/closed and the chosen tab, remembered per surface and per device — a
 * panel is part of how one screen is arranged, like a column width, not a
 * preference that follows the person (that is profiles.preferences).
 * Closed until opened, unless the surface says its panel is part of the
 * first read (`defaultOpen`).
 */
export function useSidePanelState(surface: string, defaultTab: string, defaultOpen = false) {
  const key = `side-panel:${surface}`;
  const [state, setState] = useState<{ open: boolean; tab: string }>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(key) ?? 'null');
      if (raw && typeof raw.open === 'boolean' && typeof raw.tab === 'string') return raw;
    } catch {
      // Blocked storage: closed is a perfectly good answer.
    }
    // A record whose panel carries its working parts (a contact's tasks and
    // deals) starts open; a document's starts closed.
    // Only where it docks beside the page: on a phone or a narrow window the
    // panel is a sheet, and a sheet that opens by itself covers the record.
    const docks = typeof window !== 'undefined' && window.innerWidth >= 1024;
    return { open: defaultOpen && docks, tab: defaultTab };
  });
  const save = useCallback((next: { open: boolean; tab: string }) => {
    setState(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* ignore */ }
  }, [key]);
  return {
    open: state.open,
    tab: state.tab,
    setOpen: (open: boolean) => save({ ...state, open }),
    toggle: () => save({ ...state, open: !state.open }),
    setTab: (tab: string) => save({ ...state, tab }),
    /** Open the panel on one tab — "Linked from 3 pages" opens Links. */
    show: (tab: string) => save({ open: true, tab }),
  };
}
