import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { AtSign } from 'lucide-react';

interface ChangeEmailResult {
  success?: boolean;
  status?: 'email_changed' | 'unchanged';
  email?: string;
  previous_email?: string | null;
  note?: string;
  profile_not_updated?: string;
  error?: string;
}

/**
 * Change a user's sign-in address (invite-colleague, action change_email).
 * The new address is confirmed at once and nothing is mailed: the admin
 * vouches for it — the case is a colleague created before their mailbox
 * existed. The sign-in and the profile move together.
 */
export function ChangeEmailDialog({ userId, currentEmail }: { userId: string; currentEmail: string }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState(currentEmail);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const changeEmail = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke('invite-colleague', {
        body: { action: 'change_email', user_id: userId, email: email.trim() },
      });
      // A refusal (409 taken, 400 invalid) arrives as a FunctionsHttpError;
      // its body carries the words.
      if (error) {
        const ctx = (error as { context?: Response }).context;
        if (ctx && typeof ctx.json === 'function') {
          const body = await ctx.json().catch(() => null) as ChangeEmailResult | null;
          if (body?.error) throw new Error(body.error);
        }
        throw new Error(error.message);
      }
      const res = data as ChangeEmailResult;
      if (res?.error) throw new Error(res.error);
      return res;
    },
    onSuccess: (res) => {
      if (res.status === 'unchanged') {
        toast({ title: 'Nothing changed', description: 'That is already the address.' });
      } else {
        toast({
          title: 'Sign-in address changed',
          description: [
            `${res.previous_email ?? ''} → ${res.email ?? ''}`.trim(),
            res.note,
            res.profile_not_updated ? `The profile kept the old address: ${res.profile_not_updated}` : '',
          ].filter(Boolean).join(' '),
        });
      }
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      setOpen(false);
    },
    onError: (e: Error) => {
      toast({ title: 'Could not change the address', description: e.message, variant: 'destructive' });
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (v) setEmail(currentEmail);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" title="Change sign-in address">
          <AtSign className="h-4 w-4 text-muted-foreground" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change sign-in address</DialogTitle>
          <DialogDescription>
            They sign in with the new address from now on; the password stays. No e-mail is sent and the
            address counts as confirmed, so make sure it is right.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            changeEmail.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor={`change-email-${userId}`}>New address</Label>
            <Input
              id={`change-email-${userId}`}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="off"
            />
            <p className="text-xs text-muted-foreground">Now: {currentEmail}</p>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={changeEmail.isPending || !email.trim()}>
              {changeEmail.isPending ? 'Changing…' : 'Change address'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
