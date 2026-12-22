import { supabase } from '@/integrations/supabase/client';
import { convertToWebP } from '@/lib/image-utils';

/**
 * The wiki's pictures (2026-12-22). The wiki is internal; the media library's
 * bucket is public, so a wiki picture lives in its own PRIVATE bucket and the
 * page text carries a fixed path — plain markdown, never a signed URL, so the
 * link in the text never expires:
 *
 *   ![Ritning](/admin/wiki-files/3f2a….webp)
 *
 * When the page is drawn, the reader's own session asks for a short-lived URL
 * (`signedWikiImageUrl`). Outside FlowWink the path opens nothing — the wiki is
 * internal. The executor writes the same path (`manage_wiki_page upload_image`).
 */
export const WIKI_IMAGE_BUCKET = 'wiki-images';
export const WIKI_IMAGE_PREFIX = '/admin/wiki-files/';
const SIGNED_SECONDS = 60 * 60;
const MAX_BYTES = 10 * 1024 * 1024;

export function wikiImageName(src: string | undefined | null): string | null {
  if (!src || !src.startsWith(WIKI_IMAGE_PREFIX)) return null;
  const name = src.slice(WIKI_IMAGE_PREFIX.length);
  return /^[A-Za-z0-9._-]+$/.test(name) ? name : null;
}

/** "Skärmbild 2026-12-22.png" → "Skärmbild 2026-12-22" — the alt text, never brackets. */
export function altFromFileName(name: string): string {
  return name.replace(/\.[A-Za-z0-9]+$/, '').replace(/[[\]]/g, '').trim() || 'Image';
}

export function wikiImageMarkdown(name: string, alt: string): string {
  return `![${alt.replace(/[[\]]/g, '')}](${WIKI_IMAGE_PREFIX}${name})`;
}

/** Upload one picture and answer its markdown. A GIF keeps its frames; everything else becomes WebP. */
export async function uploadWikiImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/') && !/\.hei[cf]$/i.test(file.name)) {
    throw new Error(`${file.name} is not an image`);
  }
  let body: Blob = file;
  let ext = (file.name.split('.').pop() || 'png').toLowerCase();
  let contentType = file.type || 'image/png';
  if (contentType !== 'image/gif') {
    body = await convertToWebP(file);
    ext = 'webp';
    contentType = 'image/webp';
  }
  if (body.size > MAX_BYTES) throw new Error(`${file.name} is larger than 10 MB`);
  const name = `${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(WIKI_IMAGE_BUCKET).upload(name, body, { contentType, upsert: false });
  if (error) throw new Error(error.message);
  return wikiImageMarkdown(name, altFromFileName(file.name));
}

const cache = new Map<string, { url: string; until: number }>();

/** A short-lived URL for the reader, kept until shortly before it runs out. */
export async function signedWikiImageUrl(name: string): Promise<string | null> {
  const hit = cache.get(name);
  if (hit && hit.until > Date.now()) return hit.url;
  const { data, error } = await supabase.storage.from(WIKI_IMAGE_BUCKET).createSignedUrl(name, SIGNED_SECONDS);
  if (error || !data?.signedUrl) return null;
  cache.set(name, { url: data.signedUrl, until: Date.now() + (SIGNED_SECONDS - 300) * 1000 });
  return data.signedUrl;
}
