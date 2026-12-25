/** Draws the questions `confirmAction` (lib/confirm-action) asks. */
import { useEffect, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { registerConfirmHost, type PendingConfirm } from "@/lib/confirm-action";

export function ConfirmHost() {
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  useEffect(() => {
    registerConfirmHost((p) =>
      setPending((prev) => {
        prev?.resolve(false);
        return p;
      }),
    );
    return () => registerConfirmHost(null);
  }, []);
  const answer = (ok: boolean) => {
    pending?.resolve(ok);
    setPending(null);
  };
  return (
    <AlertDialog open={!!pending} onOpenChange={(open) => !open && answer(false)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{pending?.title}</AlertDialogTitle>
          {pending?.description && <AlertDialogDescription>{pending.description}</AlertDialogDescription>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => answer(false)}>
            {/^cancel\b/i.test(pending?.confirmLabel ?? "") ? "Keep it" : "Cancel"}
          </AlertDialogCancel>
          <AlertDialogAction
            className={cn(pending?.destructive && buttonVariants({ variant: "destructive" }))}
            onClick={() => answer(true)}
          >
            {pending?.confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
