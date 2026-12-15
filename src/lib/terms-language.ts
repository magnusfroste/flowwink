import { baseSubtag, pickLocale } from '@/lib/pick-locale';

/**
 * The published terms as a visitor reading `lang` meets them: first the
 * documents in that language (exact → same language → the site's → any), then
 * the ones in other languages, apart.
 *
 * It was one document per contract_type, so a site with general terms and three
 * product specifications — all "other" — would have shown one of the four
 * (optic, 2026-12-15). Nothing says which two rows are the same document in two
 * languages, and an agreement names the document it refers to, so none is
 * hidden: what is not in the reader's language is set apart instead.
 */
export function splitTermsByLanguage<T extends { language?: string | null }>(
  rows: T[],
  lang: string,
  siteLang: string,
): { inLanguage: T[]; otherLanguages: T[] } {
  const available = [...new Set(rows.map((r) => r.language).filter((l): l is string => !!l))];
  const chosen = available.length ? pickLocale({ available, wanted: lang, fallback: siteLang }) : null;
  if (!chosen) return { inLanguage: rows, otherLanguages: [] };
  const mine = (r: T) => !r.language || baseSubtag(r.language) === baseSubtag(chosen);
  return { inLanguage: rows.filter(mine), otherLanguages: rows.filter((r) => !mine(r)) };
}
