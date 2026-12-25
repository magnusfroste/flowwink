/*
 * The working parts of a service order, drawn on its page
 * (ServiceOrderDetailPage): the visits in the middle; SLA, recurrence, links
 * and packages in the side panel. Until 2026-12-20 they were five tabs of a
 * dialog over the Field Service list.
 */
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CheckCircle2, XCircle, Clock, PlayCircle, StopCircle, Signature, Link as LinkIcon, Package, Repeat } from 'lucide-react';
import { formatDistanceStrict } from 'date-fns';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import type { ServiceVisit } from '@/hooks/useFieldService';
import {
  useSlaStatus, useSetSla, useRecordVisitTime, useServicePackages,
  useServicePackageMutation, useRecurrenceMutation, useLinkServiceOrder,
} from '@/hooks/useFieldServiceRpc';
import { useContracts } from '@/hooks/useContracts';
import { useProjects } from '@/hooks/useProjects';
import { useDeals } from '@/hooks/useDeals';
import { VisitProofDialog } from './VisitProofDialog';
import { logger } from '@/lib/logger';
import { codeInWords } from '@/lib/code-in-words';

const RULES = ['weekly', 'biweekly', 'monthly', 'quarterly', 'yearly'] as const;

/** Who signed a visit's proof, where the row carries it. */
const signedBy = (v: ServiceVisit) => (v as ServiceVisit & { signed_by?: string | null }).signed_by ?? null;

/** A linkable record as the pickers read it: whichever of its names it has. */
type Labelled = { id: string; title?: string | null; name?: string | null; contract_number?: string | null };

export function VisitsSection({ visits }: { visits: ServiceVisit[] }) {
  const time$ = useRecordVisitTime();
  const { formatDateTime } = usePlatformFormat();
  const [proofVisit, setProofVisit] = useState<ServiceVisit | null>(null);
  const timeOnly = { year: undefined, month: undefined, day: undefined, hour: '2-digit', minute: '2-digit' } as const;

  if (visits.length === 0) return <p className="text-[15px] text-muted-foreground">No visits scheduled.</p>;
  return (
    <>
    <ul className="divide-y divide-border">
      {visits.map((v) => {
        const dur = v.actual_start && v.actual_end
          ? formatDistanceStrict(new Date(v.actual_end), new Date(v.actual_start))
          : null;
        return (
          <li key={v.id} className="space-y-2 py-3">
              <div className="flex items-center justify-between">
                <div className="text-sm">
                  <div className="font-medium">
                    {formatDateTime(v.scheduled_start)} – {formatDateTime(v.scheduled_end, timeOnly)}
                  </div>
                  <div className="text-xs text-muted-foreground capitalize">{codeInWords(v.status)}</div>
                </div>
                <div className="flex gap-1">
                  {!v.actual_start ? (
                    <Button size="sm" variant="outline" onClick={() => time$.mutate({ visit_id: v.id, action: 'start' })}>
                      <PlayCircle className="h-3 w-3 mr-1" /> Clock in
                    </Button>
                  ) : !v.actual_end ? (
                    <Button size="sm" variant="outline" onClick={() => time$.mutate({ visit_id: v.id, action: 'stop' })}>
                      <StopCircle className="h-3 w-3 mr-1" /> Clock out
                    </Button>
                  ) : (
                    <Badge variant="secondary">Done{dur && ` · ${dur}`}</Badge>
                  )}
                  <Button size="sm" variant="outline" onClick={() => setProofVisit(v)}>
                    <Signature className="h-3 w-3 mr-1" /> Proof
                  </Button>
                </div>
              </div>
              {(v.actual_start || v.actual_end) && (
                <div className="text-xs text-muted-foreground">
                  {v.actual_start && <>Started {formatDateTime(v.actual_start)}</>}
                  {v.actual_end && <> · Ended {formatDateTime(v.actual_end, timeOnly)}</>}
                </div>
              )}
              {(v.signature_url || signedBy(v)) && (
                <div className="text-xs text-muted-foreground flex items-center gap-2">
                  {signedBy(v) && <span>Signed by {signedBy(v)}</span>}
                  {v.signature_url && <img src={v.signature_url} alt="sig" className="h-8" />}
                </div>
              )}
          </li>
        );
      })}
    </ul>
      <VisitProofDialog visit={proofVisit} onClose={() => setProofVisit(null)} />
    </>
  );
}

export function SlaSection({ orderId }: { orderId: string }) {
  const { data: status } = useSlaStatus(orderId);
  const set$ = useSetSla();
  const [resp, setResp] = useState('');
  const [reso, setReso] = useState('');

  function icon(met: boolean | null | undefined) {
    if (met === true) return <CheckCircle2 className="h-4 w-4 text-green-600" />;
    if (met === false) return <XCircle className="h-4 w-4 text-destructive" />;
    return <Clock className="h-4 w-4 text-muted-foreground" />;
  }

  return (
    <div className="space-y-3 text-[13px]">
        <div className="space-y-2">
          <div className="flex items-center gap-2">{icon(status?.response_met)}
            <div>Response {status?.response_hours != null && <span className="text-muted-foreground">· target {status.response_hours}h</span>}</div>
          </div>
          <div className="flex items-center gap-2">{icon(status?.resolution_met)}
            <div>Resolution {status?.resolution_hours != null && <span className="text-muted-foreground">· target {status.resolution_hours}h</span>}</div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><Label className="text-xs">Response hrs</Label>
            <Input type="number" step="0.5" value={resp} onChange={(e) => setResp(e.target.value)}
              placeholder={String(status?.response_hours ?? '')} />
          </div>
          <div><Label className="text-xs">Resolution hrs</Label>
            <Input type="number" step="0.5" value={reso} onChange={(e) => setReso(e.target.value)}
              placeholder={String(status?.resolution_hours ?? '')} />
          </div>
          <Button size="sm" className="col-span-2" disabled={!resp || !reso || set$.isPending}
            onClick={() => set$.mutate({ order_id: orderId, response_hours: Number(resp), resolution_hours: Number(reso) })}
          >Set targets</Button>
        </div>
    </div>
  );
}

