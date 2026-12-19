import type { QueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Subscription, SubscriptionStatus } from '@/hooks/useSubscriptions';

/*
 * What a person can do to a service (a subscriptions row), one reader for the
 * list's row menu and the service's own page. Each returns true when the step
 * was taken, so the page can move on (a deleted service leaves its page).
 */

/** How a service's status reads, in a list and on its page. */
export const SERVICE_STATUS: Record<SubscriptionStatus, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  provisioning: { label: 'Being set up', variant: 'secondary' },
  active: { label: 'Active', variant: 'default' },
  trialing: { label: 'Trialing', variant: 'secondary' },
  past_due: { label: 'Past due', variant: 'destructive' },
  canceled: { label: 'Canceled', variant: 'outline' },
  paused: { label: 'Paused', variant: 'outline' },
  incomplete: { label: 'Incomplete', variant: 'outline' },
  incomplete_expired: { label: 'Expired', variant: 'outline' },
  unpaid: { label: 'Unpaid', variant: 'destructive' },
};

// The service's page reads ['subscriptions', 'one', id]: refreshing the list refreshes it.
async function refresh(qc: QueryClient) {
  await Promise.all([
    qc.invalidateQueries({ queryKey: ['subscriptions'] }),
    qc.invalidateQueries({ queryKey: ['subscription-metrics'] }),
  ]);
}

/** A manual service is cancelled in the database; a Stripe one at Stripe (the caller's mutation). */
export async function cancelManualService(sub: Subscription, qc: QueryClient): Promise<boolean> {
  const { error } = await supabase.rpc('cancel_manual_subscription', {
    _subscription_id: sub.id,
    _reason: null,
    _effective_date: null,
  });
  if (error) { toast.error(error.message); return false; }
  toast.success('Subscription canceled');
  await refresh(qc);
  return true;
}

/** The customer sees the service in their portal once they have an account. */
export async function inviteServiceCustomer(sub: Subscription): Promise<boolean> {
  const { data, error } = await supabase.functions.invoke('agent-execute', {
    body: { skill_name: 'invite_customer_to_portal', arguments: { subscription_id: sub.id }, agent_type: 'flowpilot' },
  });
  const r = ((data as { result?: Record<string, unknown> } | null)?.result ?? data) as Record<string, unknown> | null;
  if (error || !r || r.error) { toast.error(String(r?.error ?? error?.message ?? 'Could not invite the customer')); return false; }
  if (r.status === 'invited') toast.success(`Invitation sent to ${sub.customer_email}`);
  else if (r.status === 'existing') toast.info(`${sub.customer_email} already has an account — they can sign in and see the service`);
  else if (r.status === 'invited_no_mail') {
    toast.warning('No e-mail provider: the account exists, but no mail went out. The link has been copied — send it to the customer.');
    if (typeof r.action_link === 'string') void navigator.clipboard?.writeText(r.action_link);
  } else { toast.error(String(r.hint ?? r.reason ?? 'Not invited')); return false; }
  return true;
}

/**
 * Only a service that was never invoiced, and not one still live at Stripe —
 * delete_subscription says no in words otherwise (migration 20261209120000).
 * The caller asks the person first.
 */
export async function deleteService(sub: Subscription, qc: QueryClient): Promise<boolean> {
  const { error } = await supabase.rpc('delete_subscription' as never, {
    p_subscription_id: sub.id,
  } as never);
  if (error) { toast.error(error.message); return false; }
  toast.success('Subscription deleted');
  await refresh(qc);
  return true;
}
