/**
 * Wiki tags — the filter the page list and the search read.
 *
 * The rule lives in the database (wiki_pages_collect_tags: normalise the
 * field, collect every #tag written in the body). This file mirrors the two
 * pieces the browser needs before a round trip: which tags a body carries
 * (so the editor can show them as "written in the page", not removable), and
 * how the page list is ordered and narrowed. The guard wiki-tags-group-not-tree
 * keeps the inline-tag rule here and in SQL agreeing on the same fixtures.
 */

/** A #tag after a line start, whitespace or "(" — a heading ("# Title") has a space, an anchor (page.html#x) has none. */
const INLINE_TAG_RE = /(?:^|[\s(])#(\p{L}[\p{L}\p{N}_-]*)/gu;
const COLOUR_CODE_RE = /^[0-9a-f]{3}(?:[0-9a-f]{3})?$/i;

export function inlineTags(content: string): string[] {
  const found = new Set<string>();
  for (const m of (content ?? '').matchAll(INLINE_TAG_RE)) {
    const tag = m[1].toLowerCase();
    if (!COLOUR_CODE_RE.test(tag)) found.add(tag);
  }
  return [...found].sort();
}

export function normalizeTag(raw: string): string {
  return raw.trim().replace(/^#+/, '').toLowerCase().slice(0, 40);
}

/** all_tags is what the page bears (field ∪ #tags in the body) — the database computes it. */
export type TaggedPage = { slug: string; title: string; all_tags: string[]; updated_at: string };

/**
 * The page list: every page ONCE, by title, narrowed to one tag when asked.
 *
 * Until 2026-12-12 the column was grouped by tag, and a page with three tags
 * stood in it three times — optic's 90 pages made ~190 rows (Magnus: "taggarna,
 * metadata … blir lite distraktion"). A label is a filter, not a place: the
 * page appears once and the tag narrows the list. Titles sort as the reader's
 * language sorts them (å, ä, ö after z in Swedish).
 */
export function pagesByTitle<P extends TaggedPage>(pages: P[], only?: string | null): P[] {
  return pages
    .filter((p) => !only || (p.all_tags ?? []).includes(only))
    .sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base', numeric: true }));
}

/** The pages touched last — what most visits come back to. */
export function recentPages<P extends TaggedPage>(pages: P[], count = 5): P[] {
  return [...pages].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, count);
}

/** Every tag in use, most used first — what the picker offers before inventing a new one. */
export function tagsInUse(pages: TaggedPage[]): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const p of pages) for (const t of p.all_tags ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/**
 * One search field, two kinds of words: `tag:<name>` narrows to a label (as
 * many as typed), everything else is the text to find. "tag:sälj rabatt" is
 * the pages labelled sälj that mention rabatt.
 */
export function parseWikiQuery(raw: string): { text: string; tags: string[] } {
  const tags: string[] = [];
  const words: string[] = [];
  for (const w of (raw ?? '').split(/\s+/).filter(Boolean)) {
    const m = /^tag:(.+)$/i.exec(w);
    if (m) {
      const t = normalizeTag(m[1]);
      if (t && !tags.includes(t)) tags.push(t);
    } else {
      words.push(w);
    }
  }
  return { text: words.join(' '), tags };
}
