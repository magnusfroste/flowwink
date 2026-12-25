/**
 * Ask before something is gone (2026-12-25). `await confirmAction(question)`
 * opens the site's own dialog — never the browser's grey `confirm()` box,
 * which looks like a system warning, cannot be styled and says "localhost
 * says" above the question — and answers true only when the person pressed
 * the action. The button says what will happen ("Delete", "Remove",
 * "Revoke" …, read from the question's first word unless given), drawn red
 * when it takes something away.
 *
 * One host (`<ConfirmHost />` in components/ui/confirm-dialog, beside the
 * toasters in App.tsx) draws every question; a second question while one is
 * open answers the first `false`.
 */
export interface ConfirmOptions {
  /** The question, e.g. `Delete "Fibre 1000"?` */
  title: string;
  /** What follows from it, e.g. "Every member link stops working." */
  description?: string;
  /** The button's word. Read from the title's first word when left out. */
  confirmLabel?: string;
  /** Drawn red. Read from the label when left out. */
  destructive?: boolean;
  /**
   * The way back. "Cancel" when left out ("Keep it" when the action is itself
   * a cancellation). A page a visitor reads passes its own words, `t(...)`.
   */
  cancelLabel?: string;
}

export interface PendingConfirm extends Required<Omit<ConfirmOptions, "description">> {
  description?: string;
  resolve: (ok: boolean) => void;
}

const TAKES_AWAY = /^(delete|remove|revoke|deactivate|discard|cancel|leave|archive|disconnect|clear|reset)$/i;
const VERBS = /^(delete|remove|revoke|deactivate|discard|cancel|leave|archive|disconnect|clear|reset|send|publish|approve|reject|restore|replace|overwrite|close|merge)$/i;

/**
 * Splits "Delete X? This cannot be undone." into the question and what
 * follows, and reads the action from its first word.
 */
export function confirmOptionsFrom(input: string | ConfirmOptions): Omit<PendingConfirm, "resolve"> {
  const o = typeof input === "string" ? { title: input } : input;
  let title = o.title.trim();
  let description = o.description;
  if (!description) {
    const q = title.indexOf("? ");
    if (q > 0) {
      description = title.slice(q + 2).trim();
      title = title.slice(0, q + 1);
    }
  }
  const first = title.split(/\s+/)[0]?.replace(/[^A-Za-z]/g, "") ?? "";
  const label = o.confirmLabel ?? (VERBS.test(first) ? first[0].toUpperCase() + first.slice(1).toLowerCase() : "Continue");
  return {
    title,
    description,
    confirmLabel: label,
    destructive: o.destructive ?? TAKES_AWAY.test(label),
    cancelLabel: o.cancelLabel ?? (/^cancel\b/i.test(label) ? "Keep it" : "Cancel"),
  };
}

let show: ((p: PendingConfirm) => void) | null = null;

/** The host registers how it draws a question; null when it unmounts. */
export function registerConfirmHost(fn: ((p: PendingConfirm) => void) | null) {
  show = fn;
}

/** Resolves true when the person pressed the action, false otherwise. */
export function confirmAction(input: string | ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    if (!show) {
      // No host mounted (a test, an isolated render): the browser's own box.
      resolve(typeof window !== "undefined" ? window.confirm(typeof input === "string" ? input : input.title) : false);
      return;
    }
    show({ ...confirmOptionsFrom(input), resolve });
  });
}

