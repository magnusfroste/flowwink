/**
 * Guardrail: a subscription that was never invoiced can be deleted — and only
 * that one.
 *
 * Optic, 2026-12-09: three test subscriptions from August (no invoice, no
 * event, no ticket) counted as active in MRR, renewals and the portal, and
 * nothing could remove them; the two born from agreements could not even be
 * cancelled (cancel_manual_subscription takes provider 'manual' only).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(__dirname, '../../..');
const migDir = join(ROOT, 'supabase/migrations');
const file = readdirSync(migDir).find((f) => f.endsWith('_ett-abonnemang-som-aldrig-fakturerats-kan-raderas.sql'));
const sql = file ? readFileSync(join(migDir, file), 'utf8') : '';
const page = readFileSync(join(ROOT, 'src/pages/admin/SubscriptionsPage.tsx'), 'utf8');

describe('delete_subscription', () => {
  it('exists, is idempotent and asks for an admin before anything', () => {
    expect(file).toBeTruthy();
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.delete_subscription(p_subscription_id uuid)');
    const guard = sql.indexOf("auth.role() = 'service_role' OR has_role(auth.uid(), 'admin'::app_role)");
    expect(guard).toBeGreaterThan(0);
    expect(guard).toBeLessThan(sql.indexOf('DELETE FROM public.subscriptions'));
  });

  it('refuses a subscription the books hold, and one still billing at Stripe, before deleting', () => {
    const del = sql.indexOf('DELETE FROM public.subscriptions');
    const invoices = sql.indexOf('FROM public.invoices WHERE subscription_id = p_subscription_id');
    const stripe = sql.indexOf("_sub.provider = 'stripe'");
    expect(invoices).toBeGreaterThan(0);
    expect(invoices).toBeLessThan(del);
    expect(stripe).toBeGreaterThan(0);
    expect(stripe).toBeLessThan(del);
    expect(sql).toMatch(/IF _invoices > 0 THEN\s*RAISE EXCEPTION/);
  });

  it('writes what it deleted to the audit log', () => {
    expect(sql).toMatch(/INSERT INTO public\.audit_logs[\s\S]*'delete_subscription'/);
  });

  it('is for signed-in admins, never anon', () => {
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.delete_subscription(uuid) FROM anon;');
    expect(sql).toContain('GRANT EXECUTE ON FUNCTION public.delete_subscription(uuid) TO authenticated;');
  });

  it('every subscription row offers it, behind a confirmation', () => {
    expect(page).toContain("supabase.rpc('delete_subscription' as never");
    expect(page).toMatch(/const ok = confirm\([\s\S]*never invoiced[\s\S]*if \(!ok\) return;[\s\S]*delete_subscription/);
    expect(page).toContain('Delete (never invoiced)');
  });
});
