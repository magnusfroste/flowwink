import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Play, Pencil, Trash2 } from 'lucide-react';
import {
  useReconciliationRules,
  useSaveReconciliationRule,
  useDeleteReconciliationRule,
  useApplyReconciliationRules,
  type ReconciliationRule,
  type MatchField,
  type MatchType,
} from '@/hooks/useReconciliationRules';
import { useAccountingTemplates } from '@/hooks/useAccounting';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { codeInWords } from '@/lib/code-in-words';
import { confirmAction } from "@/lib/confirm-action";

interface Draft {
  id?: string;
  name: string;
  priority: number;
  match_field: MatchField;
  match_type: MatchType;
  pattern: string;
  suggested_template_id: string;
  suggested_account_code: string;
  suggested_category: string;
}

const NO_TEMPLATE = '__none__';

const emptyDraft = (): Draft => ({
  name: '',
  priority: 100,
  match_field: 'counterparty',
  match_type: 'contains',
  pattern: '',
  suggested_template_id: '',
  suggested_account_code: '',
  suggested_category: '',
});

const SOURCE_LABEL: Record<NonNullable<ReconciliationRule['source']>, string> = {
  manual: 'written here',
  learned: 'accepted after a booking',
  agent: 'created by an agent',
};

/**
 * "Era regler" — every standing bookkeeping decision in one list. A rule with a
 * template books (the proposal follows it, routing rule #0); a rule with only
 * an account tags. The source says who decided; the count says whether the
 * rule still earns its place.
 */
