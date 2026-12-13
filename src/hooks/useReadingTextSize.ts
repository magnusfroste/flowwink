import { useSyncExternalStore } from 'react';

/**
 * The reader's text size on every content page (Magnus 2026-12-13): "de som
 * vill läsa mycket minskar och den som vill ha texten lite större … väljer
 * själv — default är samma size som ramen runtom".
 *
 * A platform choice, not a page's: ReadingColumn publishes it as
 * --reading-size, and every running text inside one (READING_TEXT) follows —
 * the wiki, its editor, the reports. Headings in the text are em, so they
 * follow too; titles and the frame do not. The column keeps its width, so a
 * smaller size is more per line and more on the screen.
 *
 * Kept per person and device in localStorage, as the list width is. Every
 * reader on the page shares one store, so the menu and the text agree.
 */
export const READING_SIZES = [14, 15, 16, 17, 19] as const;
export const DEFAULT_READING_SIZE = 16;
const KEY = 'reading-text-size';

/** The running text's class: size from the column, the reading line height. */
export const READING_TEXT = 'text-[length:var(--reading-size,16px)] leading-[1.65]';

const listeners = new Set<() => void>();

function read(): number {
  try {
    const v = Number(localStorage.getItem(KEY));
    return (READING_SIZES as readonly number[]).includes(v) ? v : DEFAULT_READING_SIZE;
  } catch {
    return DEFAULT_READING_SIZE;
  }
}

function write(v: number) {
  try {
    if (v === DEFAULT_READING_SIZE) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, String(v));
  } catch { /* private mode: the choice lasts the page */ }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) cb(); };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener('storage', onStorage);
  };
}

export function useReadingTextSize() {
  const size = useSyncExternalStore(subscribe, read, () => DEFAULT_READING_SIZE);
  const i = (READING_SIZES as readonly number[]).indexOf(size);
  return {
    size,
    isDefault: size === DEFAULT_READING_SIZE,
    canSmaller: i > 0,
    canLarger: i < READING_SIZES.length - 1,
    smaller: () => write(READING_SIZES[Math.max(0, i - 1)]),
    larger: () => write(READING_SIZES[Math.min(READING_SIZES.length - 1, i + 1)]),
    reset: () => write(DEFAULT_READING_SIZE),
  };
}
