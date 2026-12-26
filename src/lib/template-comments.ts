/**
 * Notes in a contract template (2026-12-27): `{{!-- … --}}`, on a line of its own
 * or inside one, over as many lines as it needs. A note is the template's — the
 * agreement, its documents and the public terms page never carry it.
 *
 * The SQL twin is `_strip_template_comments`, and every server reader of a
 * template's text asks it. The two must agree: a note on lines of its own takes
 * those lines with it (a note between two table rows keeps the table whole),
 * a note inside a line takes only itself, and a note that is never closed is
 * left as written.
 */

export const NOTE_OPEN = '{{!--';
export const NOTE_CLOSE = '--}}';

interface NoteSpan {
  /** first character of the note */
  start: number;
  /** first character after the note */
  end: number;
  /** the start of its first line, when the note stands on lines of its own */
  lineStart: number;
  /** the character after its last line's newline, when it stands on lines of its own */
  lineEnd: number;
  ownLines: boolean;
  text: string;
}

function notes(body: string): NoteSpan[] {
  const out: NoteSpan[] = [];
  let from = 0;
  for (;;) {
    const start = body.indexOf(NOTE_OPEN, from);
    if (start < 0) break;
    const close = body.indexOf(NOTE_CLOSE, start + NOTE_OPEN.length);
    if (close < 0) break; // never closed: left as written
    const end = close + NOTE_CLOSE.length;
    let ls = start;
    while (ls > 0 && (body[ls - 1] === ' ' || body[ls - 1] === '\t')) ls--;
    let le = end;
    while (le < body.length && (body[le] === ' ' || body[le] === '\t' || body[le] === '\r')) le++;
    const ownLines = (ls === 0 || body[ls - 1] === '\n') && (le >= body.length || body[le] === '\n');
    out.push({
      start,
      end,
      lineStart: ls,
      lineEnd: Math.min(le + 1, body.length),
      ownLines,
      text: body.slice(start + NOTE_OPEN.length, close).trim(),
    });
    from = end;
  }
  return out;
}

/** The text without its notes — what every reader of the template reads. */
export function stripTemplateComments(body: string): string {
  const text = body ?? '';
  let out = '';
  let at = 0;
  for (const n of notes(text)) {
    out += n.ownLines ? text.slice(at, n.lineStart) : text.slice(at, n.start);
    at = n.ownLines ? n.lineEnd : n.end;
  }
  return out + text.slice(at);
}

/** True when the text opens a note it never closes. */
export function hasUnclosedNote(body: string): boolean {
  return stripTemplateComments(body).includes(NOTE_OPEN);
}

/** The marker a preview's code span starts with: the renderer draws it as a note. */
export const NOTE_MARK = '\u2063note\u2063';

/**
 * For the template's own page: each note becomes an inline code span that
 * starts with NOTE_MARK, which the page draws as a dimmed note. Every newline
 * stays where it was, so a double-click still lands on its source line; an
 * empty line inside a note gets a no-break space so the note stays one span.
 */
export function notesForPreview(body: string): string {
  const text = body ?? '';
  let out = '';
  let at = 0;
  for (const n of notes(text)) {
    const inner = text.slice(n.start + NOTE_OPEN.length, n.end - NOTE_CLOSE.length);
    const runs = inner.match(/`+/g) ?? [];
    const fence = '`'.repeat(Math.max(0, ...runs.map((r) => r.length)) + 1);
    const kept = inner.replace(/\n[ \t]*(?=\n)/g, '\n\u00a0');
    out += text.slice(at, n.start) + `${fence} ${NOTE_MARK}${kept} ${fence}`;
    at = n.end;
  }
  return out + text.slice(at);
}

/** The note's own words, when a code span is one of the preview's notes. */
export function noteText(code: string): string | null {
  const s = code.trim();
  if (!s.startsWith(NOTE_MARK)) return null;
  return s.slice(NOTE_MARK.length).replace(/\u00a0/g, '').replace(/\s+/g, ' ').trim();
}
