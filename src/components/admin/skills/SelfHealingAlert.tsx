import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ShieldAlert, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { skillInWords } from '@/lib/approval-subject';

export function SelfHealingAlert() {
  const queryClient = useQueryClient();
  // Only an admin can turn a skill back on (agent_skills is the admin's to
  // write), so only an admin is told (2026-12-22).
  const { isAdmin } = useAuth();

  // What the platform quarantined — read from the row itself
  // (quarantined_at, 20261105100000), not re-derived from activity streaks:
  // self-healing counts only skill faults, and FlowPilot's skill_disable
  // quarantines too. An instance without the column shows nothing.
  const { data: disabledSkills = [] } = useQuery({
    queryKey: ['self-healed-skills'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('agent_skills')
        .select('id, name, description, quarantine_reason, quarantined_at')
        .eq('enabled', false)
        .not('quarantined_at', 'is', null)
        .order('quarantined_at', { ascending: false });
      if (error) return [];
      return data ?? [];
    },
    refetchInterval: 60_000,
    enabled: isAdmin,
  });

  const reEnableSkill = useMutation({
    mutationFn: async (skillName: string) => {
      // Back in the catalog: enabling lifts the quarantine (trigger), and
      // the skill sync restores a seed's declared mcp_exposed:false.
      const { error } = await supabase
        .from('agent_skills')
        .update({ enabled: true, mcp_exposed: true })
        .eq('name', skillName);
      if (error) throw error;
      await supabase
        .from('agent_automations')
        .update({ enabled: true, last_error: null })
        .eq('skill_name', skillName);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['self-healed-skills'] });
      queryClient.invalidateQueries({ queryKey: ['agent-skills'] });
      toast.success('Turned back on');
    },
    onError: (e: Error) => toast.error('Could not turn it back on', { description: e.message }),
  });

  if (!isAdmin || disabledSkills.length === 0) return null;

  return (
    <Alert variant="destructive" className="border-destructive/30 bg-destructive/5">
      <ShieldAlert className="h-4 w-4" />
      <AlertTitle className="text-sm font-semibold">
        {disabledSkills.length === 1 ? 'Something the agents do was paused' : `${disabledSkills.length} things the agents do were paused`}
      </AlertTitle>
      <AlertDescription className="mt-1 space-y-2">
        <p className="text-xs">
          It kept failing, or an agent found it broken, so it was stopped. No agent uses it until you turn it back on —
          do that once the cause is fixed.
        </p>
        <div className="flex flex-wrap gap-2">
          {disabledSkills.map((s: any) => (
            <span key={s.id} className="inline-flex items-center gap-1.5">
              <Badge variant="outline" className="text-xs border-destructive/30" title={s.quarantine_reason ?? undefined}>
                {skillInWords(s.name)}
              </Badge>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-xs gap-1"
                onClick={() => reEnableSkill.mutate(s.name)}
                disabled={reEnableSkill.isPending}
              >
                <RotateCcw className="h-3 w-3" /> Turn back on
              </Button>
            </span>
          ))}
        </div>
      </AlertDescription>
    </Alert>
  );
}
