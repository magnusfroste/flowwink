import { liveFormat } from '@/lib/live-format';
import { DEFAULT_DOCUMENT_PAGE, printPageCss, type DocumentPage } from '@/lib/document-page';

/**
 * Läskopia: the customer's lawyers get THE TEMPLATE, stamped as such. The
 * print window copies the page's already-rendered text — one renderer, zero
 * chance the exported copy differs from what the screen shows.
 */
export function printTemplate(t: { name: string; updated_at: string }, page: DocumentPage = DEFAULT_DOCUMENT_PAGE) {
  const body = document.querySelector('[data-template-body]')?.innerHTML ?? '';
  const w = window.open('', '_blank', 'noopener,width=800,height=1000');
  if (!w) return;
  w.document.write(`<!doctype html><html><head><meta charset="utf-8">
    <title>${t.name} — läskopia</title>
    <style>
      ${printPageCss(page)}
      [data-template-note] { color: #666; font-style: italic; font-size: 0.85em; }
      body { font-family: Georgia, 'Times New Roman', serif; margin: 0; padding: 0; color: #111; line-height: 1.55; }
      @media screen { body { max-width: 44rem; margin: 2rem auto; padding: 0 1.5rem; } }
      .stamp { border: 2px solid #111; padding: .6rem 1rem; font-family: system-ui, sans-serif; font-size: .8rem; font-weight: 600; letter-spacing: .03em; margin-bottom: 2rem; }
      .meta { font-family: system-ui, sans-serif; font-size: .75rem; color: #555; margin-top: 2.5rem; border-top: 1px solid #ccc; padding-top: .75rem; }
      h1 { font-size: 1.5rem; } h2 { font-size: 1.2rem; margin-top: 1.8em; } h3 { font-size: 1.05rem; }
      table { border-collapse: collapse; width: 100%; font-size: .85em; }
      th, td { border: 1px solid #bbb; padding: .35rem .5rem; text-align: left; }
      blockquote { border-left: 3px solid #999; margin-left: 0; padding-left: 1rem; color: #444; }
      code { background: #eee; padding: 0 .25em; }
    </style></head><body>
    <div class="stamp">TEMPLATE / READING COPY — THIS IS NOT AN AGREEMENT<br>
      <span style="font-weight:400">Placeholders like {{…}} and [BRACKETS] are filled in only when an agreement is drawn up from the template.</span>
    </div>
    ${body}
    <div class="meta">
      ${t.name} — last updated ${liveFormat().formatDateTime(t.updated_at, { hour: undefined, minute: undefined })} —
      reading copy rendered ${liveFormat().formatDateTime(new Date())} from the platform's live template.
    </div>
    </body></html>`);
  w.document.close();
  w.onload = () => w.print();
}
