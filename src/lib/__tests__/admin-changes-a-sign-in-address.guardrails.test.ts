/**
 * Guardrail: an admin can change a user's sign-in address, and the profile
 * follows it.
 *
 * Optic, 2026-12-09: a salesperson starting in January gets their mailbox
 * later. Nothing in the platform could change an account's address — only the
 * Supabase dashboard, which leaves profiles.email (what the admin shows) on the
 * old one. invite-colleague's `change_email` moves both, confirms the new
 * address without a mail, writes the old one into the audit row, and never
 * runs on the platform's skill path.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  CUSTOMER_PORTAL_NOTE,
  emailChangeFailure,
  judgeEmailChange,
} from '../../../supabase/functions/_shared/users/email-change';

const ROOT = resolve(__dirname, '../../..');
const fn = readFileSync(join(ROOT, 'supabase/functions/invite-colleague/index.ts'), 'utf8');
const page = readFileSync(join(ROOT, 'src/pages/admin/UsersPage.tsx'), 'utf8');
const dialog = readFileSync(join(ROOT, 'src/components/admin/ChangeEmailDialog.tsx'), 'utf8');

describe('changing a sign-in address', () => {
  it('a person changes it; the platform skill path never does', () => {
    expect(judgeEmailChange({ platformCall: true, userId: 'u', newEmail: 'a@b.se', currentEmail: 'x@b.se' }))
      .toMatchObject({ kind: 'refuse', status: 403 });
    expect(judgeEmailChange({ platformCall: false, userId: 'u', newEmail: 'a@b.se', currentEmail: 'x@b.se' }))
      .toEqual({ kind: 'change' });
  });

  it('needs a user, and the same address is no change', () => {
    expect(judgeEmailChange({ platformCall: false, userId: '', newEmail: 'a@b.se', currentEmail: null }))
      .toMatchObject({ kind: 'refuse', status: 400 });
    expect(judgeEmailChange({ platformCall: false, userId: 'u', newEmail: 'a@b.se', currentEmail: ' A@B.se ' }))
      .toEqual({ kind: 'unchanged' });
  });

  it('an address another account holds is said in words', () => {
    expect(emailChangeFailure('A user with this email address has already been registered', 'a@b.se'))
      .toEqual({ status: 409, error: 'a@b.se already belongs to another account.' });
    expect(emailChangeFailure('email_exists', 'a@b.se').status).toBe(409);
    expect(emailChangeFailure('boom', 'a@b.se')).toEqual({ status: 500, error: 'boom' });
  });

  it('the branch asks the admin first, then moves sign-in and profile together, confirmed, audited', () => {
    const adminCheck = fn.indexOf('if (!isAdmin) return json({ error: "Admin role required" }, 403);');
    const start = fn.indexOf('if (action === "change_email") {');
    const end = fn.indexOf('// ── Password reset', start);
    const branch = fn.slice(start, end);
    expect(adminCheck).toBeGreaterThan(0);
    expect(start).toBeGreaterThan(adminCheck);
    expect(branch).toContain('judgeEmailChange({');
    expect(branch).toContain('platformCall,');
    expect(branch).toMatch(/updateUserById\(targetData\.user\.id, \{\s*email: cleanEmail,\s*email_confirm: true,/);
    expect(branch).toMatch(/from\("profiles"\)\s*\.update\(\{ email: cleanEmail \}\)/);
    expect(branch).toContain('action: "change_user_email"');
    expect(branch).toContain('previous_email: previous');
    expect(branch).toContain('note: CUSTOMER_PORTAL_NOTE');
    expect(branch.indexOf('updateUserById')).toBeLessThan(branch.indexOf('from("profiles")'));
  });

  it('the customer note names the portal', () => {
    expect(CUSTOMER_PORTAL_NOTE).toMatch(/portal/);
  });

  it('every user row on the Users page offers it, through invite-colleague', () => {
    expect(page).toContain('<ChangeEmailDialog userId={user.id} currentEmail={user.email} />');
    expect(dialog).toContain("supabase.functions.invoke('invite-colleague'");
    expect(dialog).toContain("action: 'change_email'");
  });
});
