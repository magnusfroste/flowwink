import { describe, it, expect } from 'vitest';
import { inlineTags, normalizeTag, pagesByTitle, parseWikiQuery, recentPages, tagsInUse } from '@/lib/wiki-tags';

describe('a #tag written in the page', () => {
  it('is a word after a line start, whitespace or a bracket — not a heading, colour or anchor', () => {
    expect(inlineTags('# Rubriken\n\nfärgen #fff och sida.html#avsnitt\n\n#Sälj #tisdagsmöte-v38 (#möte)'))
      .toEqual(['möte', 'sälj', 'tisdagsmöte-v38']);
    expect(inlineTags('#1a2b3c #123 #_x')).toEqual([]);
    expect(inlineTags('')).toEqual([]);
  });
  it('normalises what a person types', () => {
    expect(normalizeTag('  #Möte ')).toBe('möte');
    expect(normalizeTag('##sälj')).toBe('sälj');
  });
});

describe('the page list', () => {
  const page = (slug: string, all_tags: string[], updated_at: string) => ({ slug, title: slug, all_tags, updated_at });
  const pages = [
    page('v37', ['tisdagsmöte', 'möte'], '2026-09-08'),
    page('v38', ['tisdagsmöte', 'möte', 'sälj'], '2026-09-15'),
    page('v39', ['tisdagsmöte', 'möte'], '2026-09-22'),
    page('Produkt', ['produkt'], '2026-08-21'),
    page('Loose', [], '2026-09-01'),
  ];

  it('every page once, by title — a page with three tags is not three rows', () => {
    const list = pagesByTitle(pages);
    expect(list).toHaveLength(pages.length);
    expect(list.map((p) => p.slug).slice(0, 2)).toEqual(['Loose', 'Produkt']);
    expect(list.filter((p) => p.slug === 'v38')).toHaveLength(1);
  });
  it('numbers sort as numbers, so a series reads in order', () => {
    expect(pagesByTitle([page('v10', [], 'x'), page('v9', [], 'x')]).map((p) => p.slug)).toEqual(['v9', 'v10']);
  });
  it('a tag narrows the list; untagged pages leave it', () => {
    expect(pagesByTitle(pages, 'sälj').map((p) => p.slug)).toEqual(['v38']);
    expect(pagesByTitle(pages, 'möte').map((p) => p.slug)).toEqual(['v37', 'v38', 'v39']);
  });
  it('recent is newest first', () => {
    expect(recentPages(pages, 2).map((p) => p.slug)).toEqual(['v39', 'v38']);
  });
  it('tags in use come most used first', () => {
    expect(tagsInUse(pages).slice(0, 2)).toEqual([{ tag: 'möte', count: 3 }, { tag: 'tisdagsmöte', count: 3 }]);
  });
});

describe('the search field', () => {
  it('reads tag: as a filter and the rest as text', () => {
    expect(parseWikiQuery('tag:Sälj rabatt  tag:#möte nivå')).toEqual({ text: 'rabatt nivå', tags: ['sälj', 'möte'] });
    expect(parseWikiQuery('tag:sälj tag:sälj')).toEqual({ text: '', tags: ['sälj'] });
    expect(parseWikiQuery('')).toEqual({ text: '', tags: [] });
  });
});
