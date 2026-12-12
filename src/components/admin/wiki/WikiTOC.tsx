import { useMemo } from 'react';

interface Props {
  content: string;
}

interface Heading {
  id: string;
  text: string;
  level: number;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

/** Extract h2/h3 headings from markdown for an on-page outline. */
export function extractHeadings(md: string): Heading[] {
  const out: Heading[] = [];
  let inFence = false;
  for (const line of (md || '').split('\n')) {
    if (line.trim().startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = /^(#{2,3})\s+(.+?)\s*$/.exec(line);
    if (m) out.push({ level: m[1].length, text: m[2], id: slugify(m[2]) });
  }
  return out;
}

/**
 * The page's outline — the Outline tab of the side panel. It used to stand in
 * a fixed quarter of the page on every wide screen; now it is there when the
 * reader asks for it (Magnus 2026-12-12: "dispositionen till höger ska vara
 * optional").
 */
export function WikiTOC({ content }: Props) {
  const headings = useMemo(() => extractHeadings(content), [content]);
  if (headings.length === 0) {
    return <p className="px-2 text-[13px] text-muted-foreground">This page has no sections. Headings (## and ###) appear here.</p>;
  }

  return (
    <nav aria-label="On this page">
      <ul className="space-y-0.5">
        {headings.map((h) => (
          <li key={h.id}>
            <a
              href={`#${h.id}`}
              className={`block truncate rounded-md py-1.5 pr-2 text-[13px] text-foreground/80 hover:bg-muted hover:text-foreground ${
                h.level === 3 ? 'pl-6' : 'pl-2'
              }`}
            >
              {h.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