export function ApplyPackageSection({ orderId, onDone }: { orderId: string; onDone: () => void }) {
  const { data: packages } = useServicePackages();
  const mut = useServicePackageMutation();
  const [pick, setPick] = useState('');

  return (
    <div className="space-y-3 text-[13px]">
        <p className="text-xs text-muted-foreground">Append a package's lines to this order.</p>
        <Select value={pick} onValueChange={setPick}>
          <SelectTrigger><SelectValue placeholder="Pick a package" /></SelectTrigger>
          <SelectContent>
            {(packages ?? []).filter((p) => p.active).map((p) => (
              <SelectItem key={p.id} value={p.id}>{p.name} ({(p.lines ?? []).length} lines)</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button size="sm" disabled={!pick || mut.isPending}
          onClick={async () => {
            try {
              await mut.mutateAsync({ action: 'apply', package_id: pick, order_id: orderId });
              onDone();
            } catch (e) { logger.error('apply', e); }
          }}
        >
          <Package className="h-3 w-3 mr-1" /> Apply
        </Button>
    </div>
  );
}

export function RecurrenceSection({ orderId, rule, until, nextAt }: {
  orderId: string; rule: string | null; until: string | null; nextAt: string | null;
}) {
  const mut = useRecurrenceMutation();
  const { formatDate, formatDateTime } = usePlatformFormat();
  const [ruleSel, setRuleSel] = useState<string>(rule ?? 'weekly');
  const [untilSel, setUntilSel] = useState<string>(until ?? '');

  return (
    <div className="space-y-3 text-[13px]">
        {rule ? (
          <div className="text-sm">
            <Badge variant="secondary" className="mr-2"><Repeat className="h-3 w-3 mr-1" />{rule}</Badge>
            {nextAt && <span className="text-muted-foreground">Next: {formatDateTime(nextAt, { hour: undefined, minute: undefined })}</span>}
            {until && <span className="text-muted-foreground ml-2">until {formatDate(until)}</span>}
          </div>
        ) : (
          <div className="text-sm text-muted-foreground">Not recurring.</div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <div><Label className="text-xs">Rule</Label>
            <Select value={ruleSel} onValueChange={setRuleSel}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {RULES.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div><Label className="text-xs">Until (optional)</Label>
            <Input type="date" value={untilSel} onChange={(e) => setUntilSel(e.target.value)} />
          </div>
          <div className="col-span-2 flex gap-1">
            <Button size="sm" disabled={mut.isPending}
              onClick={() => mut.mutate({
                action: 'set', order_id: orderId,
                rule: ruleSel as (typeof RULES)[number],
                until: untilSel || null,
              })}
            >Set</Button>
            {rule && (
              <Button size="sm" variant="outline" disabled={mut.isPending}
                onClick={() => mut.mutate({ action: 'clear', order_id: orderId })}
              >Clear</Button>
            )}
          </div>
        </div>
    </div>
  );
}

export function LinksSection({ orderId, contractId, projectId, dealId }: {
  orderId: string; contractId: string | null; projectId: string | null; dealId: string | null;
}) {
  const link$ = useLinkServiceOrder();
  const { data: contracts } = useContracts();
  const { data: projects } = useProjects();
  const { data: deals } = useDeals();

  function row(
    kind: 'contract' | 'project' | 'deal',
    currentId: string | null,
    items: { id: string; label: string }[],
  ) {
    const currentLabel = items.find((i) => i.id === currentId)?.label;
    return (
      <div className="flex items-center gap-2">
        <div className="w-16 shrink-0 capitalize text-muted-foreground">{kind}</div>
        <Select value={currentId ?? ''} onValueChange={(v) => link$.mutate({
          order_id: orderId, ...(kind === 'contract' ? { contract_id: v } : kind === 'project' ? { project_id: v } : { deal_id: v }),
        })}>
          <SelectTrigger className="flex-1"><SelectValue placeholder={`Pick ${kind}`}>{currentLabel}</SelectValue></SelectTrigger>
          <SelectContent>
            {items.map((it) => <SelectItem key={it.id} value={it.id}>{it.label}</SelectItem>)}
          </SelectContent>
        </Select>
        {currentId && (
          <Button size="sm" variant="ghost" onClick={() => link$.mutate({ order_id: orderId, unlink: kind })}>Clear</Button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3 text-[13px]">
        {row('contract', contractId, (contracts ?? []).map((c: Labelled) => ({ id: c.id, label: c.title ?? c.contract_number ?? c.id.slice(0, 8) })))}
        {row('project', projectId, (projects ?? []).map((p: Labelled) => ({ id: p.id, label: p.name ?? p.title ?? p.id.slice(0, 8) })))}
        {row('deal', dealId, (deals ?? []).map((d: Labelled) => ({ id: d.id, label: d.title ?? d.name ?? d.id.slice(0, 8) })))}
        <div className="text-xs text-muted-foreground flex items-center gap-1">
          <LinkIcon className="h-3 w-3" /> Links surface this order under the linked record.
        </div>
    </div>
  );
}
