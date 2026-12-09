/**
 * An admin changes a user's sign-in address (invite-colleague,
 * `action: 'change_email'`).
 *
 * Optic, 2026-12-09: a salesperson starts in January and gets their mailbox
 * later. The admin could create the account with a password, but nothing in
 * the platform could change its address afterwards — only the Supabase
 * dashboard, which changes the sign-in address and leaves `profiles.email`
 * (what the admin and the assignment pickers show) on the old one, since no
 * trigger follows an e-mail change.
 *
 * The rules, pure so they are tested here:
 * - a person does it, never the platform's own skill path: a sign-in address
 *   is the key to the account, and a sentence in a mail must never move it;
 * - the same address is no change;
 * - an address another account holds is refused, said in words;
 * - a customer's portal finds their records by address, so the admin is told.
 */

export type EmailChangeVerdict =
  | { kind: 'refuse'; status: number; error: string }
  | { kind: 'unchanged' }
  | { kind: 'change' };

export function judgeEmailChange(input: {
  platformCall: boolean;
  userId: string | null | undefined;
  newEmail: string;
  currentEmail: string | null | undefined;
}): EmailChangeVerdict {
  if (input.platformCall) {
    return { kind: 'refuse', status: 403, error: 'Only a person signed in as an admin can change a sign-in address.' };
  }
  if (!input.userId) return { kind: 'refuse', status: 400, error: 'user_id is required.' };
  if ((input.currentEmail ?? '').trim().toLowerCase() === input.newEmail) return { kind: 'unchanged' };
  return { kind: 'change' };
}

/** GoTrue's "already registered" answer, said for a person. */
export function emailChangeFailure(message: string | undefined, newEmail: string): { status: number; error: string } {
  const m = message ?? '';
  if (/already (been )?registered|already exists|email_exists|duplicate/i.test(m)) {
    return { status: 409, error: `${newEmail} already belongs to another account.` };
  }
  return { status: 500, error: m || 'The address could not be changed.' };
}

export const CUSTOMER_PORTAL_NOTE =
  "This account is a customer's. The customer portal finds orders, invoices and agreements by the address on them: records under the old address are no longer shown until they carry the new one.";
