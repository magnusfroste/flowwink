/**
 * A link's preview — the card Slack, X and LinkedIn draw under a pasted URL:
 * the page's picture, title, description and site name, read from its Open
 * Graph tags (`og:*`), then Twitter's, then the plain <title> and
 * description. Magnus 2026-12-14: "när man klistrar in en länk i River, kan
 * OG visas?"
 *
 * The fetch is the server's, never the browser's: a browser cannot read
 * another site's page (CORS), and a fetch of a URL a person typed goes
 * through the platform's outbound rule (`fetchPublic`: public addresses only,
 * each redirect judged again). The answer is kept on the row, so a post is
 * fetched once, not once per reader.
 */
import { fetchPublic } from './outbound-url.ts';

export interface LinkPreview {
  url: string;
  title: string;
  description?: string;
  image?: string;
  site_name?: string;
}

/** The first http(s) URL in a text, without the punctuation that ends a sentence. */
export function firstUrl(text: string): string | null {
  const m = /https?:\/\/[^\s<>"'`]+/i.exec(text ?? '');
  if (!m) return null;
  return m[0].replace(/[),.;:!?\]}>]+$/, '');
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decode(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (all, n) => ENTITIES[n.toLowerCase()] ?? all)
    .replace(/\s+/g, ' ')
    .trim();
}

/** The attributes of one tag, names lower-cased. */
function attributes(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([a-zA-Z_:.-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(tag))) out[m[1].toLowerCase()] = m[3] ?? m[4] ?? m[5] ?? '';
  return out;
}

function absolute(href: string | undefined, base: string): string | undefined {
  if (!href) return undefined;
  try {
    const u = new URL(decode(href), base);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Reads the preview out of a page's HTML (its <head> is enough). Null when the
 * page names itself nothing — a card with only an address says nothing the
 * link does not.
 */
export function parseLinkPreview(html: string, pageUrl: string): LinkPreview | null {
  const head = html.slice(0, 200_000);
  const meta: Record<string, string> = {};
  for (const tag of head.match(/<meta\b[^>]*>/gi) ?? []) {
    const a = attributes(tag);
    const key = (a.property ?? a.name ?? '').toLowerCase();
    if (key && a.content != null && !(key in meta)) meta[key] = decode(a.content);
  }
  const titleTag = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1];
  const title = meta['og:title'] || meta['twitter:title'] || (titleTag ? decode(titleTag) : '');
  if (!title) return null;
  const description = meta['og:description'] || meta['twitter:description'] || meta['description'] || undefined;
  const image = absolute(meta['og:image:secure_url'] || meta['og:image'] || meta['twitter:image'] || meta['twitter:image:src'], pageUrl);
  let site = meta['og:site_name'] || undefined;
  if (!site) {
    try { site = new URL(pageUrl).hostname.replace(/^www\./, ''); } catch { /* keep none */ }
  }
  return {
    url: meta['og:url'] && absolute(meta['og:url'], pageUrl) ? absolute(meta['og:url'], pageUrl)! : pageUrl,
    title: title.slice(0, 300),
    ...(description ? { description: description.slice(0, 500) } : {}),
    ...(image ? { image } : {}),
    ...(site ? { site_name: site.slice(0, 120) } : {}),
  };
}

/** How much of a page is read: the head lives in the first part. */
const READ_CAP = 512 * 1024;

/**
 * Fetches a page and reads its preview. Null for anything that is not an
 * HTML page that answered (a PDF, a 404, a timeout, an address the outbound
 * rule refuses) — a post without a card is never an error.
 */
export async function fetchLinkPreview(
  url: string,
  fetchImpl: (u: string, init: RequestInit) => Promise<Response> = (u, init) => fetchPublic(u, init),
): Promise<LinkPreview | null> {
  try {
    const res = await fetchImpl(url, {
      headers: {
        // Many sites only answer their Open Graph to a link-preview reader.
        'user-agent': 'Mozilla/5.0 (compatible; FlowWinkLinkPreview/1.0; +https://www.flowwink.com)',
        accept: 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) { await res.body?.cancel().catch(() => {}); return null; }
    if (!/html/i.test(res.headers.get('content-type') ?? '')) { await res.body?.cancel().catch(() => {}); return null; }
    const reader = res.body?.getReader();
    if (!reader) return null;
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (size < READ_CAP) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      size += value.length;
      if (/<\/head>/i.test(new TextDecoder().decode(value))) break;
    }
    await reader.cancel().catch(() => {});
    const bytes = new Uint8Array(size);
    let at = 0;
    for (const c of chunks) { bytes.set(c, at); at += c.length; }
    const html = new TextDecoder().decode(bytes);
    return parseLinkPreview(html, res.url || url);
  } catch {
    return null;
  }
}
