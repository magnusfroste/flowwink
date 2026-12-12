/**
 * How a wiki body links to other pages — `[[Slug]]` and bare `CamelCase` —
 * read once, for the renderer (WikiMarkdown) and for the Links tab alike.
 */

const WIKI_LINK_RE = /\[\[([A-Z][A-Za-z0-9]*)\]\]/g;
const CAMEL_RE = /\b([A-Z][a-z]+(?:[A-Z][a-zA-Z0-9]*)+)\b/g;

/**
 * Pre-process markdown: convert `[[Slug]]` and bare `CamelCase` words to
 * standard markdown links pointing at /admin/wiki/<slug>. We then let
 * react-markdown render them and intercept <a> to use react-router <Link>
 * + apply a "missing page" style.
 */
export function preprocess(md: string): string {
  // 1) [[Slug]] → [Slug](/admin/wiki/Slug)
  // Relative paths, NOT a custom `wiki:` scheme: react-markdown's URL
  // sanitizer strips unknown protocols, which emptied every href and dropped
  // all wiki links into the external target=_blank branch (Magnus-fynd
  // 2026-08-19: internal links opened a new blank tab instead of navigating).
  const out = md.replace(WIKI_LINK_RE, (_m, slug) => `[${slug}](/admin/wiki/${slug})`);

  // 2) Bare CamelCase. Skip inside code spans / fences / existing links.
  // Naive but workable: process line-by-line, leave fenced/inline code alone.
  const lines = out.split('\n');
  let inFence = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    // Tokenize on inline code + existing links so we don't munge them.
    const parts: string[] = [];
    const re = /(`[^`]*`|\[[^\]]*\]\([^)]*\))/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(line)) !== null) {
      parts.push(line.slice(last, m.index).replace(CAMEL_RE, (w) => `[${w}](/admin/wiki/${w})`));
      parts.push(m[0]);
      last = m.index + m[0].length;
    }
    parts.push(line.slice(last).replace(CAMEL_RE, (w) => `[${w}](/admin/wiki/${w})`));
    lines[i] = parts.join('');
  }
  return lines.join('\n');
}

/** The pages a body links to — the same reading the renderer makes, so the Links tab never disagrees with the text. */
export function outgoingWikiLinks(md: string): string[] {
  const found = new Set<string>();
  for (const m of preprocess(md || '').matchAll(/\]\(\/admin\/wiki\/([A-Za-z0-9]+)\)/g)) found.add(m[1]);
  return [...found];
}
