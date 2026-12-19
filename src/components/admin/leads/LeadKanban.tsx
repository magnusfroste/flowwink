/**
 * LeadKanban — drag-drop board for contacts, columns sourced from
 * pipeline_stages where entity_type='lead'. Drops set leads.stage_id; the
 * sync_lead_stage trigger keeps the legacy leads.status enum in lockstep.
 */
import { useState } from 'react';
import {
  DndContext, DragOverlay, closestCorners, KeyboardSensor, PointerSensor,
  useSensor, useSensors, DragStartEvent, DragEndEvent, useDroppable,
} from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Users } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { usePipelineStages, getStageColor, type PipelineStage } from '@/hooks/usePipelineStages';
import type { LeadWithCompany } from '@/hooks/useLeads';
import { NextStepChip } from '@/components/admin/crm/NextStepChip';
import { LostReasonDialog } from '@/components/admin/crm/LostReasonDialog';
import { OwnerChip } from '@/components/admin/OwnerChip';
import { TagChips } from '@/components/admin/crm/TagChips';

interface Props {
  leads: LeadWithCompany[];
  isLoading?: boolean;
  onLeadClick?: (id: string) => void;
}

export function LeadKanban({ leads, isLoading, onLeadClick }: Props) {
  const { data: stages = [], isLoading: stagesLoading } = usePipelineStages('lead');
  const qc = useQueryClient();
  const [activeId, setActiveId] = useState<string | null>(null);
  // Pending drop onto a lost stage — held until the reason dialog resolves.
  const [pendingLost, setPendingLost] = useState<{ id: string; stage_id: string; status: string } | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const stageByKey = new Map(stages.map(s => [s.key, s]));
  const stageById = new Map(stages.map(s => [s.id, s]));

  const leadStageId = (l: LeadWithCompany): string | null => {
    const anyL = l as LeadWithCompany & { stage_id?: string | null };
    if (anyL.stage_id && stageById.has(anyL.stage_id)) return anyL.stage_id;
    const byKey = stageByKey.get(l.status as string);
    return byKey ? byKey.id : null;
  };

  const updateStage = useMutation({
    mutationFn: async (input: {
      id: string; stage_id: string; status: string;
      lost_reason?: string | null; lost_note?: string | null;
    }) => {
      const isLost = stageById.get(input.stage_id)?.is_lost || input.status === 'lost';
      // RLS-denied updates return success with 0 rows — count them, or the card
      // sits in its new column until the refetch snaps it back with no error.
      const { data, error } = await supabase
        .from('leads')
        .update({
          stage_id: input.stage_id,
          status: input.status as never,
          // Lost discipline: store reason+note on the lost transition,
          // clear them whenever the lead moves to a non-lost stage (re-open).
          lost_reason: isLost ? (input.lost_reason ?? null) : null,
          lost_note: isLost ? (input.lost_note ?? null) : null,
        })
        .eq('id', input.id)
        .select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('Nothing was updated — you may not have permission, or the contact is gone.');
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leads'] });
      qc.invalidateQueries({ queryKey: ['lead'] });
      qc.invalidateQueries({ queryKey: ['leadStats'] });
    },
    onError: (e: Error) => toast.error(`Failed to update stage: ${e.message}`),
  });

  const byStage: Record<string, LeadWithCompany[]> = {};
  for (const s of stages) byStage[s.id] = [];
  // Contacts whose stage/status maps to no configured stage must stay visible —
  // otherwise the board silently hides real records (looked like "empty CRM").
  const unstaged: LeadWithCompany[] = [];
  for (const l of leads) {
    const sid = leadStageId(l);
    if (sid) (byStage[sid] ??= []).push(l);
    else unstaged.push(l);
  }

  const activeLead = activeId ? leads.find(l => l.id === activeId) : null;

  const handleDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    setActiveId(null);
    if (!over) return;
    const lead = leads.find(l => l.id === active.id);
    if (!lead) return;
    let target = stageById.get(over.id as string);
    if (!target) {
      const t = leads.find(l => l.id === over.id);
      if (t) {
        const sid = leadStageId(t);
        if (sid) target = stageById.get(sid);
      }
    }
    if (!target) return;
    const current = leadStageId(lead);
    if (current === target.id) return;
    const currentIsLost = current ? stageById.get(current)?.is_lost : lead.status === 'lost';
    if (target.is_lost && !currentIsLost) {
      // Ask for a lost reason before committing the move (Odoo lost discipline).
      setPendingLost({ id: lead.id, stage_id: target.id, status: target.key });
      return;
    }
    updateStage.mutate({ id: lead.id, stage_id: target.id, status: target.key });
  };

  if (isLoading || stagesLoading) {
    return (
      <div className="flex gap-4 overflow-x-auto pb-4">
        {[1, 2, 3, 4].map(i => (
          <div key={i} className="min-w-[260px] flex-1">
            <Skeleton className="h-[300px]" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={(e: DragStartEvent) => setActiveId(e.active.id as string)}
      onDragEnd={handleDragEnd}
    >
      <div className="flex gap-4 overflow-x-auto pb-4">
        {unstaged.length > 0 && (
          <LeadColumn
            stage={{ id: '__unstaged__', key: '__unstaged__', name: 'Unassigned', sort_order: -1, is_lost: false, is_won: false, fold: false } as PipelineStage}
            index={-1}
            leads={unstaged}
            onLeadClick={onLeadClick}
          />
        )}
        {stages.map((stage, idx) => (
          <LeadColumn
            key={stage.id}
            stage={stage}
            index={idx}
            leads={byStage[stage.id] ?? []}
            onLeadClick={onLeadClick}
          />
        ))}
      </div>
      <DragOverlay>
        {activeLead && (
          <Card className="shadow-lg ring-2 ring-primary opacity-90 w-[260px]">
            <CardContent className="p-3">
              <p className="font-medium text-sm">{activeLead.name || activeLead.email}</p>
              {activeLead.companies?.name && (
                <p className="text-xs text-muted-foreground">{activeLead.companies.name}</p>
              )}
            </CardContent>
          </Card>
        )}
      </DragOverlay>
      <LostReasonDialog
        open={!!pendingLost}
        entityLabel="contact"
        isPending={updateStage.isPending}
        onCancel={() => setPendingLost(null)}
        onConfirm={(reason, note) => {
          if (!pendingLost) return;
          updateStage.mutate(
            { ...pendingLost, lost_reason: reason, lost_note: note || null },
            { onSettled: () => setPendingLost(null) },
          );
        }}
      />
    </DndContext>
  );
}

/** Cards a column draws before "Show more" — a column of a thousand cards is a page nobody scrolls. */
export const COLUMN_PAGE = 50;

/** A folded stage (Lost, by default) is opened by a click and remembered per browser. */
function useUnfolded(stageId: string) {
  const key = `lead-board:unfolded:${stageId}`;
  const [open, setOpen] = useState<boolean>(() => {
    try { return localStorage.getItem(key) === '1'; } catch { return false; }
  });
  const set = (v: boolean) => {
    setOpen(v);
    try { if (v) localStorage.setItem(key, '1'); else localStorage.removeItem(key); } catch { /* blocked storage: not remembered */ }
  };
  return [open, set] as const;
}

function LeadColumn({
  stage, index, leads, onLeadClick,
}: { stage: PipelineStage; index: number; leads: LeadWithCompany[]; onLeadClick?: (id: string) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });
  const [unfolded, setUnfolded] = useUnfolded(stage.id);
  const [shown, setShown] = useState(COLUMN_PAGE);

  // Folded: the stage's name and count only, as a narrow strip. A card can
  // still be dropped on it (a lost reason is asked for); a click opens it.
  if (stage.fold && !unfolded) {
    return (
      <div ref={setNodeRef} className="w-12 shrink-0">
        <button
          type="button"
          onClick={() => setUnfolded(true)}
          className={cn(
            'flex h-full min-h-[200px] w-full flex-col items-center gap-3 rounded-lg border bg-card py-3 text-muted-foreground hover:text-foreground',
            isOver && 'ring-2 ring-primary bg-primary/5',
          )}
          aria-label={`Show ${stage.name} (${leads.length})`}
          title={`Show ${stage.name}`}
        >
          <span className="text-xs tabular-nums">{leads.length}</span>
          <span className="text-xs font-medium [writing-mode:vertical-rl] rotate-180">{stage.name}</span>
        </button>
      </div>
    );
  }

  const visible = leads.slice(0, shown);
  return (
    <div className="flex min-w-[260px] max-w-[300px] flex-1 flex-col">
      <Card className={cn('flex h-full max-h-[calc(100vh-14rem)] flex-col', isOver && 'ring-2 ring-primary bg-primary/5')}>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Badge className={getStageColor(stage, index)} variant="secondary">{stage.name}</Badge>
            <span className="text-xs font-normal text-muted-foreground">{leads.length}</span>
            {stage.fold && (
              <button
                type="button"
                onClick={() => setUnfolded(false)}
                className="ml-auto text-xs font-normal text-muted-foreground hover:text-foreground"
              >
                Fold
              </button>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent ref={setNodeRef} className="flex-1 space-y-2 min-h-[200px] overflow-y-auto">
          <SortableContext items={visible.map(l => l.id)} strategy={verticalListSortingStrategy}>
            {leads.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                <Users className="h-6 w-6 mb-2 opacity-40" />
                <p className="text-xs">No contacts</p>
              </div>
            ) : (
              visible.map(l => <LeadCardDraggable key={l.id} lead={l} onClick={() => onLeadClick?.(l.id)} />)
            )}
          </SortableContext>
          {leads.length > shown && (
            <button
              type="button"
              onClick={() => setShown((n) => n + COLUMN_PAGE)}
              className="w-full py-2 text-xs text-muted-foreground hover:text-foreground"
            >
              Show {Math.min(COLUMN_PAGE, leads.length - shown)} more of {leads.length - shown}
            </button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function LeadCardDraggable({ lead, onClick }: { lead: LeadWithCompany; onClick?: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: lead.id });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 };
  return (
    <Card
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={onClick}
      className="cursor-grab active:cursor-grabbing hover:shadow-sm transition-shadow"
    >
      <CardContent className="p-3 space-y-1">
        {/* The wall reads at a distance: who, where, who owns it, what it is
            tagged, and whether the next step is planned, due or overdue. */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium truncate">{lead.name || lead.email}</p>
            {lead.companies?.name && (
              <p className="text-xs text-muted-foreground truncate">{lead.companies.name}</p>
            )}
          </div>
          <OwnerChip entity="leads" recordId={lead.id} ownerId={lead.assigned_to} compact />
        </div>
        {lead.score != null && (
          <p className="text-xs text-muted-foreground">Score {lead.score}</p>
        )}
        <TagChips tags={(lead as LeadWithCompany & { tags?: string[] | null }).tags} />
        <NextStepChip leadId={lead.id} />
      </CardContent>
    </Card>
  );
}
