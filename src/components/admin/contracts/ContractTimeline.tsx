import { formatDistanceToNow } from 'date-fns';
import { Check, Eye, FileText, Send, X, Ban } from 'lucide-react';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { contractTimeline, type ContractMoments, type ContractSignatureRow } from '@/lib/contract-timeline';

const ICONS = {
  created: FileText,
  sent: Send,
  viewed: Eye,
  signed: Check,
  rejected: X,
  terminated: Ban,
} as const;

/**
 * What happened with an agreement, newest first — the first section of its
 * Activity panel (Magnus 2026-12-14: the contact's pattern on every record).
 * The signatures are the page's own query (useContractSignatures), passed in.
 */
export function ContractTimeline({ contract, signatures }: { contract: ContractMoments; signatures: ContractSignatureRow[] }) {
  const { formatDateTime } = usePlatformFormat();
  const events = contractTimeline(contract, signatures);
  return (
    <ul className="space-y-3">
      {events.map((e) => {
        const Icon = ICONS[e.kind];
        return (
          <li key={`${e.kind}-${e.at}`} className="flex items-start gap-2.5 text-[13px]">
            <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <div className="min-w-0">
              <p className="leading-snug">{e.label}</p>
              {e.detail && <p className="mt-0.5 text-xs text-muted-foreground">“{e.detail}”</p>}
              <p
                className="text-xs text-muted-foreground"
                title={formatDateTime(e.at, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
              >
                {formatDistanceToNow(new Date(e.at), { addSuffix: true })}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
