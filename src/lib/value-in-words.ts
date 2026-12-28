/**
 * A stored value as a person reads it (2026-12-28): `true` → "Yes", an array
 * → "a, b", an option object → its label. For values whose meaning is the
 * value itself (a form answer, a table cell, an agent's argument); a code a
 * page has a label table for goes through that table, a status through
 * `codeInWords`.
 */
export function valueInWords(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.map(valueInWords).filter(Boolean).join(', ');
  if (typeof value === 'object') {
    const o = value as Record<string, unknown>;
    for (const k of ['label', 'name', 'title', 'value']) if (o[k] != null && typeof o[k] !== 'object') return String(o[k]);
    return JSON.stringify(value);
  }
  return String(value);
}
