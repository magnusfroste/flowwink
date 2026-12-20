import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { skillInWords } from '@/lib/approval-subject';
import { ArgumentList } from '@/components/admin/approvals/ArgumentList';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Inbox, Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';

export function PendingOperationsList() {
  const qc = useQueryClient();
  const { formatCurrency, formatDateTime } = usePlatformFormat();
  const { data, isLoading } = useQuery({
    queryKey: ['pending-operations'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('pending_operations')
        .select('*')
        .eq('status', 'pending')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const approve = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.rpc('approve_pending_operation', { p_id: id });
      if (error) throw error;
      return data;
    },
    onSuccess: () => { toast.success('Approved'); qc.invalidateQueries({ queryKey: ['pending-operations'] }); },
    onError: (e: any) => toast.error(e.message),
  });

  const reject = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.rpc('reject_pending_operation', { p_id: id, p_reason: 'Rejected via admin UI' });
      if (error) throw error;
      return data;
    },
    onSuccess: () => { toast.success('Rejected'); qc.invalidateQueries({ queryKey: ['pending-operations'] }); },
    onError: (e: any) => toast.error(e.message),
  });

  if (isLoading) return <p className="text-sm text-muted-foreground p-4">Loading…</p>;

  const fmtSek = (cents: number) => formatCurrency(cents ?? 0);

  const renderJournalEntry = (op: any) => {
    const a = op.args ?? op.preview ?? {};
    const lines: Array<{ account_code?: string; account_name?: string; debit_cents?: number; credit_cents?: number }> =
      Array.isArray(a.lines) ? a.lines : [];
    return (
      <div className="space-y-3">
        <div>
          <div className="text-sm font-medium text-foreground">
            {a.description || 'Journal entry'}
            {a.reference_number && (
              <span className="text-muted-foreground font-normal"> · {a.reference_number}</span>
            )}
          </div>
          <div className="text-xs text-muted-foreground mt-1 flex flex-wrap gap-x-4 gap-y-1">
            {typeof a.amount_cents === 'number' && (
              <span>Amount: <span className="tabular-nums text-foreground">{fmtSek(a.amount_cents)}</span></span>
            )}
            {a.template_id && <span>Template: <span className="text-foreground">{a.template_id}</span></span>}
            {a.action && <span>Action: {a.action}</span>}
          </div>
        </div>
        {lines.length > 0 && (
          <div className="rounded-md border border-border overflow-hidden">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-[10px] uppercase tracking-wider text-muted-foreground border-b border-border">
                  <th className="text-left font-normal px-3 py-1.5">Account</th>
                  <th className="text-right font-normal px-3 py-1.5 w-24">Debit</th>
                  <th className="text-right font-normal px-3 py-1.5 w-24">Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {lines.map((l, i) => (
                  <tr key={i}>
                    <td className="px-3 py-1.5">
                      {l.account_code && (
                        <span className="tabular-nums text-muted-foreground mr-2">{l.account_code}</span>
                      )}
                      <span className="text-foreground">{l.account_name ?? ''}</span>
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums font-medium text-foreground">
                      {l.debit_cents ? fmtSek(l.debit_cents) : ''}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums font-medium text-foreground">
                      {l.credit_cents ? fmtSek(l.credit_cents) : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Inbox className="h-5 w-5" />
          Pending Operations
          {data && data.length > 0 && <Badge>{data.length}</Badge>}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Staged operations from agents and skills awaiting approval. Preview-first protects against unwanted writes.
        </p>
      </CardHeader>
      <CardContent>
        {!data || data.length === 0 ? (
          <p className="text-sm text-muted-foreground">No pending operations.</p>
        ) : (
          <div className="space-y-3">
            {data.map((op: any) => (
              <div key={op.id} className="border rounded-md p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{skillInWords(op.skill_name)}</span>
                    <Badge variant={op.risk_level === 'high' ? 'destructive' : op.risk_level === 'medium' ? 'default' : 'secondary'}>
                      {op.risk_level} risk
                    </Badge>
                    {op.period_status && (
                      <Badge variant={op.period_status === 'locked' ? 'destructive' : 'outline'}>
                        period: {op.period_status}
                      </Badge>
                    )}
                  </div>
                  <span className="text-xs text-muted-foreground">{formatDateTime(op.created_at)}</span>
                </div>
                {op.skill_name === 'manage_journal_entry' ? (
                  renderJournalEntry(op)
                ) : (
                  <div className="rounded bg-muted/50 p-2">
                    {(op.preview ?? op.args) && typeof (op.preview ?? op.args) === 'object' && !Array.isArray(op.preview ?? op.args) ? (
                      <ArgumentList args={(op.preview ?? op.args) as Record<string, unknown>} />
                    ) : (
                      <pre className="text-xs overflow-auto max-h-48">{JSON.stringify(op.preview ?? op.args, null, 2)}</pre>
                    )}
                  </div>
                )}
                <div className="flex gap-2">
                  <Button size="sm" variant="default" onClick={() => approve.mutate(op.id)}>
                    <Check className="h-4 w-4 mr-1" /> Approve
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => reject.mutate(op.id)}>
                    <X className="h-4 w-4 mr-1" /> Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
