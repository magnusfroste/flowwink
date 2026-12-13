import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

/**
 * The editable title of an admin record — it reads as the page's heading
 * (the same face and size as a record's h1) and wraps instead of cutting a
 * long title off, which a one-line Input did (seen 2026-12-13 on a blog post).
 * A title is one line of text: Enter ends the edit, a pasted newline becomes a
 * space.
 */
export function TitleField({
  value,
  onChange,
  onBlur,
  placeholder,
  disabled,
  className,
  id,
  'aria-label': ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
  'aria-label': string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const fit = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useLayoutEffect(fit, [value, fit]);
  useEffect(() => {
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [fit]);

  return (
    <textarea
      ref={ref}
      id={id}
      rows={1}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\s*\n+\s*/g, ' '))}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      onBlur={onBlur}
      placeholder={placeholder}
      disabled={disabled}
      aria-label={ariaLabel}
      className={cn(
        '-ml-2 block w-[calc(100%+1rem)] resize-none overflow-hidden rounded-md border border-transparent bg-transparent px-2 py-1',
        'font-serif text-3xl font-semibold leading-tight tracking-tight text-foreground placeholder:text-muted-foreground/60',
        'hover:border-input focus-visible:border-input focus-visible:outline-none disabled:cursor-default',
        className,
      )}
    />
  );
}
