/**
 * What the order knows per line (2026-12-26): the fields its products say are
 * known when they are ordered — a hand-over point, a site. Shown for an
 * agreement whose lines have such fields; on a draft they can be filled in,
 * and the agreement's text and its attached documents are written again with
 * them (set_contract_line_facts). A text a person has edited since the draft
 * was made is left as written, and the panel says so. The service born from
 * the line starts with the values.
 */
import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Save } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { DeliveryField } from '@/lib/delivery-fields';

interface FactLine {
  line: number;
  name: string | null;
  product: string | null;
  fields: Array<DeliveryField & { value: string | null }>;
  missing: string[];
}

interface SetAnswer {
  changed: boolean;
  rewritten?: Array<{ label: string | null }>;
  left_as_written?: Array<{ label: string | null }>;
}

const NOT_DECIDED = 'none';

export function ContractOrderFactsPanel({ contractId, isDraft }: { contractId: string; isDraft: boolean }) {
  const qc = useQueryClient();
  const { data: lines = [] } = useQuery({
    queryKey: ['contract-order-facts', contractId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('contract_order_facts' as never, { p_contract_id: contractId } as never);
      if (error) throw error;
      return ((data as { lines?: FactLine[] })?.lines ?? []) as FactLine[];
    },
  });

  const [draft, setDraft] = useState<Record<string, Record<string, string>>>({});
  useEffect(() => {
    setDraft(Object.fromEntries(lines.map((l) => [String(l.line), Object.fromEntries(l.fields.map((f) => [f.key, f.value ?? '']))])));
  }, [lines]);

  const save = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('set_contract_line_facts' as never, { p_contract_id: contractId, p_line_facts: draft } as never);
      if (error) throw error;
      return data as SetAnswer;
    },
    onSuccess: (a) => {
      qc.invalidateQueries({ queryKey: ['contract-order-facts', contractId] });
      qc.invalidateQueries({ queryKey: ['contract', contractId] });
      qc.invalidateQueries({ queryKey: ['contract-appendices', contractId] });
      const left = (a.left_as_written ?? []).map((d) => d.label).filter(Boolean);
      if (!a.changed) toast.message('Nothing changed');
      else if (left.length > 0) toast.warning(`Saved. Edited by hand since the draft, so not rewritten: ${left.join(', ')} — write the values in there.`);
      else toast.success('Saved, and written into the agreement');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (lines.length === 0) return null;
  const set = (line: number, key: string, value: string) =>
    setDraft((prev) => ({ ...prev, [String(line)]: { ...(prev[String(line)] ?? {}), [key]: value } }));

  return (
    <Card data-testid="contract-order-facts">
      <CardHeader>
        <CardTitle className="text-base">Known at the order</CardTitle>
        <p className="text-sm text-muted-foreground">
          {isDraft
            ? 'What the products ask for when they are ordered. Saved values are written into the agreement, and each service starts with them.'
            : 'What the agreement was sent with. Give a service its details on the service itself.'}
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {lines.map((l) => (
          <div key={l.line} className="space-y-2">
            <p className="text-sm font-medium">{l.line}. {l.name ?? l.product}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {l.fields.map((f) => {
                const id = `fact-${l.line}-${f.key}`;
                const value = draft[String(l.line)]?.[f.key] ?? '';
                return (
                  <div key={f.key} className="space-y-1.5">
                    <Label htmlFor={id} className="text-xs text-muted-foreground">{f.label}{f.required ? ' *' : ''}</Label>
                    {f.type === 'choice' ? (
                      <Select disabled={!isDraft} value={value || NOT_DECIDED} onValueChange={(v) => set(l.line, f.key, v === NOT_DECIDED ? '' : v)}>
                        <SelectTrigger id={id}><SelectValue placeholder="Not decided" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NOT_DECIDED}>Not decided</SelectItem>
                          {(f.options ?? []).map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        id={id}
                        disabled={!isDraft}
                        type={f.type === 'date' ? 'date' : f.type === 'number' ? 'number' : 'text'}
                        value={value}
                        onChange={(e) => set(l.line, f.key, e.target.value)}
                        placeholder={f.required ? 'Needed before the agreement is sent' : 'Optional'}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
        {isDraft && (
          <Button size="sm" onClick={() => save.mutate()} disabled={save.isPending}>
            <Save className="mr-1.5 h-4 w-4" />Save
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
