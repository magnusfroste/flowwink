import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, Power, PowerOff, RefreshCw } from "lucide-react";
import { 
  FileText, 
  BookOpen, 
  MessageSquare, 
  Mail, 
  Inbox, 
  Database, 
  LayoutGrid, 
  Image,
  Sparkles,
  Lock,
  UserCheck,
  Briefcase,
  Building2,
  Package,
  ShoppingCart,
  Library,
  Headphones,
  CalendarDays,
  BarChart3,
  Video,
  Target,
  FileUser,
  Network,
  Megaphone,
  Snowflake,
  FileSignature,
  FolderOpen,
  FolderKanban,
  Factory,
  Zap,
} from "lucide-react";

import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useModules, useUpdateModules, defaultModulesSettings, type ModulesSettings } from "@/hooks/useModules";
import { useModuleStats } from "@/hooks/useModuleStats";
import { ModuleCard } from "@/components/admin/modules/ModuleCard";
import { EdgeFunctionUsageCard } from "@/components/admin/modules/EdgeFunctionUsageCard";
import { edgeFunctionUsage } from "@/lib/edge-function-registry";
import { moduleRegistry } from "@/lib/module-registry";
import { bootstrapModule } from "@/lib/module-bootstrap";
import { switchModulesFromAdmin } from "@/lib/module-switch";
import { useQueryClient } from "@tanstack/react-query";
import { LEGACY_MODULE_DEPENDENCIES } from "@/lib/module-dependencies";
import { bootstrapPlatform } from "@/lib/platform-seeds";
import { supabase } from "@/integrations/supabase/client";
import instanceManifest from "../../../supabase/seed/instance-manifest.json";
import { runWithConcurrency } from "@/lib/run-with-concurrency";
import { useToast } from "@/hooks/use-toast";
import '@/lib/module-bootstraps'; // Register all module bootstraps
import { countOf } from '@/lib/count-words';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  FileText,
  BookOpen,
  MessageSquare,
  Mail,
  Inbox,
  Database,
  LayoutGrid,
  Image,
  UserCheck,
  Briefcase,
  Building2,
  Package,
  ShoppingCart,
  Library,
  Headphones,
  CalendarDays,
  BarChart3,
  Video,
  Target,
  FileUser,
  Network,
  Megaphone,
  Snowflake,
  FileSignature,
  FolderOpen,
  FolderKanban,
  Factory,
};

const CATEGORY_LABELS: Record<string, string> = {
  content: "Content",
  data: "Data",
  communication: "Communication",
  system: "System",
  insights: "Insights",
};

const CATEGORY_ORDER = ["content", "communication", "data", "insights", "system"];

// Module dependencies - key depends on value.
// Most edges are derived from each module's `requires` field on its
// defineModule manifest (see src/lib/module-def.ts); LEGACY_MODULE_DEPENDENCIES
// covers modules that don't yet self-describe theirs.
function buildModuleDependencies(): Partial<Record<keyof ModulesSettings, keyof ModulesSettings>> {
  const map = { ...LEGACY_MODULE_DEPENDENCIES } as Partial<Record<keyof ModulesSettings, keyof ModulesSettings>>;
  for (const mod of moduleRegistry.list()) {
    const def = moduleRegistry.get(mod.id) as { requires?: (keyof ModulesSettings)[] } | undefined;
    const requires = def?.requires;
    if (requires && requires.length > 0) {
      // Today the toggle UI tracks one parent per child — pick the first.
      // Multi-parent support arrives when we move to a real graph view.
      map[mod.id as keyof ModulesSettings] = requires[0];
    }
  }
  return map;
}

const MODULE_DEPENDENCIES = buildModuleDependencies();

