/**
 * A link in River shows its card (Magnus 2026-12-14). The page's Open Graph
 * tags are read by the platform — never the browser, which cannot read another
 * site (CORS) — through the outbound rule, and kept on the post.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { firstUrl, parseLinkPreview, fetchLinkPreview } from '../../../supabase/functions/_shared/net/link-preview';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8');

describe('the first link in a post', () => {
  it('is found without the punctuation that ends the sentence', () => {
    expect(firstUrl('Läs det här: https://example.com/a?b=1. Bra!')).toBe('https://example.com/a?b=1');
    expect(firstUrl('(se https://example.com/x)')).toBe('https://example.com/x');
    expect(firstUrl('ingen länk här')).toBeNull();
  });
});

describe('reading a page’s card', () => {
  const page = `<!doctype html><html><head>
    <title>Fallback title</title>
    <meta property="og:title" content="Fibre &amp; more">
    <meta name="description" content="Plain description">
    <meta property="og:description" content="The OG description">
    <meta property="og:image" content="/img/card.png">
    <meta property="og:site_name" content="Nordbrygg">
  </head><body>…</body></html>`;

  it('takes Open Graph first, decodes entities and makes the picture absolute', () => {
    expect(parseLinkPreview(page, 'https://www.example.com/post')).toEqual({
      url: 'https://www.example.com/post',
      title: 'Fibre & more',
      description: 'The OG description',
      image: 'https://www.example.com/img/card.png',
      site_name: 'Nordbrygg',
    });
  });

  it('falls back to Twitter’s tags, then <title>, and names the site by its host', () => {
    const p = parseLinkPreview(
      `<head><title>Only a title</title><meta name="twitter:image" content="https://cdn.example.com/x.jpg"></head>`,
      'https://www.example.org/a',
    );
    expect(p).toEqual({ url: 'https://www.example.org/a', title: 'Only a title', image: 'https://cdn.example.com/x.jpg', site_name: 'example.org' });
  });

  it('a page that names itself nothing gives no card, and a script URL is never a picture', () => {
    expect(parseLinkPreview('<head></head>', 'https://example.com')).toBeNull();
    const p = parseLinkPreview(`<head><meta property="og:title" content="T"><meta property="og:image" content="javascript:alert(1)"></head>`, 'https://example.com');
    expect(p?.image).toBeUndefined();
  });
});

describe('fetching it', () => {
  const html = (body: string, type = 'text/html; charset=utf-8', status = 200) =>
    async () => new Response(body, { status, headers: { 'content-type': type } });

  it('reads the card of an HTML page that answered', async () => {
    const p = await fetchLinkPreview('https://example.com/a', html('<head><meta property="og:title" content="Hello"></head>'));
    expect(p?.title).toBe('Hello');
  });

  it('a PDF, a 404 or a refused address is no card, never an error', async () => {
    expect(await fetchLinkPreview('https://example.com/a.pdf', html('%PDF', 'application/pdf'))).toBeNull();
    expect(await fetchLinkPreview('https://example.com/x', html('<title>Not found</title>', 'text/html', 404))).toBeNull();
    expect(await fetchLinkPreview('https://example.com/x', async () => { throw new Error('URL not allowed'); })).toBeNull();
  });

  it('the default fetch is the outbound rule', () => {
    expect(read('supabase/functions/_shared/net/link-preview.ts')).toMatch(/fetchPublic\(u, init\)/);
  });
});

describe('where it is kept and drawn', () => {
  const core = read('supabase/functions/_shared/execute/core.ts');
  const hook = read('src/hooks/useRiver.ts');
  const page = read('src/pages/admin/RiverPage.tsx');

  it('the skill reads the link from the post’s own body, and an agent’s post gets its card on create', () => {
    const skill = core.slice(core.indexOf("skillName === 'preview_river_link'"), core.indexOf("const action = String((args as any).action || 'list');", core.indexOf("skillName === 'preview_river_link'")));
    expect(skill).toMatch(/firstUrl\(String\(\(post as \{ body\?: unknown \}\)\.body/);
    expect(skill).toMatch(/update\(\{ link_preview: preview \}\)/);
    expect(core).toMatch(/const linked = firstUrl\(body\);[\s\S]{0,200}insert\.link_preview = preview/);
  });

  it('the browser asks the platform for the card after a person posts, and both the post and a reply draw it', () => {
    expect(hook).toMatch(/callSkill\('preview_river_link', \{ post_id: data\.id \}\)/);
    expect(page).toMatch(/post\.link_preview && <LinkPreviewCard preview=\{post\.link_preview\} \/>/);
    expect(page).toMatch(/r\.link_preview && <LinkPreviewCard preview=\{r\.link_preview\} compact \/>/);
  });

  it('the column exists', () => {
    expect(read('supabase/migrations/20261214010000_en-lank-i-floden-visar-sitt-kort.sql'))
      .toMatch(/ADD COLUMN IF NOT EXISTS link_preview jsonb/);
  });
});
