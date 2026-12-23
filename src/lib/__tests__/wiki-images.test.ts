import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { altFromFileName, wikiImageMarkdown, wikiImageName, WIKI_IMAGE_PREFIX } from '@/lib/wiki-images';
import { preprocess, outgoingWikiLinks } from '@/lib/wiki-links';

const read = (p: string) => readFileSync(p, 'utf8');

describe('a wiki picture is plain markdown with a path that never expires', () => {
  it('the path names a file in the private bucket, nothing else', () => {
    expect(wikiImageName(`${WIKI_IMAGE_PREFIX}3f2a.webp`)).toBe('3f2a.webp');
    expect(wikiImageName('https://example.com/a.png')).toBeNull();
    expect(wikiImageName(`${WIKI_IMAGE_PREFIX}../secret`)).toBeNull();
    expect(wikiImageName(`${WIKI_IMAGE_PREFIX}a/b.png`)).toBeNull();
  });

  it('the line is a markdown image, and the wiki reads no page link in it', () => {
    const md = wikiImageMarkdown('3f2a.webp', altFromFileName('SkärmBild [1].png'));
    expect(md).toBe('![SkärmBild 1](/admin/wiki-files/3f2a.webp)');
    expect(preprocess(md)).toBe(md);
    expect(outgoingWikiLinks(`Text\n\n${md}`)).toEqual([]);
  });

  it('the editor, the renderer and the agent write the same path', () => {
    expect(read('supabase/functions/_shared/execute/core.ts')).toContain(`const path = \`${WIKI_IMAGE_PREFIX}\${name}\`;`);
    expect(read('supabase/functions/_shared/execute/core.ts')).toMatch(/storage\.from\('wiki-images'\)\.upload/);
    expect(read('src/components/admin/wiki/WikiMarkdown.tsx')).toMatch(/img: \(\{ node: _node, \.\.\.rest \}\) => <WikiImage/);
    expect(read('src/components/admin/wiki/WikiSourceEditor.tsx')).toMatch(/onPaste=/);
    expect(read('src/components/admin/wiki/WikiSourceEditor.tsx')).toMatch(/onDrop=/);
  });

  it('the bucket is private and only staff read it', () => {
    const f = readdirSync('supabase/migrations').filter((m) => m.includes('wikins-bilder-kraver-inloggning'));
    expect(f).toHaveLength(1);
    const sql = read(`supabase/migrations/${f[0]}`);
    expect(sql).toMatch(/VALUES \('wiki-images', 'wiki-images', false,/);
    expect(sql).toMatch(/FOR SELECT TO authenticated\s+USING \(bucket_id = 'wiki-images'::text AND public\.is_staff\(auth\.uid\(\)\)\)/);
    expect(sql).not.toMatch(/TO (anon|public)\b/);
    // Never the public media library for the wiki.
    expect(read('src/lib/wiki-images.ts')).not.toMatch(/cms-images|getPublicUrl/);
  });

  it('the wiki and its pictures are read by the role matrix, never by any signed-in account', () => {
    const f = readdirSync('supabase/migrations').filter((m) => m.includes('wikin-ar-personalens'));
    expect(f).toHaveLength(1);
    const sql = read(`supabase/migrations/${f[0]}`);
    expect(sql).toMatch(/"wiki-images readers read"[\s\S]*can_view_module\(auth\.uid\(\), 'wiki'\)/);
    expect(sql).toMatch(/"wiki-images writers upload"[\s\S]*can_access_module\(auth\.uid\(\), 'wiki'\)/);
    expect(sql).toMatch(/"Wiki readable by authenticated"[\s\S]*can_view_module\(auth\.uid\(\), 'wiki'\) AND visibility = 'internal'/);
    expect(sql).toMatch(/"Wiki insert by authenticated"[\s\S]*can_access_module\(auth\.uid\(\), 'wiki'\)/);
    const code = sql.replace(/--.*$/gm, '');
    expect(code).not.toMatch(/WITH CHECK \(true\)|auth\.uid\(\) IS NOT NULL/);
    expect(sql).toMatch(/REVOKE EXECUTE ON FUNCTION public\.manage_wiki_hierarchy FROM PUBLIC, anon, authenticated/);
  });
});
