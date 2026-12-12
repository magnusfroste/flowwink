/**
 * How wide the admin menu is, and the person's own choice of it.
 *
 * shadcn's default is 16rem (256 px), sized for long labels; ours are short
 * (the longest, "Visitor Intelligence", is ~140 px of text), so the default
 * is 14rem (224 px) — about where Linear and Notion sit. The person may drag
 * the menu's edge between MIN and MAX; the choice lives in this browser
 * (a convenience, not a setting), and double-clicking the edge goes back to
 * the default (2026-12-12).
 */
export const SIDEBAR_DEFAULT_PX = 224;
export const SIDEBAR_MIN_PX = 208;
export const SIDEBAR_MAX_PX = 320;
/** One arrow-key press on the focused edge. */
export const SIDEBAR_STEP_PX = 16;
export const SIDEBAR_WIDTH_KEY = 'flowwink:sidebar-width';

export function clampSidebarWidth(px: number): number {
  if (!Number.isFinite(px)) return SIDEBAR_DEFAULT_PX;
  return Math.round(Math.min(SIDEBAR_MAX_PX, Math.max(SIDEBAR_MIN_PX, px)));
}

/** The width this browser remembers, or the default — never throws. */
export function readSidebarWidth(): number {
  try {
    const raw = localStorage.getItem(SIDEBAR_WIDTH_KEY);
    return raw == null ? SIDEBAR_DEFAULT_PX : clampSidebarWidth(Number(raw));
  } catch {
    return SIDEBAR_DEFAULT_PX;
  }
}

/** Remember a width; the default is remembered as nothing. */
export function saveSidebarWidth(px: number): void {
  try {
    const width = clampSidebarWidth(px);
    if (width === SIDEBAR_DEFAULT_PX) localStorage.removeItem(SIDEBAR_WIDTH_KEY);
    else localStorage.setItem(SIDEBAR_WIDTH_KEY, String(width));
  } catch {
    // Private window or blocked storage: the width holds for this visit only.
  }
}