export function ReconciliationRulesPanel() {
  const { data: rules = [], isLoading } = useReconciliationRules();
  const { data: templates = [] } = useAccountingTemplates();
  const { formatDate } = usePlatformFormat();
  const save = useSaveReconciliationRule();
  const del = useDeleteReconciliationRule();
  const apply = useApplyReconciliationRules();

  const [editorOpen, setEditorOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft());

  const openCreate = () => {
    setDraft(emptyDraft());
    setEditorOpen(true);
  };
  const openEdit = (r: ReconciliationRule) => {
    setDraft({
      id: r.id,
      name: r.name,
      priority: r.priority,
      match_field: r.match_field,
      match_type: r.match_type,
      pattern: r.pattern,
      suggested_template_id: r.suggested_template_id ?? '',
      suggested_account_code: r.suggested_account_code ?? '',
      suggested_category: r.suggested_category ?? '',
    });
    setEditorOpen(true);
  };

  const canSubmit = !!draft.name.trim() && !!draft.pattern.trim()
    && (!!draft.suggested_template_id || !!draft.suggested_account_code.trim());

  const submit = async () => {
    if (!canSubmit) return;
    await save.mutateAsync({
      mode: draft.id ? 'update' : 'create',
      p_rule_id: draft.id,
      p_name: draft.name.trim(),
      p_match_field: draft.match_field,
      p_match_type: draft.match_type,
      p_pattern: draft.pattern.trim(),
      p_suggested_template_id: draft.suggested_template_id || undefined,
      p_suggested_account_code: draft.suggested_account_code.trim() || undefined,
      p_suggested_category: draft.suggested_category.trim() || undefined,
      p_priority: Number(draft.priority) || 100,
      ...(draft.id ? {} : { p_source: 'manual' as const }),
    });
    setEditorOpen(false);
  };

  const sorted = [...rules].sort((a, b) => a.priority - b.priority);
  const tagOnly = rules.filter((r) => !r.suggested_template_id).length;

  return (
    <>
      <Card className="mt-4">
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Bookkeeping rules</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              A rule with a template books the matching bank event (proposed at 90%, by itself after two confirmations).
              A rule with only an account tags it. Lower priority wins first.
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => apply.mutate()}
              disabled={apply.isPending || tagOnly === 0}
              title={tagOnly === 0 ? 'No tag-only rules — template rules are applied by the proposal itself' : undefined}
            >
              <Play className="h-4 w-4 mr-2" />
              {apply.isPending ? 'Running…' : 'Run tag rules now'}
            </Button>
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4 mr-2" />
              New rule
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-20">Priority</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Match</TableHead>
                  <TableHead>Pattern</TableHead>
                  <TableHead>Books as</TableHead>
                  <TableHead>Decided</TableHead>
                  <TableHead className="text-right">Applied</TableHead>
                  <TableHead className="w-24" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                      Loading…
                    </TableCell>
                  </TableRow>
                ) : sorted.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                      No rules yet. Book an event and answer &quot;yes&quot; when asked to book it the same way next time — or write one here.
                    </TableCell>
                  </TableRow>
                ) : (
                  sorted.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono">{codeInWords(r.priority)}</TableCell>
                      <TableCell className="font-medium">{r.name}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          <Badge variant="secondary">{r.match_field}</Badge>
                          <Badge variant="outline">{r.match_type}</Badge>
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-xs max-w-xs truncate">{r.pattern}</TableCell>
                      <TableCell className="text-sm">
                        {r.suggested_template_name ? (
                          <span className="text-foreground">{r.suggested_template_name}</span>
                        ) : r.suggested_account_code ? (
                          <span className="text-muted-foreground">tag <span className="font-mono">{r.suggested_account_code}</span>{r.suggested_category ? ` · ${r.suggested_category}` : ''}</span>
                        ) : '—'}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{SOURCE_LABEL[r.source ?? 'manual']}</TableCell>
                      <TableCell className="text-right text-xs tabular-nums text-muted-foreground">
                        {r.times_applied ?? 0}
                        {r.last_applied_at ? <span className="block">{formatDate(r.last_applied_at.slice(0, 10))}</span> : null}
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1 justify-end">
                          <Button variant="ghost" size="icon" aria-label={`Edit rule ${r.name}`} onClick={() => openEdit(r)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Delete rule ${r.name}`}
                            onClick={async () => {
                              if (await confirmAction(`Delete rule "${r.name}"?`)) del.mutate(r.id);
                            }}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{draft.id ? 'Edit rule' : 'New rule'}</DialogTitle>
            <DialogDescription>
              Match a text field on incoming bank events and say how to book them — a template books, an account only tags.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid gap-2">
              <Label htmlFor="rule-name">Name</Label>
              <Input
                id="rule-name"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="e.g. Telia → Telephony"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="rule-priority">Priority</Label>
                <Input
                  id="rule-priority"
                  type="number"
                  value={draft.priority}
                  onChange={(e) => setDraft({ ...draft, priority: Number(e.target.value) })}
                />
              </div>
              <div className="grid gap-2">
                <Label>Match field</Label>
                <Select
                  value={draft.match_field}
                  onValueChange={(v) => setDraft({ ...draft, match_field: v as MatchField })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="counterparty">Counterparty</SelectItem>
                    <SelectItem value="reference">Reference</SelectItem>
                    <SelectItem value="description">Description</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label>Match type</Label>
                <Select
                  value={draft.match_type}
                  onValueChange={(v) => setDraft({ ...draft, match_type: v as MatchType })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="contains">Contains</SelectItem>
                    <SelectItem value="equals">Equals</SelectItem>
                    <SelectItem value="regex">Regex</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="rule-pattern">Pattern</Label>
                <Input
                  id="rule-pattern"
                  value={draft.pattern}
                  onChange={(e) => setDraft({ ...draft, pattern: e.target.value })}
                  placeholder="e.g. TELIA"
                />
              </div>
            </div>
            <div className="grid gap-2">
              <Label>Book with template</Label>
              <Select
                value={draft.suggested_template_id || NO_TEMPLATE}
                onValueChange={(v) => setDraft({ ...draft, suggested_template_id: v === NO_TEMPLATE ? '' : v })}
              >
                <SelectTrigger><SelectValue placeholder="Pick a template" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_TEMPLATE}>No template — tag only</SelectItem>
                  {templates.map((t) => (
                    <SelectItem key={t.id} value={t.id}>{t.template_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                With a template the proposal follows the rule and the event is booked with these lines.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="rule-account">Tag account code (optional)</Label>
                <Input
                  id="rule-account"
                  value={draft.suggested_account_code}
                  onChange={(e) => setDraft({ ...draft, suggested_account_code: e.target.value })}
                  placeholder="e.g. 6541"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="rule-category">Category (optional)</Label>
                <Input
                  id="rule-category"
                  value={draft.suggested_category}
                  onChange={(e) => setDraft({ ...draft, suggested_category: e.target.value })}
                  placeholder="e.g. Marketing"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditorOpen(false)}>Cancel</Button>
            <Button onClick={submit} disabled={save.isPending || !canSubmit}>
              {save.isPending ? 'Saving…' : draft.id ? 'Save changes' : 'Create rule'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
