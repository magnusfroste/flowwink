import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

/**
 * The record's name, in the breadcrumb, is its menu — everything you can do
 * WITH the record (score it, jump to a part, delete it) opens from it, as
 * Claude's session name does ("Flowwink Cloud ▾": rename, share, delete) and
 * a file's name does in Figma or Google Docs. Magnus 2026-12-14: "··· längst
 * till höger — ligger den bra där?". The top right keeps what you do NEXT
 * (the primary action, Share) and the panel toggles; the menu sits by the
 * name of the thing it acts on.
 */
export function RecordTitleMenu({ name, label, children }: { name: string; label: string; children: ReactNode }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex min-w-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={label}
      >
        <span className="truncate">{name}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-52">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
