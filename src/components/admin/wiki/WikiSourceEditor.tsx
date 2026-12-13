import { forwardRef, useImperativeHandle, useLayoutEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

/**
 * The wiki's markdown, written where it is read: no box, no inner scroll, the
 * reading column's width and type. The field grows with its text, so the PAGE
 * scrolls — a long document is one page in both modes, not a window in a page.
 */
export const WikiSourceEditor = forwardRef<HTMLTextAreaElement, {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  placeholder?: string;
}>(function WikiSourceEditor({ value, onChange, className, placeholder }, ref) {
  const inner = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(ref, () => inner.current as HTMLTextAreaElement);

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
