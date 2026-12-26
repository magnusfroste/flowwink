/**
 * A count with its noun, right for one and for many (2026-12-26): "1 deal",
 * "3 deals", "1 category", "2 categories". The admin printed "1 deals",
 * "1 employees", "1 pages" wherever a list held a single row.
 */
const IRREGULAR: Record<string, string> = { person: 'people', child: 'children' };

export function pluralOf(singular: string): string {
  if (IRREGULAR[singular]) return IRREGULAR[singular];
  if (/[^aeiou]y$/.test(singular)) return `${singular.slice(0, -1)}ies`;
  if (/(s|x|ch|sh)$/.test(singular)) return `${singular}es`;
  return `${singular}s`;
}

export function countOf(n: number | null | undefined, singular: string, plural?: string): string {
  const k = Number(n ?? 0);
  return `${k} ${k === 1 ? singular : plural ?? pluralOf(singular)}`;
}
