import { useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import type { AppRole } from '@/types/cms';

export type RoleModuleAccessMap = Partial<Record<AppRole, Set<string>>>;

/**
 * Reads the role → module access matrix from `role_module_access`.
 * Returns a map keyed by role with a Set of module_ids.
 *
 * Admin is implicit (sees everything) — not stored in this table.
 */
export function useRoleModuleAccess() {
  return useQuery({
    queryKey: ['role-module-access'],
    queryFn: async (): Promise<RoleModuleAccessMap> => {
      const { data, error } = await supabase
        .from('role_module_access')
        .select('role, module_id');
      if (error) throw error;
      const map: RoleModuleAccessMap = {};
      (data ?? []).forEach((row) => {
        const r = row.role as AppRole;
        if (!map[r]) map[r] = new Set<string>();
        map[r]!.add(row.module_id);
      });
      return map;
    },
    staleTime: 60 * 1000,
  });
}

export type AccessLevel = 'view' | 'manage';
export type RoleModuleLevelMap = Partial<Record<AppRole, Map<string, AccessLevel>>>;

/**
 * The same matrix with each grant's level (2026-12-18): 'view' reads a
 * module, 'manage' runs it. `useRoleModuleAccess` answers "may this role
 * reach the module at all" (menu, routes, reads); this answers "may it change
 * anything there". Shares the query-key prefix, so one invalidation refreshes
 * both.
 */
export function useRoleModuleLevels() {
  return useQuery({
    queryKey: ['role-module-access', 'levels'],
    queryFn: async (): Promise<RoleModuleLevelMap> => {
      const { data, error } = await supabase
        .from('role_module_access')
        .select('role, module_id, access_level' as 'role, module_id');
      if (error) throw error;
      const map: RoleModuleLevelMap = {};
      ((data ?? []) as Array<{ role: string; module_id: string; access_level?: string }>).forEach((row) => {
        const r = row.role as AppRole;
        if (!map[r]) map[r] = new Map<string, AccessLevel>();
        map[r]!.set(row.module_id, row.access_level === 'view' ? 'view' : 'manage');
      });
      return map;
    },
    staleTime: 60 * 1000,
  });
}

/**
 * Client-side mirror of the DB's two questions: `canAccess` is
 * can_view_module() (any grant — reach and read), `canManage` is
 * can_access_module() (a 'manage' grant — write). Admin passes both.
 *
 * UI-gating ONLY (which buttons/actions to render) — the server re-checks on
 * every access via RLS policies and edge-function gates. Rollsvepet #102: use
 * THIS instead of hardcoded `roles: [...]` lists next to a moduleId — a
 * shadow role list next to the matrix always drifts.
 */
export function useModuleAccess() {
  const { isAdmin, roles } = useAuth();
  const { data: accessMap } = useRoleModuleAccess();
  const { data: levels } = useRoleModuleLevels();
  /** Reach the module: see its pages and read its data (a 'view' or 'manage' grant) — can_view_module(). */
  const canAccess = useCallback(
    (moduleId: string): boolean => {
      if (isAdmin) return true;
      if (!accessMap) return false; // not loaded yet — fail closed, UI fills in
      return roles.some((r) => accessMap[r as AppRole]?.has(moduleId) ?? false);
    },
    [isAdmin, roles, accessMap],
  );
  /** Run the module: create, send, pay, delete (a 'manage' grant) — can_access_module(). */
  const canManage = useCallback(
    (moduleId: string): boolean => {
      if (isAdmin) return true;
      if (!levels) return false;
      return roles.some((r) => levels[r as AppRole]?.get(moduleId) === 'manage');
    },
    [isAdmin, roles, levels],
  );
  return { canAccess, canManage, isAdmin };
}

export function useToggleRoleModuleAccess() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async ({
      role,
      moduleId,
      grant,
      level,
    }: {
      role: AppRole;
      moduleId: string;
      grant: boolean;
      /** Set the level of a grant (granting it if absent). */
      level?: AccessLevel;
    }) => {
      if (grant && level) {
        const { data, error } = await supabase
          .from('role_module_access')
          .upsert({ role, module_id: moduleId, access_level: level } as never, { onConflict: 'role,module_id' })
          .select('id');
        if (error) throw error;
        if (!data?.length) throw new Error('The level was not saved — only an admin can change role permissions.');
      } else if (grant) {
        const { error } = await supabase
          .from('role_module_access')
          .insert({ role, module_id: moduleId });
        // Ignore unique violation — already granted
        if (error && !String(error.message).includes('duplicate')) throw error;
      } else {
        const { error } = await supabase
          .from('role_module_access')
          .delete()
          .eq('role', role)
          .eq('module_id', moduleId);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['role-module-access'] });
    },
    onError: (e: Error) => {
      toast({
        title: 'Failed to update access',
        description: e.message,
        variant: 'destructive',
      });
    },
  });
}
