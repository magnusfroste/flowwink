import { forwardRef, useImperativeHandle, useLayoutEffect, useRef } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { uploadWikiImage } from '@/lib/wiki-images';

function imageFiles(list: FileList | null | undefined): File[] {
  return Array.from(list ?? []).filter((f) => f.type.startsWith('image/') || /\.hei[cf]$/i.test(f.name));
}

/**
 * The wiki's markdown, written where it is read: no box, no inner scroll, the
 * reading column's width and type. The field grows with its text, so the PAGE
 * scrolls — a long document is one page in both modes, not a window in a page.
 * A picture pasted or dropped into it is uploaded and written as plain markdown
 * (`src/lib/wiki-images.ts`).
 */
export const WikiSourceEditor = forwardRef<HTMLTextAreaElement, {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  placeholder?: string;
}>(function WikiSourceEditor({ value, onChange, className, placeholder }, ref) {
  const inner = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(ref, () => inner.current as HTMLTextAreaElement);
  // Uploads finish after the person has typed on: each one replaces its own
  // placeholder in the text as it stands THEN, never in the text it started in.
  const latest = useRef(value);
  latest.current = value;

  /** A picture pasted or dropped: a placeholder at the cursor, the markdown when it is in. */
  const insertImages = (files: File[], at: number) => {
    let text = latest.current;
    const jobs = files.map((file) => {
      const mark = `![Uploading ${file.name.replace(/[[\]]/g, '')}…](#${crypto.randomUUID()})`;
      return { file, mark };
    });
    const block = jobs.map((j) => j.mark).join('\n\n');
    const before = text.slice(0, at);
    const lead = before === '' || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
    text = `${before}${lead}${block}\n\n${text.slice(at).replace(/^\n+/, '')}`;
    const set = (next: string) => { latest.current = next; onChange(next); };
    set(text);
    for (const { file, mark } of jobs) {
      uploadWikiImage(file).then(
        (md) => set(latest.current.replace(mark, md)),
        (err: Error) => {
          set(latest.current.replace(`${mark}\n\n`, '').replace(mark, ''));
          toast.error(`Could not upload ${file.name}: ${err.message}`);
        },
      );
    }
  };

  const fit = () => {
    const ta = inner.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${ta.scrollHeight}px`;
  };

  // Before paint, so the page never draws a short field and then jumps.
  useLayoutEffect(fit, [value]);

  // A narrower column wraps more lines — fit again when the width changes.
  useLayoutEffect(() => {
    const ta = inner.current;
    if (!ta || typeof ResizeObserver === 'undefined') return;
    let width = ta.clientWidth;
    const ro = new ResizeObserver(() => {
      if (ta.clientWidth !== width) { width = ta.clientWidth; fit(); }
    });
    ro.observe(ta);
    return () => ro.disconnect();
  }, []);

  return (
    <textarea
      ref={inner}
      data-ai-md-target
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onPaste={(e) => {
        // Text copied from Word, Google Docs or a web page often brings a
        // picture of the selection along: text wins, as in Docs and Notion.
        if (e.clipboardData?.getData('text/plain')) return;
        const files = imageFiles(e.clipboardData?.files);
        if (!files.length) return;
        e.preventDefault();
        insertImages(files, e.currentTarget.selectionStart ?? latest.current.length);
      }}
      onDragOver={(e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); }}
      onDrop={(e) => {
        const files = imageFiles(e.dataTransfer?.files);
        if (!files.length) return;
        e.preventDefault();
        insertImages(files, e.currentTarget.selectionStart ?? latest.current.length);
      }}
      placeholder={placeholder}
      aria-label="Page text (Markdown)"
      spellCheck
      rows={1}
      className={cn(
        'block w-full resize-none overflow-hidden border-0 bg-transparent p-0 text-foreground',
        'placeholder:text-muted-foreground focus:outline-none focus-visible:outline-none',
        className,
      )}
    />
  );
});
