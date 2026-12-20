import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * A wiki page explains a contract template; the template lives in Contracts. The
 * two must not become two copies of the same wording, so the wiki points at the
 * template with an ordinary link and the Contracts page opens it on arrival:
 * /admin/contracts/templates/<id> (2026-12-20: each template is a record; the
 * older ?template=<id>, &edit=1 for the editor, leads there). The template
 * offers "Copy link" so the author never types an id. The wiki itself
 * is unchanged — its markdown renderer already turns /admin/... hrefs into
 * in-app navigation.
 */

const root = join(__dirname, '../../..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');

describe('a contract template can be opened from a link', () => {
  const page = read('src/pages/admin/ContractTemplatesPage.tsx');

  it('each template has its own address', () => {
    expect(read('src/App.tsx')).toContain('{ path: "/admin/contracts/templates/:id", element: <ContractTemplatesPage /> }');
    expect(page).toMatch(/useParams<\{ id\?: string \}>\(\)/);
  });

  it('the old link ?template=<id> leads to that address (&edit=1 to the editor), and is consumed', () => {
    expect(page).toMatch(/searchParams\.get\('template'\)/);
    expect(page).toMatch(/searchParams\.get\('edit'\) === '1'/);
    expect(page).toMatch(/next\.delete\('template'\)/);
    expect(page).toMatch(/navigate\(`\/admin\/contracts\/templates\/\$\{linked\}/);
    expect(page).toMatch(/no longer exists/);
  });

  it('every template offers Copy link, in its name menu and under Share, to its own address', () => {
    expect(page).toMatch(/\/admin\/contracts\/templates\/\$\{t\.id\}/);
    expect((page.match(/copyTemplateLink\(current\)/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });

  it('the product page links to the template itself, not to the list', () => {
    expect(read('src/pages/admin/ProductRecordPage.tsx')).toContain('to={`/admin/contracts/templates/${d.id}`}');
  });

  it('the wiki renders an in-app href as navigation, so the link needs nothing new in the wiki module', () => {
    const md = read('src/components/admin/wiki/WikiMarkdown.tsx');
    expect(md).toMatch(/href\?\.startsWith\('\/'\)[\s\S]*<Link to=\{href\}>/);
  });
});
