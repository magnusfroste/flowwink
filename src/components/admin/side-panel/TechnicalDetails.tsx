import type { ReactNode } from 'react';
import { useAuth } from '@/hooks/useAuth';

/**
 * The machine's own names for a record — its id, a payment provider's
 * references — folded away at the foot of a side panel, and only for an admin
 * (2026-12-22). A colleague reading an order has no use for a uuid or a
 * Stripe payment intent; an admin tracing a webhook does, one click away.
 */
export function TechnicalDetails({ items }: { items: Array<[label: string, value: ReactNode | null | undefined]> }) {
  const { isAdmin } = useAuth();
  const shown = items.filter(([, v]) => v !== null && v !== undefined && v !== '');
  if (!isAdmin || shown.length === 0) return null;
  return (
    <details className="text-xs text-muted-foreground">
      <summary className="cursor-pointer select-none font-sans font-medium">Technical details</summary>
      <dl className="mt-1.5 space-y-1">
        {shown.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className="break-all font-mono text-foreground/80">{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
