import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RecordTitleMenu } from '@/components/admin/side-panel/RecordTitleMenu';

/**
 * The session's name in a chat's header is its menu — "Flowwink Cloud ▾" in
 * Claude: new, rename, copy link, every session, delete. The same rule as a
 * record's name in its breadcrumb (RecordTitleMenu, the contact pilot,
 * 2026-12-14): what you do WITH the thing opens from its name. A chat not yet
 * saved is "New chat", and its menu only starts another.
 */
export function ChatSessionTitle({
  session,
  onNew,
  onRename,
  onDelete,
  allHref,
  linkFor,
}: {
  /** The open session, or null for a chat not yet saved. */
  session: { id: string; title: string } | null;
  onNew: () => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  allHref: string;
  /** The address that opens this session, when the surface has one. */
  linkFor?: (id: string) => string;
}) {
  const [renaming, setRenaming] = useState(false);
  const [value, setValue] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const name = session?.title || 'New chat';

  const copyLink = async () => {
    if (!session || !linkFor) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${linkFor(session.id)}`);
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy the link');
    }
  };

  return (
    <>
      <RecordTitleMenu name={name} label={`${name} — session actions`}>
        <DropdownMenuItem onSelect={onNew}>New chat</DropdownMenuItem>
        {session && (
          <DropdownMenuItem onSelect={() => { setValue(session.title); setRenaming(true); }}>
            Rename…
          </DropdownMenuItem>
        )}
        {session && linkFor && <DropdownMenuItem onSelect={copyLink}>Copy link</DropdownMenuItem>}
        <DropdownMenuItem asChild>
          <Link to={allHref}>All sessions</Link>
        </DropdownMenuItem>
        {session && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => setConfirmDelete(true)}
              className="text-destructive focus:text-destructive"
            >
              Delete chat
            </DropdownMenuItem>
          </>
        )}
      </RecordTitleMenu>

      <Dialog open={renaming} onOpenChange={setRenaming}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Rename session</DialogTitle>
          </DialogHeader>
          <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder="Session title" autoFocus />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenaming(false)}>Cancel</Button>
            <Button
              onClick={() => {
                if (session && value.trim()) onRename(session.id, value.trim());
                setRenaming(false);
              }}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{name}”?</AlertDialogTitle>
            <AlertDialogDescription>The conversation is removed. What it wrote or changed stays.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => session && onDelete(session.id)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
