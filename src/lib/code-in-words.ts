/**
 * A stored code, as a person reads it (2026-12-24): `in_progress` →
 * "In progress", `pending_approval` → "Pending approval", `high` → "High".
 * For the machine's enum values — status, stage, priority, severity, kind —
 * where the page has no label table of its own. Never for text a person wrote.
 */
export function codeInWords(value: unknown): string {
  if (value === null || value === undefined) return '';
  const s = String(value).replace(/[_-]+/g, ' ').trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}
