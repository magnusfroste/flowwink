/**
 * SessionsAside — the panel listing chat sessions (left of the chat in ChatShell).
 *
 * Design decision (mem://design/flowchat-flowwork-layout):
 * always visible on desktop, hidden on mobile (where the session
 * picker lives in the chat header dropdown instead). No collapse
 * toggle — the panel is part of the operator surface, not optional
 * chrome.
 */
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { MessageSquarePlus, Pencil, Trash2, History, ArrowRight } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import type { WorkspaceSession } from '@/hooks/useWorkspaceSessions';
import { cn } from '@/lib/utils';
import { confirmAction } from "@/lib/confirm-action";

interface Props {
  sessions: WorkspaceSession[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  /** Deprecated — kept for API compatibility; collapse is no longer supported. */
  storageKey?: string;
  /** Max sessions shown in the sidebar before overflowing to viewAllHref. */
  limit?: number;
  /** If set, a footer link is shown pointing to the full sessions page. */
  viewAllHref?: string;
  /**
   * Without its own aside or title row — for a host panel that titles it.
   * no title row — the panel's "Sessions" tab is the title.
   */
  embedded?: boolean;
  /** Which side of the chat it stands on (the border goes on the inner edge). */
  side?: 'left' | 'right';
}

export function SessionsAside({
  sessions,
  activeId,
  onSelect,
  onNew,
  onRename,
  onDelete,
  limit = 15,
  viewAllHref,
  embedded,
  side = 'right',
}: Props) {

  const [renameTarget, setRenameTarget] = useState<WorkspaceSession | null>(null);
  const [renameValue, setRenameValue] = useState('');

  return (
    <Root embedded={embedded} side={side}>
      {embedded ? (
        <div className="px-1.5 pt-1.5 shrink-0">
          <Button variant="ghost" size="sm" className="w-full justify-start gap-2 h-8 text-xs" onClick={onNew}>
            <MessageSquarePlus className="h-4 w-4" /> New session
          </Button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-1 px-2 py-2 border-b border-border/40 shrink-0">
          <div className="flex items-center gap-1.5 flex-1 min-w-0 px-1">
            <History className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <span className="text-xs font-medium text-muted-foreground truncate">Sessions</span>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={onNew}
            title="New session"
          >
            <MessageSquarePlus className="h-4 w-4" />
          </Button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
          {sessions.length === 0 ? (
            <div className="px-2 py-6 text-xs text-muted-foreground text-center">
              No saved sessions yet
            </div>
          ) : (
            sessions.slice(0, limit).map((s) => (

              <div
                key={s.id}
                className={cn(
                  'group flex items-center gap-0.5 rounded-md px-1 py-0.5',
                  s.id === activeId ? 'bg-muted' : 'hover:bg-muted/60',
                )}
              >
                <button
                  type="button"
                  onClick={() => onSelect(s.id)}
                  className="flex-1 min-w-0 text-left px-1.5 py-1.5 rounded-sm"
                >
                  <div className="truncate text-xs font-medium">{s.title}</div>
                  <div className="text-[10px] text-muted-foreground">
                    {formatDistanceToNow(new Date(s.updatedAt), { addSuffix: true })}
                  </div>
                </button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 opacity-0 group-hover:opacity-100"
                  onClick={(e) => {
                    e.stopPropagation();
                    setRenameTarget(s);
                    setRenameValue(s.title);
                  }}
                 aria-label="Edit" title="Edit">
                  <Pencil className="h-3 w-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-destructive opacity-0 group-hover:opacity-100"
                  onClick={async (e) => {
                    e.stopPropagation();
                    if (await confirmAction(`Delete "${s.title}"?`)) onDelete(s.id);
                  }}
                 aria-label="Delete" title="Delete">
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            ))
          )}
        </div>

      {viewAllHref && sessions.length > limit && (
        <div className="border-t border-border/40 px-2 py-1.5 shrink-0">
          <Link
            to={viewAllHref}
            className="flex items-center justify-between gap-1 rounded-md px-2 py-1.5 text-xs text-muted-foreground hover:bg-muted/60 hover:text-foreground"
          >
            <span>All sessions ({sessions.length})</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      )}





      <Dialog open={!!renameTarget} onOpenChange={(o) => !o && setRenameTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Rename session</DialogTitle>
          </DialogHeader>
          <Input
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            placeholder="Session title"
            autoFocus
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (renameTarget && renameValue.trim()) {
                  onRename(renameTarget.id, renameValue.trim());
                }
                setRenameTarget(null);
              }}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Root>
  );
}

function Root({ embedded, side, children }: { embedded?: boolean; side: 'left' | 'right'; children: ReactNode }) {
  return embedded
    ? <div className="flex flex-col h-full min-h-0">{children}</div>
    : <aside className={cn('hidden md:flex flex-col border-border/40 bg-muted/20 shrink-0', side === 'left' ? 'border-r w-64' : 'border-l w-72')}>{children}</aside>;
}
