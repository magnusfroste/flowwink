/**
 * What went wrong, as a person reads it (2026-12-24). Hundreds of toasts show
 * `error.message` as it came from the database or the network — "new row
 * violates row-level security policy for table \"invoices\"", "duplicate key
 * value violates unique constraint …", "Failed to fetch". The toast layer runs
 * every error text through here (src/components/ui/sonner.tsx,
 * src/hooks/use-toast.ts), so no call site needs to change. A text that is
 * not a known machine message is returned unchanged — a handler's own words
 * ("Pick a date first") stay as written.
 */
const words = (s: string) => s.replace(/_/g, ' ');

const RULES: Array<[RegExp, (m: RegExpMatchArray) => string]> = [
  [/row-level security|permission denied for|insufficient_privilege|\b42501\b/i,
    () => "You don't have permission to do this. An admin can give your role access under Role permissions."],
  [/duplicate key value violates unique constraint|\b23505\b/i,
    () => 'That already exists — something with the same name or number is already saved.'],
  [/violates foreign key constraint .*(?:still referenced|is referenced)|update or delete on table .* violates foreign key/i,
    () => "It can't be removed while something else still uses it."],
  [/violates foreign key constraint|\b23503\b/i,
    () => 'It points at something that no longer exists. Reload the page and try again.'],
  [/null value in column "([^"]+)"/i,
    (m) => `A required field is empty: ${words(m[1])}.`],
  [/violates not-null constraint|\b23502\b/i,
    () => 'A required field is empty.'],
  [/violates check constraint|\b23514\b/i,
    () => "One of the values isn't allowed. Check the form and try again."],
  [/invalid input syntax for type (uuid|integer|numeric|date|timestamp)/i,
    (m) => (m[1].toLowerCase() === 'uuid' ? 'Something it refers to could not be found.' : 'One of the values is in the wrong format.')],
  [/JWT expired|invalid JWT|refresh token|not authenticated|Auth session missing/i,
    () => 'Your session has expired. Sign in again.'],
  [/Failed to fetch|NetworkError|Network request failed|Load failed|ERR_NETWORK/i,
    () => "Couldn't reach the server. Check your connection and try again."],
  [/PGRST202|Could not find the function|schema cache/i,
    () => "This action isn't available on this site yet — it may need the latest update."],
  [/statement timeout|canceling statement due to|\b57014\b/i,
    () => 'That took too long and was stopped. Try again, or with less at once.'],
  [/Edge Function returned a non-2xx status code|FunctionsHttpError/i,
    () => 'The server could not finish that. Try again in a moment.'],
];

/**
 * "Delete failed: new row violates …" keeps the caller's own words before the
 * colon — "Delete failed: You don't have permission …" — so a person still
 * knows WHAT failed. A machine prefix ("TypeError: ", "Error: ") is dropped.
 */
function callerPrefix(text: string, at: number): string {
  const before = text.slice(0, at);
  const colon = before.lastIndexOf(': ');
  if (colon <= 0) return '';
  const keep = before.slice(0, colon + 2);
  if (keep.length > 80 || /\b\w*Error\b|[{}"`]|PGRST|\b\d{5}\b/.test(keep)) return '';
  return keep;
}

export function errorInWords(text: string): string {
  for (const [re, say] of RULES) {
    const m = text.match(re);
    if (m) return `${callerPrefix(text, m.index ?? 0)}${say(m)}`;
  }
  return text;
}

/** For a toast's title or description: strings are translated, anything else passes. */
export function toastTextInWords<T>(value: T): T {
  return (typeof value === 'string' ? errorInWords(value) : value) as T;
}
