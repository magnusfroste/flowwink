import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { useReadingTextSize } from '@/hooks/useReadingTextSize';

/**
 * "Text size  A− A A+" — one row of a surface's ··· menu (no new fixed button:
 * the top bar keeps primary · Share · panel · ···). The menu stays open while
 * you click, so you see the text change behind it.
 */
export function ReadingTextSize() {
  const t = useReadingTextSize();
  const step = 'h-7 min-w-7 justify-center rounded-md px-1.5 py-0 text-muted-foreground data-[highlighted]:text-foreground';
  return (
    <div className="flex items-center justify-between gap-4 py-0.5 pl-2 pr-1 text-sm" role="group" aria-label="Text size">
      <span>Text size</span>
      <div className="flex items-center">
        <DropdownMenuItem
          className={cn(step, 'text-xs')}
          disabled={!t.canSmaller}
          onSelect={(e) => { e.preventDefault(); t.smaller(); }}
          aria-label="Smaller text"
        >
          A−
        </DropdownMenuItem>
        <DropdownMenuItem
          className={cn(step, 'text-sm', t.isDefault && 'text-foreground')}
          onSelect={(e) => { e.preventDefault(); t.reset(); }}
          aria-label="Default text size"
          title={`${t.size} px`}
        >
          A
        </DropdownMenuItem>
        <DropdownMenuItem
          className={cn(step, 'text-base')}
          disabled={!t.canLarger}
          onSelect={(e) => { e.preventDefault(); t.larger(); }}
          aria-label="Larger text"
        >
          A+
        </DropdownMenuItem>
      </div>
    </div>
  );
}