export default function ModulesPage() {
  const { data: modules, isLoading } = useModules();
  const { data: stats } = useModuleStats();
  const updateModules = useUpdateModules();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [localModules, setLocalModules] = useState<ModulesSettings | null>(null);
  const [search, setSearch] = useState("");
  const [resyncing, setResyncing] = useState(false);
  const [searchParams] = useSearchParams();
  const deepLinkModule = searchParams.get("module");

  useEffect(() => {
    if (modules) {
      setLocalModules(modules);
    }
  }, [modules]);

  const handleToggle = async (moduleId: keyof ModulesSettings, enabled: boolean) => {
    if (!localModules) return;

    const module = localModules[moduleId];
    if (module.core) return; // Cannot toggle core modules

    // ONE switch — the same code manage_modules runs on the server: the row,
    // the skills, the automations and the decision record, dependents taken
    // along on a disable and parents on an enable (module_teardowns gets the
    // automation ids, so switching back on resumes exactly what stopped).
    const sw = await switchModulesFromAdmin(localModules, enabled ? 'enable' : 'disable', [String(moduleId)]);
    if (sw.refusals.length || sw.error) {
      toast({
        title: `Could not switch ${enabled ? 'on' : 'off'} ${String(moduleId)}`,
        description: sw.refusal_text ?? sw.error ?? 'Unknown error',
        variant: 'destructive',
      });
      return;
    }
    const switched = sw.changed.map((c) => c.module as keyof ModulesSettings);
    let updated = { ...localModules };
    for (const id of switched) updated = { ...updated, [id]: { ...updated[id], enabled } };
    setLocalModules(updated);
    queryClient.invalidateQueries({ queryKey: ['site-settings', 'modules'] });

    // Bootstrap the module's data and seeds (the switch did the rest).
    if (enabled) {
      try {
        const result = await bootstrapModule(moduleId, updated);
        if (result.errors.length > 0) {
          toast({
            title: `Bootstrap completed with ${result.errors.length} error(s)`,
            description: result.errors.slice(0, 3).join(' · '),
            variant: 'destructive',
          });
        }
      } catch (err) {
        toast({
          title: `Failed to bootstrap ${String(moduleId)}`,
          description: err instanceof Error ? err.message : 'Unknown error',
          variant: 'destructive',
        });
      }

      // When FlowPilot is turned ON, reseed every already-enabled module so
      // their automations register. Run with concurrency limit (5) to avoid
      // hammering Supabase with 40+ simultaneous upserts and to surface
      // failures instead of silently swallowing them.
      if (moduleId === 'flowpilot') {
        const targets = Object.entries(updated)
          .filter(([id, config]) => id !== 'flowpilot' && config.enabled)
          .map(([id]) => id as keyof ModulesSettings);

        const results = await runWithConcurrency(targets, 5, (id) =>
          bootstrapModule(id, updated)
        );
        const failed = results.filter((r) => !r.ok || r.value.errors.length > 0);
        if (failed.length > 0) {
          const description = failed
            .slice(0, 3)
            .map((r) => {
              if (r.ok === false) {
                const msg = r.error instanceof Error ? r.error.message : 'failed';
                return `${String(r.item)}: ${msg}`;
              }
              return `${String(r.item)}: ${r.value.errors[0] ?? 'errors'}`;
            })
            .join(' · ');
          toast({
            title: `FlowPilot reseed: ${failed.length}/${targets.length} module(s) had issues`,
            description,
            variant: 'destructive',
          });
        }
      }
    } else {
      const stopped = sw.changed.flatMap((c) => c.automations_stopped ?? []);
      if (stopped.length) {
        toast({ title: `${String(moduleId)} switched off`, description: `Paused: ${stopped.slice(0, 4).join(', ')}${stopped.length > 4 ? ` +${stopped.length - 4}` : ''}. Switching it back on resumes them.` });
      }
    }
  };

  const handleAdminUIToggle = async (moduleId: keyof ModulesSettings, adminUI: boolean) => {
    if (!localModules) return;
    
    const updated = {
      ...localModules,
      [moduleId]: { ...localModules[moduleId], adminUI },
    };
    
    setLocalModules(updated);
    await updateModules.mutateAsync(updated);
  };

  // Group modules by category (with search filter)
  const q = search.trim().toLowerCase();
  const groupedModules = localModules 
    ? CATEGORY_ORDER.map(category => ({
        category,
        label: CATEGORY_LABELS[category],
        modules: Object.entries(localModules)
          .filter(([, config]) => config.category === category)
          .filter(([id, config]) => {
            if (!q) return true;
            return (
              config.name.toLowerCase().includes(q) ||
              (config.description ?? '').toLowerCase().includes(q) ||
              id.toLowerCase().includes(q)
            );
          })
          .map(([id, config]) => ({ id: id as keyof ModulesSettings, ...config }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      })).filter(group => group.modules.length > 0)
    : [];

  const visibleToggleableIds = groupedModules.flatMap(g =>
    g.modules.filter(m => !m.core).map(m => m.id)
  );

  const handleBulkToggle = async (enabled: boolean) => {
    if (!localModules || visibleToggleableIds.length === 0) return;
    // One call, every module named — the switch takes dependents and parents
    // along and refuses by name what it cannot do. Awaited, errors shown: the
    // old loop fired teardowns without waiting and swallowed every failure.
    const sw = await switchModulesFromAdmin(localModules, enabled ? 'enable' : 'disable', visibleToggleableIds.map(String));
    if (sw.refusals.length || sw.error) {
      toast({ title: `Could not switch ${enabled ? 'on' : 'off'} every module`, description: sw.refusal_text ?? sw.error ?? 'Unknown error', variant: 'destructive' });
      return;
    }
    const switched = sw.changed.map((c) => c.module as keyof ModulesSettings);
    let updated = { ...localModules };
    for (const id of switched) updated = { ...updated, [id]: { ...updated[id], enabled } };
    setLocalModules(updated);
    queryClient.invalidateQueries({ queryKey: ['site-settings', 'modules'] });
    if (enabled) {
      const results = await runWithConcurrency(switched, 5, (id) => bootstrapModule(id, updated));
      const failed = results.filter((r) => !r.ok || r.value.errors.length > 0);
      if (failed.length) toast({ title: `Bootstrap: ${failed.length}/${switched.length} module(s) had issues`, variant: 'destructive' });
    }
  };

  // The sync runs from the seeds bundled into THIS browser session's build.
  // If a newer frontend has deployed since the tab loaded, clicking sync would
  // faithfully write the OLD seeds — the exact footgun the runbook's
  // "hard-refresh first" warning guards against. Automate the guard: compare
  // the entry-script filename in the freshly served index.html against the one
  // this session actually loaded; on mismatch, reload and auto-resume the sync.
  const RESUME_SYNC_FLAG = 'flowwink-resync-after-reload';

  const runningBuildIsStale = async (): Promise<boolean> => {
    try {
      const res = await fetch(`/?bust=${Date.now()}`, { cache: 'no-store' });
      const deployed = (await res.text()).match(/\/assets\/index-[\w-]+\.js/)?.[0];
      const running = document
        .querySelector<HTMLScriptElement>('script[src*="/assets/index-"]')
        ?.getAttribute('src');
      // Vite dev serves /src/main.tsx (no match) → never stale. A fetch
      // failure also reads as fresh: the guard must not block the sync.
      if (!deployed || !running) return false;
      return !running.endsWith(deployed.split('/').pop()!);
    } catch {
      return false;
    }
  };

  useEffect(() => {
    if (sessionStorage.getItem(RESUME_SYNC_FLAG) && localModules) {
      sessionStorage.removeItem(RESUME_SYNC_FLAG);
      toast({ title: 'Fresh build loaded — resuming skill sync' });
      void handleResyncAll();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localModules]);

  // Re-bootstrap every enabled module from the current code seeds. This is the
  // durable fix for skill drift: bootstrapModule() refreshes ALL definition
  // fields (description, tool_definition, handler, …) from src/lib/modules/*,
  // so improvements that shipped in code but never re-ran bootstrap on this
  // instance get synced. Run after a deploy on each instance.
  const handleResyncAll = async () => {
    if (!localModules) return;
    if (await runningBuildIsStale()) {
      sessionStorage.setItem(RESUME_SYNC_FLAG, '1');
      toast({
        title: 'A newer build is deployed — reloading first',
        description: 'Syncing from a stale tab would write outdated skill seeds. The sync resumes automatically after reload.',
      });
      window.location.reload();
      return;
    }
    setResyncing(true);
    try {
      const targets = Object.entries(localModules)
        .filter(([, config]) => config.enabled)
        .map(([id]) => id as keyof ModulesSettings);
      const results = await runWithConcurrency(targets, 5, (id) => bootstrapModule(id, localModules));
      // Always re-seed platform-level skills & automations (Daily Briefing, etc).
      // These aren't owned by any module and must exist on every instance.
      await bootstrapPlatform().catch((err) => {
        console.warn('[ModulesPage] Platform seed refresh failed (non-fatal):', err);
      });
      const failed = results.filter((r) => !r.ok || r.value.errors.length > 0);
      if (failed.length > 0) {
        toast({
          title: `Synced ${targets.length - failed.length}/${countOf(targets.length, 'module')} — ${failed.length} had issues`,
          description: failed.slice(0, 3).map((r) => r.ok === false
            ? `${String(r.item)}: ${r.error instanceof Error ? r.error.message : 'failed'}`
            : `${String(r.item)}: ${r.value.errors[0] ?? 'errors'}`).join(' · '),
          variant: 'destructive',
        });
      } else {
        // Stamp the instance with the seed-bundle version that was just applied.
        // instance_sync_status() returns this stamp; the Instance Sync card
        // compares it against its own bundled manifest — an exact answer to
        // "are this instance's skills from the current build?". Only stamped on
        // a fully clean sync; a partial sync must keep reading as out-of-date.
        await supabase.from('site_settings').upsert({
          key: 'instance_manifest_stamp',
          value: {
            seed_hash: instanceManifest.layers.skills.seed_hash,
            skill_count: instanceManifest.layers.skills.skill_count,
            stamped_at: new Date().toISOString(),
          },
        } as never, { onConflict: 'key' }).then(({ error }) => {
          if (error) console.warn('[ModulesPage] manifest stamp failed (non-fatal):', error.message);
        });
        toast({ title: `Synced skills from code for all ${targets.length} enabled modules` });
      }
    } finally {
      setResyncing(false);
    }
  };

  const enabledCount = localModules 
    ? Object.values(localModules).filter(m => m.enabled).length 
    : 0;
  const totalCount = Object.keys(defaultModulesSettings).length;
  const registeredModules = moduleRegistry.list();

  const enabledModuleIds = localModules
    ? (Object.entries(localModules)
        .filter(([, m]) => m.enabled)
        .map(([id]) => id) as (keyof ModulesSettings)[])
    : [];
  const moduleNames = localModules
    ? (Object.fromEntries(
        Object.entries(localModules).map(([id, m]) => [id, m.name]),
      ) as Partial<Record<keyof ModulesSettings, string>>)
    : {};

  return (
    <AdminLayout>
      <div className="space-y-8">
        <AdminPageHeader
          title="Modules"
          description="Enable and disable features as needed. Disabled modules are hidden from the sidebar."
        />

        {/* Summary Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="bg-gradient-to-br from-primary/5 to-primary/10 border-primary/20">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
                  <Sparkles className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{enabledCount} / {totalCount}</p>
                  <p className="text-sm text-muted-foreground">modules active</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-muted">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="h-12 w-12 rounded-xl bg-muted flex items-center justify-center">
                  <Database className="h-6 w-6 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{registeredModules.length}</p>
                  <p className="text-sm text-muted-foreground">with API contracts</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-muted">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="h-12 w-12 rounded-xl bg-muted flex items-center justify-center">
                  <Lock className="h-6 w-6 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-2xl font-bold">
                    {localModules ? Object.values(localModules).filter(m => m.core).length : 0}
                  </p>
                  <p className="text-sm text-muted-foreground">core modules</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {(() => {
            const usage = edgeFunctionUsage(enabledModuleIds);
            const accent = usage.withinFree
              ? 'bg-muted text-muted-foreground'
              : 'bg-amber-500/10 text-warning';
            return (
              <a
                href="#edge-functions-usage"
                className="block"
                title="Jump to Edge Functions Usage"
              >
                <Card className="border-muted hover:border-primary/30 transition-colors cursor-pointer">
                  <CardContent className="pt-6">
                    <div className="flex items-center gap-4">
                      <div className={`h-12 w-12 rounded-xl flex items-center justify-center ${accent}`}>
                        <Zap className="h-6 w-6" />
                      </div>
                      <div>
                        <p className="text-2xl font-bold">
                          {usage.required} / {usage.freeLimit}
                        </p>
                        <p className="text-sm text-muted-foreground">edge functions</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </a>
            );
          })()}
        </div>



        {/* Registry Info */}
        <div className="rounded-lg border border-dashed border-muted-foreground/30 bg-muted/20 p-4">
          <div className="flex items-start gap-3">
            <Badge variant="outline" className="mt-0.5">Module Registry</Badge>
            <div className="text-sm text-muted-foreground">
              <p>
                Modules with API contracts can receive content from Content Hub campaigns, 
                external webhooks, and the programmatic registry API. 
                See <code className="bg-muted px-1 py-0.5 rounded text-xs">docs/MODULE-API.md</code> for integration details.
              </p>
            </div>
          </div>
        </div>

        {/* Deploy-layer awareness */}
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4">
          <div className="flex items-start gap-3">
            <Badge variant="outline" className="mt-0.5 border-amber-500/50 text-amber-700 dark:text-amber-400">Deploy note</Badge>
            <div className="text-sm text-muted-foreground space-y-1">
              <p className="text-foreground">
                Enabling a module flips its flag and seeds its skills — but the underlying capability needs <strong>three deploy layers</strong> in place on this instance:
              </p>
              <ul className="list-disc list-inside ml-1 space-y-0.5">
                <li><strong>Migrations</strong> — DB tables/RPCs the module's <code className="text-xs bg-muted px-1 rounded">db:</code> handlers call.</li>
                <li><strong>Edge functions</strong> — anything the module's <code className="text-xs bg-muted px-1 rounded">edge:</code> handlers points to (see Edge Functions Usage below).</li>
                <li><strong>Frontend</strong> — admin pages/blocks the module ships (rolls out via the next frontend deploy).</li>
              </ul>
              <p>
                Migrations and edge functions are <strong>not</strong> auto-deployed when you enable a module — you must run <code className="text-xs bg-muted px-1 rounded">supabase db push</code> + <code className="text-xs bg-muted px-1 rounded">supabase functions deploy</code> for new or updated modules, then click <em>Sync skills from code</em> to refresh skill definitions. The frontend deploys separately. Full runbook: <code className="text-xs bg-muted px-1 rounded">docs/operators/provisioning-and-updates.md</code>.
              </p>
            </div>
          </div>
        </div>


        {/* Search + bulk actions */}
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search modules by name, description…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleBulkToggle(true)}
            disabled={updateModules.isPending || visibleToggleableIds.length === 0}
          >
            <Power className="h-3.5 w-3.5 mr-1.5" />
            Enable {search ? 'matching' : 'all'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleBulkToggle(false)}
            disabled={updateModules.isPending || visibleToggleableIds.length === 0}
          >
            <PowerOff className="h-3.5 w-3.5 mr-1.5" />
            Disable {search ? 'matching' : 'all'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleResyncAll}
            disabled={resyncing || !localModules}
            title="Re-bootstrap every enabled module from code — syncs skill descriptions, tool definitions and handlers. Run after a deploy."
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${resyncing ? 'animate-spin' : ''}`} />
            {resyncing ? 'Syncing…' : 'Sync skills from code'}
          </Button>
        </div>

        {/* Module Groups */}
        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-40" />
            ))}
          </div>
        ) : (
          <div className="space-y-8">
            {groupedModules.map(group => (
              <div key={group.category}>
                <h2 className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-4">
                  {group.label}
                </h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {group.modules.map(module => {
                    const IconComponent = ICON_MAP[module.icon] || FileText;
                    const dependency = MODULE_DEPENDENCIES[module.id];
                    
                    return (
                      <ModuleCard
                        key={module.id}
                        moduleId={module.id}
                        config={module}
                        isEnabled={module.enabled}
                        isCore={!!module.core}
                        dependsOn={dependency}
                        dependsOnName={dependency ? localModules?.[dependency]?.name : undefined}
                        stats={stats?.[module.id]}
                        onToggle={(enabled) => handleToggle(module.id, enabled)}
                        onAdminUIToggle={module.autonomy === 'agent-capable' ? (adminUI) => handleAdminUIToggle(module.id, adminUI) : undefined}
                        isUpdating={updateModules.isPending}
                        IconComponent={IconComponent}
                        autoOpen={deepLinkModule === module.id}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Edge function footprint vs Supabase Free tier — detailed breakdown */}
        <div id="edge-functions-usage" className="scroll-mt-20">
          <EdgeFunctionUsageCard enabledModuleIds={enabledModuleIds} moduleNames={moduleNames} />
        </div>
      </div>
    </AdminLayout>
  );
}
