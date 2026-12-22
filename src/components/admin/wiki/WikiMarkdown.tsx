import type React from 'react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { Components } from 'react-markdown';
import { cn } from '@/lib/utils';
import { preprocess } from '@/lib/wiki-links';
import { rehypeSourceLines } from '@/lib/source-lines';
import { signedWikiImageUrl, wikiImageName } from '@/lib/wiki-images';

interface Props {
  /** Markdown body. WikiWords auto-link. */
  content: string;
  /** Slugs that exist — used to color "missing" links red. */
  knownSlugs: Set<string>;
  /** slug → page title. Link text shows the real title instead of the raw
   *  PascalCase slug ("DennaSidaFungerar" read as one word — Magnus-fynd). */
  titles?: Map<string, string>;
  /** Extra classes on the prose wrapper — the reading view sets its own size. */
  className?: string;
}

/** "DennaSidaFungerar" → "Denna Sida Fungerar" — fallback when no title known. */
function humanizeSlug(slug: string): string {
  return slug.replace(/([a-z0-9])([A-Z])/g, '$1 $2');
}

/**
 * A picture in the wiki's own private bucket is written as a fixed path; the
 * reader's session swaps it for a short-lived URL when the page is drawn. Every
 * other picture (an https address) is drawn as it stands.
 */
function WikiImage({ src, alt, ...rest }: React.ImgHTMLAttributes<HTMLImageElement>) {
  const name = wikiImageName(typeof src === 'string' ? src : null);
  const [signed, setSigned] = useState<string | null | undefined>(name ? undefined : null);
  useEffect(() => {
    if (!name) return;
    let live = true;
    void signedWikiImageUrl(name).then((url) => { if (live) setSigned(url); });
    return () => { live = false; };
  }, [name]);
  if (!name) return <img src={src} alt={alt ?? ''} loading="lazy" {...rest} />;
  if (signed === undefined) {
    return <span className="block h-40 w-full animate-pulse rounded-md bg-muted" aria-label={alt || 'Image'} />;
  }
  if (signed === null) {
    return <span className="block rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">Image not available: {alt}</span>;
  }
  return <img src={signed} alt={alt ?? ''} loading="lazy" {...rest} />;
}

export function WikiMarkdown({ content, knownSlugs, titles, className }: Props) {
  const processed = preprocess(content || '_This page is empty — double-click to start writing._');

  const headingId = (children: React.ReactNode) =>
    String(children)
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-');

  const components: Components = {
    img: ({ node: _node, ...rest }) => <WikiImage {...rest} />,
    // Pass the rest through: it carries data-source-line (rehypeSourceLines).
    h2: ({ children, node: _node, ...rest }) => <h2 {...rest} id={headingId(children)}>{children}</h2>,
    h3: ({ children, node: _node, ...rest }) => <h3 {...rest} id={headingId(children)}>{children}</h3>,

    a: ({ href, children, ...rest }) => {
      if (href?.startsWith('/admin/wiki/')) {
        const slug = href.slice('/admin/wiki/'.length);
        const exists = knownSlugs.has(slug);
        // Auto-generated link text is the raw slug — swap it for the page's
        // real title (or a spaced fallback). Hand-written [text](wiki:Slug)
        // keeps its text: only replace when the text IS the slug.
        const label = String(children) === slug
          ? (titles?.get(slug) ?? humanizeSlug(slug))
          : children;
        return (
          <Link
            to={`/admin/wiki/${slug}`}
            className={
              exists
                ? 'text-primary underline-offset-2 hover:underline'
                : 'text-destructive underline decoration-dotted hover:no-underline'
            }
            title={exists ? `Open ${slug}` : `Create ${slug}`}
          >
            {label}
          </Link>
        );
      }
      // Any other in-app path navigates in place — a new tab on an internal
      // link is never what an index page wants. Only true externals pop out.
      if (href?.startsWith('/')) {
        return <Link to={href}>{children}</Link>;
      }
      return (
        <a href={href} target="_blank" rel="noopener noreferrer" {...rest}>
          {children}
        </a>
      );
    },
  };

  return (
    // Quieter heading scale than prose's (h2 1.5em, h1 2.25em): Swedish
    // compounds wrapped nearly every heading in a 720 px column. text-balance
    // makes the ones that still wrap break evenly (Magnus 2026-12-13).
    <div className={cn(
      'prose prose-neutral dark:prose-invert max-w-none prose-headings:scroll-mt-20',
      'prose-headings:text-balance prose-headings:break-words prose-h1:text-[1.6em] prose-h2:text-[1.3em] prose-h3:text-[1.1em]',
      className,
    )}>
      {/* data-source-line on every block: switching to the source lands on the
          same paragraph (WikiPage), because preprocess keeps line numbers. */}
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeSourceLines]} components={components}>
        {processed}
      </ReactMarkdown>
    </div>
  );
}
