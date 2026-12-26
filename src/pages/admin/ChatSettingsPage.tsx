import { useState, useEffect, useMemo } from 'react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { useChatSettings, useUpdateChatSettings, ChatSettings, ChatAiProvider, defaultChatSettings } from '@/hooks/useSiteSettings';
import { useUiTextSettings, useUpdateUiTextSettings, useSystemAiSettings, type SystemAiProvider } from '@/hooks/useSiteSettings';
import { isCatalogProvider, SYSTEM_AI_MODEL_FIELDS } from '@/lib/ai-model-catalog';
import { usePages } from '@/hooks/usePages';
import { useKbArticles, useKbStats } from '@/hooks/useKnowledgeBase';
import { useChatFeedbackStats, useChatFeedbackList, useKbArticlesNeedingImprovement, exportFeedbackForFineTuning } from '@/hooks/useChatFeedback';
import { useChatAnalytics, useChatAnalyticsTrend } from '@/hooks/useChatAnalytics';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Loader2, Save, Cloud, Server, Webhook, Shield, Database, BookOpen, FileText, HelpCircle, ExternalLink, ThumbsUp, ThumbsDown, Download, CheckCircle2, XCircle, AlertTriangle, Wrench, Globe, Headphones, Brain, Gauge, BarChart3, TrendingUp, Bot, Users, MessageSquare, Zap } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { useUnsavedChanges, UnsavedChangesDialog } from '@/hooks/useUnsavedChanges';
import { Link, useSearchParams } from 'react-router-dom';
import { useIsOpenAIConfigured, useIsGeminiConfigured, useIsAnthropicConfigured, useIsLocalLLMConfigured } from '@/hooks/useIntegrationStatus';
import { useIntegrations } from '@/hooks/useIntegrations';
import { useModuleReadiness } from '@/hooks/useModuleReadiness';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { IntegrationWarning } from '@/components/admin/IntegrationWarning';
import { toast } from 'sonner';
import { IntegrationsSettings } from '@/hooks/useIntegrations';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { VisitorSessionsTab } from '@/components/admin/chat/VisitorSessionsTab';
import { ProvenanceLine } from '@/components/ui/provenance-line';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { countOf } from '@/lib/count-words';

/**
 * The chat no longer picks a model or a hosted provider — the platform AI map
 * (site_settings.system_ai) does, and the chat reads its fast tier. What is
 * still a chat decision is whether to run on the platform AI at all or hand the
 * conversation to an n8n webhook.
 */
const PLATFORM_PROVIDER_LABEL: Record<SystemAiProvider, string> = {
  openai: 'OpenAI',
  gemini: 'Google Gemini',
  anthropic: 'Anthropic (Claude)',
  local: 'Local LLM',
};

type PlatformAi = {
  provider: SystemAiProvider;
  label: string;
  /** The fast-tier model the chat will actually use. */
  model: string;
  isConfigured: boolean;
};

// Component to show which AI provider is currently active
function ActiveProviderIndicator({
  selectedProvider,
  platformAi,
  pinned,
  integrationSettings
}: {
  selectedProvider: ChatAiProvider;
  /** The provider THIS chat answers from — the map's, or the chat's own pin. */
  platformAi: PlatformAi;
  /** True when the chat is pinned to a provider other than the map's. */
  pinned: boolean;
  integrationSettings: IntegrationsSettings | undefined;
}) {
  const status = selectedProvider === 'n8n'
    ? {
        name: 'n8n webhook',
        model: integrationSettings?.n8n?.config?.webhookType || 'chat',
        isConfigured: integrationSettings?.n8n?.enabled === true && !!integrationSettings?.n8n?.config?.webhookUrl,
        icon: <Webhook className="h-4 w-4" />,
        settingsTo: '/admin/integrations#automation',
        detail: `Mode: ${integrationSettings?.n8n?.config?.webhookType || 'chat'}`,
      }
    : {
        name: pinned ? `This chat · ${platformAi.label}` : `Platform AI · ${platformAi.label}`,
        model: platformAi.model,
        isConfigured: platformAi.isConfigured,
        icon: platformAi.provider === 'local' ? <Server className="h-4 w-4" /> : <Cloud className="h-4 w-4" />,
        settingsTo: '/admin/system#ai',
        detail: platformAi.model
          ? (pinned
              ? `Using ${platformAi.model} — pinned for this chat; the rest of the platform follows the AI map`
              : `Using ${platformAi.model} — from the platform AI map`)
          : 'No model set in the platform AI map',
      };

  return (
    <div className={`flex items-center gap-3 p-3 rounded-lg border ${
      status.isConfigured 
        ? 'bg-green-50 border-green-200 dark:bg-green-950/50 dark:border-green-900' 
        : 'bg-amber-50 border-amber-200 dark:bg-amber-950/50 dark:border-amber-900'
    }`}>
      <div className={`p-2 rounded-full ${
        status.isConfigured 
          ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300' 
          : 'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300'
      }`}>
        {status.isConfigured ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className={`text-sm font-medium ${
            status.isConfigured
              ? 'text-green-800 dark:text-green-200'
              : 'text-amber-800 dark:text-amber-200'
          }`}>
            Active Provider: {status.name}
          </span>
          <Badge variant={status.isConfigured ? 'default' : 'secondary'} className="text-xs">
            {status.isConfigured ? 'Ready' : 'Not configured'}
          </Badge>
        </div>
        <p className={`text-xs mt-0.5 ${
          status.isConfigured
            ? 'text-success'
            : 'text-warning'
        }`}>
          {status.isConfigured
            ? status.detail
            : 'Add the credential in Integrations to enable chat'}
        </p>
      </div>
      <Link to={status.settingsTo}>
        <Button variant="ghost" size="sm" className="text-xs">
          {status.icon}
          <span className="ml-1.5">Settings</span>
        </Button>
      </Link>
    </div>
  );
}

export default function ChatSettingsPage() {
  const { data: settings, isLoading } = useChatSettings();
  const updateSettings = useUpdateChatSettings();
  const [formData, setFormData] = useState<ChatSettings | null>(null);
  const isOpenAIConfigured = useIsOpenAIConfigured();
  // Provider status is verified via check-secrets, which since 600a3ccb0 is a
  // STAFF-read presence probe (booleans, never values) — so the status shown
  // here is real for every role the matrix let onto this page. The admin-only
  // workaround that used to sit here (hide the warnings, print "cannot be
  // shown") outlived the gate it worked around and became the very thing it
  // was meant to prevent: a truthful check rendered as unavailable. The
  // remaining admin difference is who can ACT — the fix-link, owned by
  // IntegrationWarning.
  const isGeminiConfigured = useIsGeminiConfigured();
  const isAnthropicConfigured = useIsAnthropicConfigured();
  const isLocalLlmConfigured = useIsLocalLLMConfigured();
  const { data: integrationSettings } = useIntegrations();
  // The model map is READ here, never edited — the chat shows which model it
  // will run on and links to where that is decided. Read-only means there is no
  // form state to seed, so no first-paint freeze to guard against.
  const { data: systemAiSettings } = useSystemAiSettings();
  const platformAi = useMemo<PlatformAi>(() => {
    const provider: SystemAiProvider = systemAiSettings?.provider ?? 'openai';
    const model = isCatalogProvider(provider)
      ? (systemAiSettings?.[SYSTEM_AI_MODEL_FIELDS[provider].fast] ?? '')
      : (integrationSettings?.local_llm?.config?.model ?? '');
    const configuredByProvider: Record<SystemAiProvider, boolean> = {
      openai: isOpenAIConfigured === true,
      gemini: isGeminiConfigured === true,
      anthropic: isAnthropicConfigured === true,
      local: isLocalLlmConfigured === true,
    };
    return {
      provider,
      label: PLATFORM_PROVIDER_LABEL[provider],
      model,
      isConfigured: configuredByProvider[provider],
    };
  }, [
    systemAiSettings,
    integrationSettings,
    isOpenAIConfigured,
    isGeminiConfigured,
    isAnthropicConfigured,
    isLocalLlmConfigured,
  ]);
  // The provider THIS chat answers from: the map's, unless the chat pins one.
  // A pin changes the provider only — the model is still the map's fast-tier
  // model for that provider (one place to choose models). Anthropic is not
  // offered: the chat streams OpenAI-style SSE and cannot speak its protocol.
  const providerOverride = formData?.providerOverride ?? 'system';
  const pinnedProvider: Exclude<SystemAiProvider, 'local' | 'anthropic'> | null =
    providerOverride === 'openai' || providerOverride === 'gemini' ? providerOverride : null;
  const chatAi = useMemo<PlatformAi>(() => {
    if (!pinnedProvider) return platformAi;
    const configuredByProvider: Record<'openai' | 'gemini', boolean> = {
      openai: isOpenAIConfigured === true,
      gemini: isGeminiConfigured === true,
    };
    return {
      provider: pinnedProvider,
      label: PLATFORM_PROVIDER_LABEL[pinnedProvider],
      model: systemAiSettings?.[SYSTEM_AI_MODEL_FIELDS[pinnedProvider].fast] ?? '',
      isConfigured: configuredByProvider[pinnedProvider],
    };
  }, [pinnedProvider, platformAi, systemAiSettings, isOpenAIConfigured, isGeminiConfigured]);
  const isPinned = pinnedProvider !== null && pinnedProvider !== platformAi.provider;
  const flowpilotReadiness = useModuleReadiness('chat');
  const flowpilotMissing = flowpilotReadiness.flowPilotEnhancedButMissing || flowpilotReadiness.missingFlowPilot;
  // Available external skills for the allow-list
  const { data: availableSkills = [] } = useQuery({
    queryKey: ['agent-skills', 'external-for-chat'],
    queryFn: async () => {
      const { data } = await supabase
        .from('agent_skills')
        .select('name, description, category')
        .eq('enabled', true)
        .in('scope', ['external', 'both'])
        .order('category', { ascending: true })
        .order('name', { ascending: true });
      return data ?? [];
    },
  });
  const [searchParams, setSearchParams] = useSearchParams();
  // Lead capture-texterna bor i besökarsträngspaketet (site_settings.ui_text,
  // läses av useUiText) men REDIGERAS här — där man letar efter chattens
  // inställningar. Lokalt state seedas när queryn landat (frusna-förstamålnings-
  // läxan 2026-08-18: initiera aldrig ett formulär från defaults och glöm det).
  const { data: uiTextMap } = useUiTextSettings();
  const updateUiText = useUpdateUiTextSettings();
  const [leadTexts, setLeadTexts] = useState<Record<string, string>>({});
  const [leadTextsDirty, setLeadTextsDirty] = useState(false);
  useEffect(() => {
    if (uiTextMap && !leadTextsDirty) {
      // Base-layer keys only. A `@<locale>` overlay is an object, not a string,
      // and this page edits the base layer.
      const flat = (key: string): string => {
        const value = uiTextMap[key];
        return typeof value === 'string' ? value : '';
      };
      setLeadTexts({
        prompt: flat('chat.leadCapture.prompt'),
        send: flat('chat.leadCapture.send'),
        placeholder: flat('chat.leadCapture.placeholder'),
        thanks: flat('chat.leadCapture.thanks'),
      });
    }
  }, [uiTextMap, leadTextsDirty]);
  const saveLeadTexts = async () => {
    // Spreading keeps any `@<locale>` translation overlays intact — this page
    // owns four flat keys and must not flatten the pack around them.
    const patch: Record<string, string | Record<string, string>> = { ...(uiTextMap ?? {}) };
    const put = (k: string, v: string) => {
      if (v.trim()) patch[k] = v.trim();
      else delete patch[k]; // tomt fält = tillbaka till engelska fallbacken
    };
    put('chat.leadCapture.prompt', leadTexts.prompt ?? '');
    put('chat.leadCapture.send', leadTexts.send ?? '');
    put('chat.leadCapture.placeholder', leadTexts.placeholder ?? '');
    put('chat.leadCapture.thanks', leadTexts.thanks ?? '');
    await updateUiText.mutateAsync(patch);
    setLeadTextsDirty(false);
  };
  const activeTab = searchParams.get('tab') || 'general';

  const setActiveTab = (tab: string) => {
    setSearchParams({ tab });
  };

  useEffect(() => {
    if (settings) {
      setFormData({ ...defaultChatSettings, ...settings });
    }
  }, [settings]);

  // Track unsaved changes — compare against settings WITH defaults merged
  const hasChanges = useMemo(() => {
    if (!settings || !formData) return false;
    const baseline = { ...defaultChatSettings, ...settings };
    return JSON.stringify(formData) !== JSON.stringify(baseline);
  }, [formData, settings]);

  const { blocker } = useUnsavedChanges({ hasChanges });

  const handleSave = () => {
    if (formData) {
      updateSettings.mutate(formData);
    }
  };

  if (isLoading || !formData) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <AdminPageHeader 
          title="Chat Settings"
          description="Configure the AI chat for your website"
        >
          <Button onClick={handleSave} disabled={updateSettings.isPending} className="relative">
            {hasChanges && <span className="absolute -top-1 -right-1 h-3 w-3 rounded-full bg-destructive" />}
            {updateSettings.isPending ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Save changes
          </Button>
        </AdminPageHeader>

        {/* The credential that matters is the one the model map points at, not a
            provider the chat picked — the chat no longer picks one. */}
        {formData.aiProvider !== 'n8n' && chatAi.provider === 'openai' && isOpenAIConfigured === false && (
          <IntegrationWarning integration="openai" />
        )}
        {formData.aiProvider !== 'n8n' && chatAi.provider === 'gemini' && isGeminiConfigured === false && (
          <IntegrationWarning integration="gemini" />
        )}

        <div className="max-w-4xl space-y-6">
        {/* Provider status */}
        <Card>
          <CardHeader>
            <CardTitle>AI Chat System</CardTitle>
            <CardDescription>
              Configure AI-powered chat for your website. Toggle the chat module on/off from the Modules page.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            <ActiveProviderIndicator
              selectedProvider={formData.aiProvider}
              platformAi={chatAi}
              pinned={isPinned}
              integrationSettings={integrationSettings}
            />
          </CardContent>
        </Card>

        
          <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
            <TabsList className="grid grid-cols-10 w-full">
              <TabsTrigger value="general">General</TabsTrigger>
              <TabsTrigger value="provider">Provider</TabsTrigger>
              <TabsTrigger value="knowledge">Knowledge</TabsTrigger>
              <TabsTrigger value="speech">Speech</TabsTrigger>
              <TabsTrigger value="advanced">Advanced</TabsTrigger>
              <TabsTrigger value="display">Display</TabsTrigger>
              <TabsTrigger value="analytics">Analytics</TabsTrigger>
              <TabsTrigger value="feedback">Feedback</TabsTrigger>
              <TabsTrigger value="sessions">Sessions</TabsTrigger>
              <TabsTrigger value="privacy">Privacy</TabsTrigger>
            </TabsList>

            {/* General settings */}
            <TabsContent value="general">
              <Card>
                <CardHeader>
                  <CardTitle>Basic Settings</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="title">Chat Title</Label>
                    <Input
                      id="title"
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      placeholder="AI Assistant"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="welcomeMessage">Welcome Message</Label>
                    <Textarea
                      id="welcomeMessage"
                      value={formData.welcomeMessage}
                      onChange={(e) => setFormData({ ...formData, welcomeMessage: e.target.value })}
                      placeholder="Hello! How can I help you today?"
                      rows={2}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="placeholder">Placeholder Text</Label>
                    <Input
                      id="placeholder"
                      value={formData.placeholder}
                      onChange={(e) => setFormData({ ...formData, placeholder: e.target.value })}
                      placeholder="Type your message..."
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="systemPrompt">System Prompt</Label>
                    <ProvenanceLine>
                      Business Identity — facts, claim stance and boundaries — is injected
                      automatically at runtime. Keep this field to personality and tone;
                      rules written here would only duplicate the identity and drift.
                    </ProvenanceLine>
                    <Textarea
                      id="systemPrompt"
                      value={formData.systemPrompt}
                      onChange={(e) => setFormData({ ...formData, systemPrompt: e.target.value })}
                      placeholder="You are a helpful AI assistant..."
                      rows={4}
                    />
                    <p className="text-xs text-muted-foreground">
                      Instructions for the AI on how to behave and respond.
                    </p>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <Label>Suggested Prompts</Label>
                      <p className="text-xs text-muted-foreground">
                        Quick questions shown to users before they start chatting (max 5)
                      </p>
                    </div>
                    {(formData.suggestedPrompts || []).map((prompt, index) => (
                      <div key={index} className="flex gap-2">
                        <Input
                          value={prompt}
                          onChange={(e) => {
                            const newPrompts = [...(formData.suggestedPrompts || [])];
                            newPrompts[index] = e.target.value;
                            setFormData({ ...formData, suggestedPrompts: newPrompts });
                          }}
                          placeholder={`Suggested question ${index + 1}...`}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            const newPrompts = (formData.suggestedPrompts || []).filter((_, i) => i !== index);
                            setFormData({ ...formData, suggestedPrompts: newPrompts });
                          }}
                        >
                          <span className="sr-only">Remove</span>
                          ×
                        </Button>
                      </div>
                    ))}
                    {(formData.suggestedPrompts || []).length < 5 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const newPrompts = [...(formData.suggestedPrompts || []), ''];
                          setFormData({ ...formData, suggestedPrompts: newPrompts });
                        }}
                      >
                        + Add prompt
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* AI Provider settings */}
            <TabsContent value="provider">
              <Card>
                <CardHeader>
                  <CardTitle>AI Provider</CardTitle>
                  <CardDescription>
                    The chat runs on the platform AI unless you hand it to an n8n workflow.
                    It no longer picks a model of its own.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="grid gap-4">
                    {/* Provider selection — two choices, not four. Every legacy
                        hosted value (openai/gemini/local) IS the platform AI;
                        saving normalises it to 'openai' so an older server that
                        still reads this field keeps working. */}
                    <div className="grid grid-cols-2 gap-4">
                      <ProviderCard
                        title="Platform AI (recommended)"
                        description="Runs on the platform AI map"
                        icon={<Cloud className="h-5 w-5" />}
                        badge={platformAi.isConfigured ? undefined : "Setup required"}
                        badgeVariant="secondary"
                        selected={formData.aiProvider !== 'n8n'}
                        onClick={() => setFormData({ ...formData, aiProvider: 'openai' })}
                      />
                      <ProviderCard
                        title="n8n webhook"
                        description="Agentic workflows"
                        icon={<Webhook className="h-5 w-5" />}
                        badge={integrationSettings?.n8n?.enabled ? undefined : "Setup required"}
                        badgeVariant="secondary"
                        selected={formData.aiProvider === 'n8n'}
                        onClick={() => setFormData({ ...formData, aiProvider: 'n8n' })}
                      />
                    </div>

                    {/* Configuration status */}
                    <div className="pt-4 border-t space-y-4">
                      {formData.aiProvider !== 'n8n' && (
                        <>
                          {/* The chat's ONE decision beyond n8n: which provider
                              answers visitors. Never a model — those stay in
                              the map, per provider. The case this exists for:
                              a private system AI (patient data, contracts,
                              FlowWork) and a public chat that may run on a
                              cloud model. Only providers with a credential
                              are offered; Anthropic is not (the chat streams
                              OpenAI-style SSE). */}
                          <div className="space-y-2">
                            <Label>Provider for this chat</Label>
                            <Select
                              value={providerOverride}
                              onValueChange={(v) => setFormData({ ...formData, providerOverride: v as ChatSettings['providerOverride'] })}
                            >
                              <SelectTrigger className="max-w-md">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="system">Follow the platform AI — {platformAi.label}</SelectItem>
                                {isOpenAIConfigured && platformAi.provider !== 'openai' && (
                                  <SelectItem value="openai">OpenAI — cloud, for this chat only</SelectItem>
                                )}
                                {isGeminiConfigured && platformAi.provider !== 'gemini' && (
                                  <SelectItem value="gemini">Google Gemini — cloud, for this chat only</SelectItem>
                                )}
                              </SelectContent>
                            </Select>
                            <p className="text-xs text-muted-foreground">
                              {isPinned
                                ? `Visitor messages go to ${chatAi.label}. FlowWork, FlowPilot and every internal skill keep running on ${platformAi.label}.`
                                : 'The chat answers from the same provider as the rest of the platform. Pin a cloud provider here when the system AI is private and the public chat may not be.'}
                            </p>
                          </div>
                          <ProvenanceLine to="/admin/system#ai" linkLabel="System Settings → AI">
                            Model comes from the platform AI map — currently{' '}
                            {chatAi.model
                              ? <span className="font-mono">{chatAi.model}</span>
                              : 'not set'}{' '}
                            on {chatAi.label}. Models are chosen per provider in System Settings → AI.
                          </ProvenanceLine>
                          {chatAi.isConfigured ? (
                            <Alert className="bg-green-50 border-green-200 dark:bg-green-950 dark:border-green-900">
                              {chatAi.provider === 'local'
                                ? <Shield className="h-4 w-4 text-green-600" />
                                : <CheckCircle2 className="h-4 w-4 text-green-600" />}
                              <AlertTitle className="text-green-800 dark:text-green-200">
                                Platform AI ready — {chatAi.label}
                              </AlertTitle>
                              <AlertDescription className="text-green-700 dark:text-green-300">
                                {chatAi.provider === 'local'
                                  ? `Endpoint: ${integrationSettings?.local_llm?.config?.endpoint || 'Not set'}. Data never leaves your infrastructure.`
                                  : `Fast-tier model: ${chatAi.model || 'not set'}.`}{' '}
                                <Link to="/admin/system#ai" className="underline">
                                  Change the model map
                                </Link>
                              </AlertDescription>
                            </Alert>
                          ) : (
                            <Alert>
                              <XCircle className="h-4 w-4" />
                              <AlertTitle>{chatAi.label} not configured</AlertTitle>
                              <AlertDescription>
                                The model map points at {chatAi.label}, but its credential is
                                missing. Add it in{' '}
                                <Link to="/admin/integrations#ai" className="text-primary underline">
                                  Integrations → AI
                                </Link>
                                , or pick another provider in{' '}
                                <Link to="/admin/system#ai" className="text-primary underline">
                                  System Settings → AI
                                </Link>
                                .
                              </AlertDescription>
                            </Alert>
                          )}
                        </>
                      )}

                      {formData.aiProvider === 'n8n' && (
                        integrationSettings?.n8n?.enabled ? (
                          <Alert className="bg-green-50 border-green-200 dark:bg-green-950 dark:border-green-900">
                            <Webhook className="h-4 w-4 text-green-600" />
                            <AlertTitle className="text-green-800 dark:text-green-200">N8N Ready</AlertTitle>
                            <AlertDescription className="text-green-700 dark:text-green-300">
                              Mode: {integrationSettings?.n8n?.config?.webhookType || 'chat'}.{' '}
                              <Link to="/admin/integrations#automation" className="underline">
                                Change settings
                              </Link>
                            </AlertDescription>
                          </Alert>
                        ) : (
                          <Alert>
                            <XCircle className="h-4 w-4" />
                            <AlertTitle>N8N Not Configured</AlertTitle>
                            <AlertDescription>
                              Configure your webhook in{' '}
                              <Link to="/admin/integrations#automation" className="text-primary underline">
                                Integrations → N8N
                              </Link>
                            </AlertDescription>
                          </Alert>
                        )
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Knowledge Base settings */}
            <TabsContent value="knowledge">
              <div className="space-y-6">
                {/* What the assistant can reach — the map of dials. Education
                    in the UI: knowledge is INJECTED as context (settings on
                    this page); live data is FETCHED through skills (scope per
                    skill). One decision, one dial, named here. */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">What the assistant can reach</CardTitle>
                    <CardDescription>
                      Knowledge is injected as context — controlled on this page. Live data is fetched
                      through skills — controlled per skill. Each row names its dial. When an article
                      and a page are equally relevant, the article is preferred: it was written to
                      answer. Pages still answer whenever no article covers the question.
                      These dials govern every door FlowPilot answers visitors through — the chat
                      widget, email replies and Telegram — so a question gets the same answer whichever
                      way it came in. Each email reply records which of them were on.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ChatReachRows
                      kbIncluded={formData.includeKbArticles ?? true}
                      pagesIncluded={formData.includeContentAsContext ?? false}
                    />
                  </CardContent>
                </Card>
                {/* KB Articles Card */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <HelpCircle className="h-5 w-5" />
                      Knowledge Base Articles
                      {/* The order on this page IS the order in grounding: the
                          card sits first, and the badge says why. */}
                      <Badge variant="secondary" className="ml-1 font-normal">Preferred</Badge>
                    </CardTitle>
                    <CardDescription>
                      Include FAQ articles from Knowledge Base in AI context. Articles are written
                      to answer, so at equal relevance they are preferred over pages.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="flex items-center justify-between p-4 rounded-lg border">
                      <div>
                        <h4 className="font-medium">Include KB Articles</h4>
                        <p className="text-sm text-muted-foreground">
                          AI gets access to KB articles marked for chat context
                        </p>
                      </div>
                      <Switch
                        checked={formData.includeKbArticles ?? false}
                        onCheckedChange={(includeKbArticles) => 
                          setFormData({ ...formData, includeKbArticles })
                        }
                      />
                    </div>

                    {formData.includeKbArticles && (
                      <KbArticlesInfo />
                    )}
                  </CardContent>
                </Card>

                {/* CMS Pages Card */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <FileText className="h-5 w-5" />
                      CMS Pages
                    </CardTitle>
                    <CardDescription>
                      Include website page content as context for the AI. Pages answer whenever
                      no article covers the question.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="flex items-center justify-between p-4 rounded-lg border">
                      <div>
                        <h4 className="font-medium">Include CMS Content</h4>
                        <p className="text-sm text-muted-foreground">
                          AI gets access to all published content on the website
                        </p>
                      </div>
                      <Switch
                        checked={formData.includeContentAsContext ?? false}
                        onCheckedChange={(includeContentAsContext) => 
                          setFormData({ ...formData, includeContentAsContext })
                        }
                      />
                    </div>

                    {formData.includeContentAsContext && (
                      <PageSelector 
                        selectedSlugs={formData.includedPageSlugs || []}
                        onSelectionChange={(slugs) => setFormData({ ...formData, includedPageSlugs: slugs })}
                      />
                    )}
                  </CardContent>
                </Card>

                {/* Token settings */}
                {(formData.includeContentAsContext || formData.includeKbArticles) && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Database className="h-5 w-5" />
                        Context Settings
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <Alert className="bg-blue-50 border-blue-200 dark:bg-blue-950 dark:border-blue-900">
                        <Database className="h-4 w-4 text-blue-600" />
                        <AlertTitle className="text-blue-800 dark:text-blue-200">Context Augmented Generation</AlertTitle>
                        <AlertDescription className="text-blue-700 dark:text-blue-300">
                          Selected content is sent as context to the AI with each message.
                        </AlertDescription>
                      </Alert>

                      <div className="space-y-2">
                        <Label htmlFor="maxTokens">Max Number of Tokens</Label>
                        <Select
                          value={String(formData.contentContextMaxTokens ?? 50000)}
                          onValueChange={(value) => setFormData({ 
                            ...formData, 
                            contentContextMaxTokens: parseInt(value)
                          })}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="25000">25,000 (Small website)</SelectItem>
                            <SelectItem value="50000">50,000 (Medium)</SelectItem>
                            <SelectItem value="100000">100,000 (Large website)</SelectItem>
                            <SelectItem value="200000">200,000 (Very large)</SelectItem>
                          </SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground">
                          Gemini 2.5 Flash supports up to 1 million tokens. A typical page is about 500-1000 tokens.
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>
            </TabsContent>

            {/* Display settings */}
            <TabsContent value="display">
              <Card>
                <CardHeader>
                  <CardTitle>Display Options</CardTitle>
                  <CardDescription>
                    Choose where and how the chat should be displayed
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  {/* Landing page */}
                  <div className="flex items-center justify-between p-4 rounded-lg border">
                    <div>
                      <h4 className="font-medium">Landing Page</h4>
                      <p className="text-sm text-muted-foreground">
                        Fullscreen chat page at /chat
                      </p>
                    </div>
                    <Switch
                      checked={formData.landingPageEnabled}
                      onCheckedChange={(landingPageEnabled) => 
                        setFormData({ ...formData, landingPageEnabled })
                      }
                    />
                  </div>

                  {/* Block */}
                  <div className="flex items-center justify-between p-4 rounded-lg border">
                    <div>
                      <h4 className="font-medium">CMS Block</h4>
                      <p className="text-sm text-muted-foreground">
                        Ability to add chat to any page
                      </p>
                    </div>
                    <Switch
                      checked={formData.blockEnabled}
                      onCheckedChange={(blockEnabled) => 
                        setFormData({ ...formData, blockEnabled })
                      }
                    />
                  </div>

                  {/* Widget */}
                  <div className="space-y-4 p-4 rounded-lg border">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-medium">Floating Widget</h4>
                        <p className="text-sm text-muted-foreground">
                          Chat button in the corner of all pages
                        </p>
                      </div>
                      <Switch
                        checked={formData.widgetEnabled}
                        onCheckedChange={(widgetEnabled) => 
                          setFormData({ ...formData, widgetEnabled })
                        }
                      />
                    </div>

                    {formData.widgetEnabled && (
                      <div className="space-y-4 pt-4 border-t">
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <Label>Position</Label>
                            <Select
                              value={formData.widgetPosition}
                              onValueChange={(value) => setFormData({ 
                                ...formData, 
                                widgetPosition: value as ChatSettings['widgetPosition']
                              })}
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="bottom-right">Bottom right</SelectItem>
                                <SelectItem value="bottom-left">Bottom left</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="space-y-2">
                            <Label>Style</Label>
                            <Select
                              value={formData.widgetStyle || 'floating'}
                              onValueChange={(value) => setFormData({ 
                                ...formData, 
                                widgetStyle: value as ChatSettings['widgetStyle']
                              })}
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="floating">Floating button</SelectItem>
                                <SelectItem value="pill">Pill (expands on hover)</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <Label>Size</Label>
                            <Select
                              value={formData.widgetSize || 'md'}
                              onValueChange={(value) => setFormData({ 
                                ...formData, 
                                widgetSize: value as ChatSettings['widgetSize']
                              })}
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="sm">Small</SelectItem>
                                <SelectItem value="md">Medium</SelectItem>
                                <SelectItem value="lg">Large</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="space-y-2">
                            <Label>Max Quick Prompts</Label>
                            <Select
                              value={String(formData.widgetMaxPrompts ?? 3)}
                              onValueChange={(value) => setFormData({ 
                                ...formData, 
                                widgetMaxPrompts: parseInt(value)
                              })}
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="2">2 prompts</SelectItem>
                                <SelectItem value="3">3 prompts</SelectItem>
                                <SelectItem value="4">4 prompts</SelectItem>
                                <SelectItem value="5">5 prompts</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="widgetButtonText">Button Text (for pill style)</Label>
                          <Input
                            id="widgetButtonText"
                            value={formData.widgetButtonText}
                            onChange={(e) => setFormData({ ...formData, widgetButtonText: e.target.value })}
                            placeholder="Chat with us"
                          />
                        </div>

                        <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                          <div>
                            <h5 className="text-sm font-medium">Show on mobile</h5>
                            <p className="text-xs text-muted-foreground">
                              Display widget on small screens
                            </p>
                          </div>
                          <Switch
                            checked={formData.widgetShowOnMobile ?? true}
                            onCheckedChange={(widgetShowOnMobile) => 
                              setFormData({ ...formData, widgetShowOnMobile })
                            }
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Lead capture — dismissible email prompt after first visitor message */}
                  <div className="flex items-center justify-between p-4 rounded-lg border">
                    <div>
                      <h4 className="font-medium">Lead Capture</h4>
                      <p className="text-sm text-muted-foreground">
                        After a visitor&apos;s first message, show a dismissible email prompt
                        that creates a lead in the CRM and links it to the conversation
                      </p>
                    </div>
                    <Switch
                      checked={formData.leadCaptureEnabled ?? false}
                      onCheckedChange={(leadCaptureEnabled) =>
                        setFormData({ ...formData, leadCaptureEnabled })
                      }
                    />
                  </div>

                  {/* The prompt's texts live WITH the switch that enables it —
                      stored in the visitor-text pack (ui_text), edited here. */}
                  {formData.leadCaptureEnabled && (
                    <div className="space-y-4 p-4 rounded-lg border border-dashed">
                      <div>
                        <h4 className="font-medium text-sm">Lead capture texts</h4>
                        <ProvenanceLine>
                          Stored in the site's visitor-text pack (ui_text) — empty field
                          = built-in English default. An agent can translate these too.
                        </ProvenanceLine>
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2 sm:col-span-2">
                          <Label htmlFor="leadPrompt">Prompt</Label>
                          <Input
                            id="leadPrompt"
                            value={leadTexts.prompt ?? ''}
                            placeholder="Want us to follow up? Leave your email."
                            onChange={(e) => { setLeadTexts({ ...leadTexts, prompt: e.target.value }); setLeadTextsDirty(true); }}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="leadSend">Send button</Label>
                          <Input
                            id="leadSend"
                            value={leadTexts.send ?? ''}
                            placeholder="Send"
                            onChange={(e) => { setLeadTexts({ ...leadTexts, send: e.target.value }); setLeadTextsDirty(true); }}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="leadPlaceholder">Email placeholder</Label>
                          <Input
                            id="leadPlaceholder"
                            value={leadTexts.placeholder ?? ''}
                            placeholder="you@example.com"
                            onChange={(e) => { setLeadTexts({ ...leadTexts, placeholder: e.target.value }); setLeadTextsDirty(true); }}
                          />
                        </div>
                        <div className="space-y-2 sm:col-span-2">
                          <Label htmlFor="leadThanks">Thank-you message</Label>
                          <Input
                            id="leadThanks"
                            value={leadTexts.thanks ?? ''}
                            placeholder="Thanks! We'll be in touch."
                            onChange={(e) => { setLeadTexts({ ...leadTexts, thanks: e.target.value }); setLeadTextsDirty(true); }}
                          />
                        </div>
                      </div>
                      {leadTextsDirty && (
                        <Button size="sm" onClick={saveLeadTexts} disabled={updateUiText.isPending}>
                          {updateUiText.isPending ? 'Saving…' : 'Save texts'}
                        </Button>
                      )}
                    </div>
                  )}

                  {/* Routing Mode — channel-agnostic policy for web/telegram/voice */}
                  <div className="space-y-2 p-4 rounded-lg border">
                    <div>
                      <h4 className="font-medium">Routing Mode</h4>
                      <p className="text-sm text-muted-foreground">
                        Applies to all transports (web widget, Telegram, SMS, voice).
                      </p>
                    </div>
                    <Select
                      value={formData.routingMode ?? 'ai_first'}
                      onValueChange={(routingMode: 'ai_first' | 'human_first' | 'ai_only' | 'human_only') =>
                        setFormData({ ...formData, routingMode })
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ai_first">AI first — AI answers, escalates on demand</SelectItem>
                        <SelectItem value="human_first">Human first — straight to live-support, AI fallback if no teammate online</SelectItem>
                        <SelectItem value="ai_only">AI only — no escalation</SelectItem>
                        <SelectItem value="human_only">Human only — never AI, queues if offline</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Live Agent Banner setting */}
                  <div className="flex items-center justify-between p-4 rounded-lg border">
                    <div>
                      <h4 className="font-medium">Show Live Teammate Banner</h4>
                      <p className="text-sm text-muted-foreground">
                        Display "You are now chatting with a teammate" banner
                      </p>
                    </div>
                    <Switch
                      checked={formData.showLiveAgentBanner ?? true}
                      onCheckedChange={(showLiveAgentBanner) => 
                        setFormData({ ...formData, showLiveAgentBanner })
                      }
                    />
                  </div>

                  {/* Chat Icons setting */}
                  <div className="flex items-center justify-between p-4 rounded-lg border">
                    <div>
                      <h4 className="font-medium">Show Chat Icons</h4>
                      <p className="text-sm text-muted-foreground">
                        Display avatars/icons in chat messages (Grok-style when disabled)
                      </p>
                    </div>
                    <Switch
                      checked={formData.showChatIcons ?? true}
                      onCheckedChange={(showChatIcons) => 
                        setFormData({ ...formData, showChatIcons })
                      }
                    />
                  </div>

                  {/* Live Agent Icon Style setting */}
                  <div className="space-y-2 p-4 rounded-lg border">
                    <div>
                      <h4 className="font-medium">Live Teammate Icon Style</h4>
                      <p className="text-sm text-muted-foreground">
                        What to display instead of the robot icon when chatting with a teammate
                      </p>
                    </div>
                    <Select
                      value={formData.liveAgentIconStyle ?? 'avatar'}
                      onValueChange={(liveAgentIconStyle: 'avatar' | 'person' | 'headphones') => 
                        setFormData({ ...formData, liveAgentIconStyle })
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="avatar">Profile Avatar</SelectItem>
                        <SelectItem value="person">Person Icon</SelectItem>
                        <SelectItem value="headphones">Headphones Icon</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                </CardContent>
              </Card>
            </TabsContent>

            {/* Speech — STT & TTS */}
            <TabsContent value="speech">
              <div className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Headphones className="h-5 w-5" />
                      Speech-to-Text (STT)
                    </CardTitle>
                    <CardDescription>
                      Configure voice input for the chat interface. Used in check-in mode and regular chat.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label>STT Provider</Label>
                      <Select
                        value={formData.sttProvider}
                        onValueChange={(v) => setFormData({ ...formData, sttProvider: v as any })}
                      >
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="browser">Browser (Web Speech API)</SelectItem>
                          <SelectItem value="openai">OpenAI Whisper</SelectItem>
                          <SelectItem value="gemini">Google Gemini</SelectItem>
                          <SelectItem value="elevenlabs">ElevenLabs Scribe</SelectItem>
                          <SelectItem value="local">Private / Local Whisper</SelectItem>
                        </SelectContent>
                      </Select>
                      <p className="text-xs text-muted-foreground">
                        {formData.sttProvider === 'browser' && 'Uses the browser\'s built-in speech recognition. Free, no server round-trip, but Firefox has no mic and quality varies by browser.'}
                        {formData.sttProvider === 'openai' && 'Records audio in-browser and transcribes via OpenAI Whisper. Works in every modern browser. Requires OPENAI_API_KEY.'}
                        {formData.sttProvider === 'gemini' && 'Records audio in-browser and transcribes via Google Gemini. Requires GEMINI_API_KEY.'}
                        {formData.sttProvider === 'elevenlabs' && 'Records audio in-browser and transcribes via ElevenLabs Scribe (scribe_v1). Requires ELEVENLABS_API_KEY.'}
                        {formData.sttProvider === 'local' && 'Records audio in-browser and POSTs it to your own OpenAI-compatible Whisper endpoint for full data sovereignty.'}
                      </p>
                    </div>
                    {formData.sttProvider === 'local' && (
                      <>
                        <div className="space-y-2">
                          <Label>Endpoint URL</Label>
                          <Input
                            value={formData.sttLocalEndpoint}
                            onChange={(e) => setFormData({ ...formData, sttLocalEndpoint: e.target.value })}
                            placeholder="https://your-whisper.local/v1"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Model</Label>
                          <Input
                            value={formData.sttLocalModel}
                            onChange={(e) => setFormData({ ...formData, sttLocalModel: e.target.value })}
                            placeholder="whisper-1"
                          />
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Headphones className="h-5 w-5" />
                      Text-to-Speech (TTS)
                    </CardTitle>
                    <CardDescription>
                      Enable voice output so FlowPilot reads responses aloud. Useful in consultant check-in mode.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label>TTS Provider</Label>
                      <Select
                        value={formData.ttsProvider}
                        onValueChange={(v) => setFormData({ ...formData, ttsProvider: v as any })}
                      >
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Disabled</SelectItem>
                          <SelectItem value="openai">OpenAI TTS</SelectItem>
                          <SelectItem value="gemini">Google Gemini</SelectItem>
                          <SelectItem value="local">Private / Local TTS</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {formData.ttsProvider !== 'none' && (
                      <>
                        {formData.ttsProvider === 'openai' && (
                          <div className="space-y-2">
                            <Label>Voice</Label>
                            <Select
                              value={formData.ttsVoice}
                              onValueChange={(v) => setFormData({ ...formData, ttsVoice: v })}
                            >
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="alloy">Alloy (neutral)</SelectItem>
                                <SelectItem value="echo">Echo (male)</SelectItem>
                                <SelectItem value="fable">Fable (storytelling)</SelectItem>
                                <SelectItem value="onyx">Onyx (deep)</SelectItem>
                                <SelectItem value="nova">Nova (female)</SelectItem>
                                <SelectItem value="shimmer">Shimmer (warm)</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        )}
                        {formData.ttsProvider === 'local' && (
                          <>
                            <div className="space-y-2">
                              <Label>Endpoint URL</Label>
                              <Input
                                value={formData.ttsLocalEndpoint}
                                onChange={(e) => setFormData({ ...formData, ttsLocalEndpoint: e.target.value })}
                                placeholder="https://your-tts.local/v1"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label>Model</Label>
                              <Input
                                value={formData.ttsLocalModel}
                                onChange={(e) => setFormData({ ...formData, ttsLocalModel: e.target.value })}
                                placeholder="tts-1"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label>Voice ID</Label>
                              <Input
                                value={formData.ttsVoice}
                                onChange={(e) => setFormData({ ...formData, ttsVoice: e.target.value })}
                                placeholder="alloy"
                              />
                            </div>
                          </>
                        )}
                        <div className="flex items-center justify-between pt-2">
                          <div>
                            <Label>Auto-play in check-in mode</Label>
                            <p className="text-xs text-muted-foreground">
                              Automatically read responses aloud during consultant check-in
                            </p>
                          </div>
                          <Switch
                            checked={formData.ttsAutoPlay}
                            onCheckedChange={(v) => setFormData({ ...formData, ttsAutoPlay: v })}
                          />
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            {/* Advanced / Tool Calling settings */}
            <TabsContent value="advanced">
              <div className="space-y-6">
                {/* General Knowledge Toggle */}
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-purple-100 dark:bg-purple-900/30">
                          <Brain className="h-5 w-5 text-purple-600 dark:text-purple-400" />
                        </div>
                        <div>
                          <CardTitle>Allow General Knowledge</CardTitle>
                          <CardDescription>
                            Let the AI use its own knowledge beyond page content. When disabled, AI only answers based on your website content. Applies to the chat, email replies and Telegram alike.
                          </CardDescription>
                        </div>
                      </div>
                      <Switch
                        checked={formData.allowGeneralKnowledge ?? false}
                        onCheckedChange={(allowGeneralKnowledge) => 
                          setFormData({ ...formData, allowGeneralKnowledge })
                        }
                      />
                    </div>
                  </CardHeader>
                </Card>

                {/* Web search — independent of FlowPilot; any provider of the web layer */}
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30">
                          <Globe className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                        </div>
                        <div>
                          <CardTitle className="text-base">Web search</CardTitle>
                          <CardDescription>
                            The chat may search the web for current information. Works independently of FlowPilot.
                          </CardDescription>
                        </div>
                      </div>
                      <Switch
                        checked={formData.webSearchEnabled ?? formData.firecrawlSearchEnabled ?? false}
                        onCheckedChange={(webSearchEnabled) =>
                          setFormData({ ...formData, webSearchEnabled, firecrawlSearchEnabled: webSearchEnabled })
                        }
                      />
                    </div>
                  </CardHeader>
                  {(formData.webSearchEnabled ?? formData.firecrawlSearchEnabled) && (
                    <CardContent className="pt-0">
                      <Alert>
                        <Globe className="h-4 w-4" />
                        <AlertDescription>
                          Searches through the providers and order set under{' '}
                          <Link to="/admin/integrations" className="text-primary underline">
                            Integrations → Web search &amp; reading
                          </Link>{' '}
                          — SearXNG, Firecrawl or Jina; whichever answers first.
                        </AlertDescription>
                      </Alert>
                    </CardContent>
                  )}
                </Card>

                {/* Human Handoff — independent of FlowPilot */}
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30">
                          <Headphones className="h-5 w-5 text-success" />
                        </div>
                        <div>
                          <CardTitle className="text-base">Human Handoff</CardTitle>
                          <CardDescription>
                            AI can transfer conversations to live teammates. Works independently of FlowPilot.
                          </CardDescription>
                        </div>
                      </div>
                      <Switch
                        checked={formData.humanHandoffEnabled ?? true}
                        onCheckedChange={(humanHandoffEnabled) =>
                          setFormData({ ...formData, humanHandoffEnabled })
                        }
                      />
                    </div>
                  </CardHeader>
                  {formData.humanHandoffEnabled && (
                    <CardContent className="pt-0">
                      <Alert className="bg-green-50 border-green-200 dark:bg-green-950 dark:border-green-900">
                        <Headphones className="h-4 w-4 text-green-600" />
                        <AlertDescription className="text-green-700 dark:text-green-300">
                          When enabled, AI will route conversations to available teammates when users need human support.
                          If no teammates are online, an escalation ticket will be created.
                        </AlertDescription>
                      </Alert>
                    </CardContent>
                  )}
                </Card>

                {/* Sentiment Detection — independent of FlowPilot */}
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-purple-100 dark:bg-purple-900/30">
                          <Brain className="h-5 w-5 text-purple-600 dark:text-purple-400" />
                        </div>
                        <div>
                          <CardTitle className="text-base">Sentiment Detection</CardTitle>
                          <CardDescription>
                            AI analyzes user sentiment to detect frustration. Pairs with Human Handoff.
                          </CardDescription>
                        </div>
                      </div>
                      <Switch
                        checked={formData.sentimentDetectionEnabled ?? false}
                        onCheckedChange={(sentimentDetectionEnabled) =>
                          setFormData({ ...formData, sentimentDetectionEnabled })
                        }
                      />
                    </div>
                  </CardHeader>
                  {formData.sentimentDetectionEnabled && (
                    <CardContent className="pt-0 space-y-4">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="sentimentThreshold">Handoff Threshold</Label>
                          <span className="text-sm text-muted-foreground">
                            {formData.sentimentThreshold ?? 7}/10 frustration
                          </span>
                        </div>
                        <div className="flex items-center gap-4">
                          <Gauge className="h-4 w-4 text-muted-foreground" />
                          <input
                            type="range"
                            id="sentimentThreshold"
                            min={1}
                            max={10}
                            value={formData.sentimentThreshold ?? 7}
                            onChange={(e) => setFormData({
                              ...formData,
                              sentimentThreshold: parseInt(e.target.value),
                            })}
                            className="flex-1 h-2 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
                          />
                        </div>
                        <p className="text-xs text-muted-foreground">
                          When user frustration exceeds this level, AI will automatically suggest human support
                        </p>
                      </div>
                    </CardContent>
                  )}
                </Card>

                {/* FlowPilot Action Skills — gated on FlowPilot module */}
                <Card className={flowpilotMissing ? 'opacity-60' : undefined}>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-primary/10">
                          <Wrench className="h-5 w-5 text-primary" />
                        </div>
                        <div>
                          <CardTitle>FlowPilot Action Skills</CardTitle>
                          <CardDescription>
                            Let the AI assistant perform actions: bookings, leads, orders, etc.
                          </CardDescription>
                        </div>
                      </div>
                      <Switch
                        disabled={flowpilotMissing}
                        checked={!flowpilotMissing && (formData.toolCallingEnabled ?? true)}
                        onCheckedChange={(toolCallingEnabled) =>
                          setFormData({ ...formData, toolCallingEnabled })
                        }
                        title={flowpilotMissing ? 'Enable the FlowPilot module to use action skills' : undefined}
                      />
                    </div>
                  </CardHeader>
                  {flowpilotMissing && (
                    <CardContent className="pt-0">
                      <Alert>
                        <Bot className="h-4 w-4" />
                        <AlertTitle>FlowPilot module is disabled</AlertTitle>
                        <AlertDescription>
                          Action skills require FlowPilot reasoning. Enable the FlowPilot module in{' '}
                          <Link to="/admin/modules" className="text-primary underline">Modules</Link> to use this.
                          Web search, handoff and sentiment above work fine without FlowPilot.
                        </AlertDescription>
                      </Alert>
                    </CardContent>
                  )}
                  {!flowpilotMissing && (formData.toolCallingEnabled ?? true) && (
                    <CardContent className="pt-0 space-y-3">
                      <div className="flex items-center justify-between">
                        <Label className="text-sm">Skill allow-list</Label>
                        <span className="text-xs text-muted-foreground">
                          {(formData.allowedSkillNames?.length ?? 0) === 0
                            ? `All ${countOf(availableSkills.length, 'skill')} available`
                            : `${formData.allowedSkillNames?.length} of ${availableSkills.length} selected`}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Leave empty to expose every external skill (faster setup, larger context).
                        Pick specific skills to keep prompts small and predictable.
                      </p>
                      <div className="max-h-64 overflow-y-auto rounded-md border p-2 space-y-1">
                        {availableSkills.length === 0 && (
                          <p className="text-xs text-muted-foreground p-2">No external skills registered.</p>
                        )}
                        {availableSkills.map((s) => {
                          const allow = formData.allowedSkillNames ?? [];
                          const checked = allow.includes(s.name);
                          return (
                            <label key={s.name} className="flex items-start gap-2 p-2 rounded hover:bg-muted/50 cursor-pointer">
                              <Checkbox
                                checked={checked}
                                onCheckedChange={(v) => {
                                  const next = v
                                    ? Array.from(new Set([...allow, s.name]))
                                    : allow.filter((n) => n !== s.name);
                                  setFormData({ ...formData, allowedSkillNames: next });
                                }}
                              />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                  <code className="text-xs font-mono">{s.name}</code>
                                  {s.category && <Badge variant="outline" className="text-[10px]">{s.category}</Badge>}
                                </div>
                                {s.description && (
                                  <p className="text-xs text-muted-foreground line-clamp-2">{s.description}</p>
                                )}
                              </div>
                            </label>
                          );
                        })}
                      </div>
                      {(formData.allowedSkillNames?.length ?? 0) > 0 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setFormData({ ...formData, allowedSkillNames: [] })}
                        >
                          Clear selection (use all)
                        </Button>
                      )}
                    </CardContent>
                  )}
                </Card>

                {/* Local AI Tool Calling Support Toggle — relevant when the model
                    map points at a self-hosted model, which is now what decides
                    it (the chat no longer selects 'local' itself). */}
                {(formData.toolCallingEnabled ?? true) && formData.aiProvider !== 'n8n' && chatAi.provider === 'local' && !flowpilotMissing && (
                  <Card>
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="p-2 rounded-lg bg-orange-100 dark:bg-orange-900/30">
                            <Server className="h-5 w-5 text-orange-600 dark:text-orange-400" />
                          </div>
                          <div>
                            <CardTitle className="text-base">Local AI Tool Calling</CardTitle>
                            <CardDescription>
                              Enable if your local model supports OpenAI-compatible function calling
                            </CardDescription>
                          </div>
                        </div>
                        <Switch
                          checked={formData.localSupportsToolCalling ?? false}
                          onCheckedChange={(localSupportsToolCalling) =>
                            setFormData({ ...formData, localSupportsToolCalling })
                          }
                        />
                      </div>
                    </CardHeader>
                    <CardContent className="pt-0">
                      <Alert className="bg-orange-50 border-orange-200 dark:bg-orange-950 dark:border-orange-900">
                        <Server className="h-4 w-4 text-orange-600" />
                        <AlertDescription className="text-orange-700 dark:text-orange-300">
                          Compatible models include Qwen3, Mistral, and other models that support OpenAI function calling format.
                          If disabled, keyword-based handoff detection will be used as fallback.
                        </AlertDescription>
                      </Alert>
                    </CardContent>
                  </Card>
                )}
              </div>

            </TabsContent>

            {/* Analytics */}
            <TabsContent value="analytics">
              <AnalyticsTab saveConversations={formData.saveConversations} />
            </TabsContent>

            {/* Feedback settings */}
            <TabsContent value="feedback">
              <FeedbackTab formData={formData} setFormData={setFormData} />
            </TabsContent>

            {/* Privacy settings */}
            <TabsContent value="sessions">
              <VisitorSessionsTab />
            </TabsContent>

            <TabsContent value="privacy">
              <Card>
                <CardHeader>
                  <CardTitle>Privacy & Compliance</CardTitle>
                  <CardDescription>
                    Settings for data handling and GDPR
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="flex items-center justify-between p-4 rounded-lg border">
                    <div>
                      <h4 className="font-medium">Save Conversations</h4>
                      <p className="text-sm text-muted-foreground">
                        Store chat history in the database
                      </p>
                    </div>
                    <Switch
                      checked={formData.saveConversations}
                      onCheckedChange={(saveConversations) => 
                        setFormData({ ...formData, saveConversations })
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between p-4 rounded-lg border">
                    <div>
                      <h4 className="font-medium">Anonymize Data</h4>
                      <p className="text-sm text-muted-foreground">
                        Remove personal identification numbers and sensitive info
                      </p>
                    </div>
                    <Switch
                      checked={formData.anonymizeData}
                      onCheckedChange={(anonymizeData) => 
                        setFormData({ ...formData, anonymizeData })
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between p-4 rounded-lg border">
                    <div>
                      <h4 className="font-medium">Audit Logging</h4>
                      <p className="text-sm text-muted-foreground">
                        Log all chat activities
                      </p>
                    </div>
                    <Switch
                      checked={formData.auditLogging}
                      onCheckedChange={(auditLogging) => 
                        setFormData({ ...formData, auditLogging })
                      }
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="dataRetention">Data Retention (days)</Label>
                    <Input
                      id="dataRetention"
                      type="number"
                      min={1}
                      max={365}
                      value={formData.dataRetentionDays}
                      onChange={(e) => setFormData({ 
                        ...formData, 
                        dataRetentionDays: parseInt(e.target.value) || 90
                      })}
                    />
                    <p className="text-xs text-muted-foreground">
                      Conversations are automatically deleted after this period
                    </p>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
      </div>

        <UnsavedChangesDialog blocker={blocker} />
      </div>
    </AdminLayout>
  );
}

// Provider selection card component
function ProviderCard({
  title,
  description,
  icon,
  badge,
  badgeVariant = 'default',
  selected,
  onClick,
}: {
  title: string;
  description: string;
  icon: React.ReactNode;
  badge?: string;
  badgeVariant?: 'default' | 'secondary';
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative p-4 rounded-lg border-2 text-left transition-all hover:border-primary/50 ${
        selected ? 'border-primary bg-primary/5' : 'border-muted'
      }`}
    >
      {badge && (
        <Badge variant={badgeVariant} className="absolute top-2 right-2 text-xs">
          {badge}
        </Badge>
      )}
      <div className="flex items-center gap-2 mb-2">
        <div className={`p-2 rounded-lg ${selected ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>
          {icon}
        </div>
      </div>
      <h4 className="font-medium">{title}</h4>
      <p className="text-xs text-muted-foreground">{description}</p>
    </button>
  );
}

// Page selector for knowledge base
function PageSelector({
  selectedSlugs,
  onSelectionChange,
}: {
  selectedSlugs: string[];
  onSelectionChange: (slugs: string[]) => void;
}) {
  const { data: pages, isLoading } = usePages('published');
  
  const allSelected = useMemo(() => {
    if (!pages || pages.length === 0) return false;
    return pages.every(p => selectedSlugs.includes(p.slug));
  }, [pages, selectedSlugs]);

  const togglePage = (slug: string) => {
    if (selectedSlugs.includes(slug)) {
      onSelectionChange(selectedSlugs.filter(s => s !== slug));
    } else {
      onSelectionChange([...selectedSlugs, slug]);
    }
  };

  const toggleAll = () => {
    if (!pages) return;
    if (allSelected) {
      onSelectionChange([]);
    } else {
      onSelectionChange(pages.map(p => p.slug));
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8 border rounded-lg">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!pages || pages.length === 0) {
    return (
      <div className="p-4 border rounded-lg text-center text-muted-foreground">
        No published pages found.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label className="text-sm font-medium">Pages to include in knowledge base</Label>
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={toggleAll}
          className="text-xs"
        >
          {allSelected ? 'Deselect all' : 'Select all'}
        </Button>
      </div>
      
      <div className="border rounded-lg divide-y max-h-64 overflow-y-auto">
        {pages.map(page => (
          <label 
            key={page.slug} 
            className="flex items-center gap-3 p-3 hover:bg-muted/50 cursor-pointer transition-colors"
          >
            <Checkbox
              checked={selectedSlugs.includes(page.slug)}
              onCheckedChange={() => togglePage(page.slug)}
            />
            <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
            <div className="flex-1 min-w-0">
              <span className="font-medium truncate block">{page.title}</span>
              <span className="text-xs text-muted-foreground">/{page.slug}</span>
            </div>
          </label>
        ))}
      </div>
      
      <p className="text-xs text-muted-foreground">
        {selectedSlugs.length} of {countOf(pages.length, 'page')} selected
      </p>
    </div>
  );
}

// KB Articles info component
function KbArticlesInfo() {
  const { data: stats, isLoading } = useKbStats();
  
  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-4 border rounded-lg">
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // The responder grounds on published PUBLIC articles — chat and mail alike.
  // There is no per-article chat switch; audience is the dial.
  const includedCount = stats?.publicArticles ?? 0;
  const totalPublished = stats?.articles ?? 0;

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-lg border bg-muted/30">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-2xl font-semibold">{includedCount}</span>
            <span className="text-muted-foreground ml-1">of {totalPublished} articles</span>
          </div>
          <Badge variant={includedCount > 0 ? "default" : "secondary"}>
            {includedCount > 0 ? "Grounding" : "Nothing public yet"}
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground mt-2">
          Published articles with audience Public ground the chat and FlowPilot's mail replies; internal ones only staff-facing agents.
        </p>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Set an article's audience in the Knowledge Base editor
        </p>
        <Button variant="outline" size="sm" asChild>
          <Link to="/admin/knowledge-base">
            Manage Articles
            <ExternalLink className="h-3 w-3 ml-1" />
          </Link>
        </Button>
      </div>
    </div>
  );
}

// Analytics Tab component
const COLORS = ['#10b981', '#f59e0b', '#6b7280'];

function AnalyticsTab({ saveConversations }: { saveConversations?: boolean }) {
  const { data: analytics, isLoading: analyticsLoading } = useChatAnalytics(30);
  const { data: trend, isLoading: trendLoading } = useChatAnalyticsTrend(14);

  if (saveConversations === false) {
    return (
      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>Analytics Disabled</AlertTitle>
        <AlertDescription>
          Enable "Save Conversations" in the Privacy tab to track chat analytics.
        </AlertDescription>
      </Alert>
    );
  }

  const pieData = analytics ? [
    { name: 'AI Resolved', value: analytics.aiResolvedCount, color: '#10b981' },
    { name: 'Escalated', value: analytics.escalatedCount, color: '#f59e0b' },
    { name: 'Other', value: Math.max(0, analytics.totalConversations - analytics.aiResolvedCount - analytics.escalatedCount), color: '#6b7280' },
  ].filter(d => d.value > 0) : [];

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-primary/10">
                <MessageSquare className="h-5 w-5 text-primary" />
              </div>
              <div>
                {analyticsLoading ? (
                  <div className="h-7 w-12 bg-muted animate-pulse rounded" />
                ) : (
                  <p className="text-2xl font-bold">{analytics?.totalConversations || 0}</p>
                )}
                <p className="text-xs text-muted-foreground">Total conversations</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-muted">
                <TrendingUp className="h-5 w-5 text-muted-foreground" />
              </div>
              <div>
                {analyticsLoading ? (
                  <div className="h-7 w-12 bg-muted animate-pulse rounded" />
                ) : (
                  <p className="text-2xl font-bold">{analytics?.totalMessages || 0}</p>
                )}
                <p className="text-xs text-muted-foreground">Total messages</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/50">
                <Bot className="h-5 w-5 text-green-600" />
              </div>
              <div>
                {analyticsLoading ? (
                  <div className="h-7 w-12 bg-muted animate-pulse rounded" />
                ) : (
                  <p className="text-2xl font-bold text-green-600">{analytics?.aiResolutionRate || 0}%</p>
                )}
                <p className="text-xs text-muted-foreground">AI resolution rate</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-amber-100 dark:bg-amber-900/50">
                <Users className="h-5 w-5 text-amber-600" />
              </div>
              <div>
                {analyticsLoading ? (
                  <div className="h-7 w-12 bg-muted animate-pulse rounded" />
                ) : (
                  <p className="text-2xl font-bold text-amber-600">{analytics?.escalatedCount || 0}</p>
                )}
                <p className="text-xs text-muted-foreground">Escalated to teammate</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Trend Chart */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" />
            Conversation Trend (14 days)
          </CardTitle>
          <CardDescription>Daily conversation volume and outcomes</CardDescription>
        </CardHeader>
        <CardContent>
          {trendLoading ? (
            <div className="flex items-center justify-center h-64">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : trend && trend.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={trend} margin={{ top: 5, right: 30, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                <XAxis dataKey="date" className="text-xs" tick={{ fontSize: 12 }} />
                <YAxis className="text-xs" tick={{ fontSize: 12 }} />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'hsl(var(--background))', 
                    border: '1px solid hsl(var(--border))',
                    borderRadius: '8px'
                  }} 
                />
                <Line 
                  type="monotone" 
                  dataKey="conversations" 
                  stroke="hsl(var(--primary))" 
                  strokeWidth={2}
                  dot={{ fill: 'hsl(var(--primary))' }}
                  name="Conversations"
                />
                <Line 
                  type="monotone" 
                  dataKey="resolved" 
                  stroke="#10b981" 
                  strokeWidth={2}
                  dot={{ fill: '#10b981' }}
                  name="AI Resolved"
                />
                <Line 
                  type="monotone" 
                  dataKey="escalated" 
                  stroke="#f59e0b" 
                  strokeWidth={2}
                  dot={{ fill: '#f59e0b' }}
                  name="Escalated"
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex items-center justify-center h-64 text-muted-foreground">
              No data available yet
            </div>
          )}
        </CardContent>
      </Card>

      {/* Resolution Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Resolution Breakdown</CardTitle>
            <CardDescription>How conversations are being handled</CardDescription>
          </CardHeader>
          <CardContent>
            {analyticsLoading ? (
              <div className="flex items-center justify-center h-48">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : pieData.length > 0 ? (
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={2}
                    dataKey="value"
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    labelLine={false}
                  >
                    {pieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-48 text-muted-foreground">
                No data available yet
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Conversation Stats</CardTitle>
            <CardDescription>Additional metrics from the last 30 days</CardDescription>
          </CardHeader>
          <CardContent>
            {analyticsLoading ? (
              <div className="space-y-3">
                {[...Array(4)].map((_, i) => (
                  <div key={i} className="h-12 bg-muted animate-pulse rounded" />
                ))}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between p-3 rounded-lg border">
                  <span className="text-sm text-muted-foreground">Conversations today</span>
                  <span className="text-lg font-semibold">{analytics?.conversationsToday || 0}</span>
                </div>
                <div className="flex items-center justify-between p-3 rounded-lg border">
                  <span className="text-sm text-muted-foreground">Conversations this week</span>
                  <span className="text-lg font-semibold">{analytics?.conversationsThisWeek || 0}</span>
                </div>
                <div className="flex items-center justify-between p-3 rounded-lg border">
                  <span className="text-sm text-muted-foreground">Avg. messages per conversation</span>
                  <span className="text-lg font-semibold">{analytics?.averageMessagesPerConversation || 0}</span>
                </div>
                <div className="flex items-center justify-between p-3 rounded-lg border">
                  <span className="text-sm text-muted-foreground">AI resolved count</span>
                  <span className="text-lg font-semibold text-green-600">{analytics?.aiResolvedCount || 0}</span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// Feedback Tab component
function FeedbackTab({ 
  formData, 
  setFormData 
}: { 
  formData: ChatSettings; 
  setFormData: (data: ChatSettings) => void;
}) {
  const { formatDateTime } = usePlatformFormat();
  const { data: stats, isLoading: statsLoading } = useChatFeedbackStats();
  const { data: recentFeedback, isLoading: feedbackLoading } = useChatFeedbackList(10);
  const { data: articlesNeedingImprovement } = useKbArticlesNeedingImprovement();
  const [isExporting, setIsExporting] = useState(false);

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const count = await exportFeedbackForFineTuning();
      toast.success(`Exported ${count} conversations for fine-tuning`);
    } catch (error) {
      toast.error('Failed to export data');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Feedback toggle */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>User Feedback</CardTitle>
              <CardDescription>
                Allow users to rate AI responses with thumbs up/down
              </CardDescription>
            </div>
            <Switch
              checked={formData.feedbackEnabled ?? true}
              onCheckedChange={(feedbackEnabled) => setFormData({ ...formData, feedbackEnabled })}
            />
          </div>
        </CardHeader>
      </Card>

      {/* Stats */}
      <Card>
        <CardHeader>
          <CardTitle>Feedback Statistics</CardTitle>
        </CardHeader>
        <CardContent>
          {statsLoading ? (
            <div className="flex items-center justify-center p-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : stats ? (
            <div className="grid grid-cols-4 gap-4">
              <div className="text-center p-4 rounded-lg bg-muted/50">
                <div className="text-2xl font-bold">{stats.total}</div>
                <div className="text-sm text-muted-foreground">Total</div>
              </div>
              <div className="text-center p-4 rounded-lg bg-green-50 dark:bg-green-950">
                <div className="text-2xl font-bold text-green-600 flex items-center justify-center gap-1">
                  <ThumbsUp className="h-5 w-5" />
                  {stats.positive}
                </div>
                <div className="text-sm text-green-600/70">Positive</div>
              </div>
              <div className="text-center p-4 rounded-lg bg-red-50 dark:bg-red-950">
                <div className="text-2xl font-bold text-red-600 flex items-center justify-center gap-1">
                  <ThumbsDown className="h-5 w-5" />
                  {stats.negative}
                </div>
                <div className="text-sm text-red-600/70">Negative</div>
              </div>
              <div className="text-center p-4 rounded-lg bg-primary/10">
                <div className="text-2xl font-bold text-primary">{stats.positiveRate}%</div>
                <div className="text-sm text-muted-foreground">Satisfaction</div>
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground text-center py-4">No feedback data yet</p>
          )}
        </CardContent>
      </Card>

      {/* Articles needing improvement */}
      {articlesNeedingImprovement && articlesNeedingImprovement.length > 0 && (
        <Card className="border-amber-200 dark:border-amber-900">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-amber-600">
              <AlertTriangle className="h-5 w-5" />
              Articles Needing Improvement
            </CardTitle>
            <CardDescription>
              These KB articles have received negative feedback and may need updates
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {articlesNeedingImprovement.map(article => (
                <Link
                  key={article.id}
                  to={`/admin/knowledge-base/${article.slug}`}
                  className="flex items-center justify-between p-3 rounded-lg border hover:bg-muted/50 transition-colors"
                >
                  <span className="font-medium">{article.title}</span>
                  <div className="flex items-center gap-3 text-sm">
                    <span className="text-green-600 flex items-center gap-1">
                      <ThumbsUp className="h-3 w-3" /> {article.positive_feedback_count || 0}
                    </span>
                    <span className="text-red-600 flex items-center gap-1">
                      <ThumbsDown className="h-3 w-3" /> {article.negative_feedback_count || 0}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recent feedback */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Feedback</CardTitle>
        </CardHeader>
        <CardContent>
          {feedbackLoading ? (
            <div className="flex items-center justify-center p-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : recentFeedback && recentFeedback.length > 0 ? (
            <div className="space-y-3 max-h-64 overflow-y-auto">
              {recentFeedback.map(feedback => (
                <div 
                  key={feedback.id} 
                  className="flex items-start gap-3 p-3 rounded-lg border"
                >
                  <div className={feedback.rating === 'positive' 
                    ? 'text-green-500' 
                    : 'text-red-500'
                  }>
                    {feedback.rating === 'positive' 
                      ? <ThumbsUp className="h-4 w-4" /> 
                      : <ThumbsDown className="h-4 w-4" />
                    }
                  </div>
                  <div className="flex-1 min-w-0">
                    {feedback.user_question && (
                      <p className="text-sm font-medium truncate">
                        Q: {feedback.user_question}
                      </p>
                    )}
                    {feedback.ai_response && (
                      <p className="text-xs text-muted-foreground line-clamp-2">
                        A: {feedback.ai_response}
                      </p>
                    )}
                    <time className="text-xs text-muted-foreground mt-1 block">
                      {formatDateTime(feedback.created_at, { hour: undefined, minute: undefined })}
                    </time>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground text-center py-4">No feedback yet</p>
          )}
        </CardContent>
      </Card>

      {/* Export for fine-tuning */}
      <Card>
        <CardHeader>
          <CardTitle>Export for Fine-tuning</CardTitle>
          <CardDescription>
            Download positive-rated Q&A pairs in JSONL format for model fine-tuning
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button 
            variant="outline" 
            onClick={handleExport}
            disabled={isExporting || !stats?.positive}
          >
            {isExporting ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Download className="h-4 w-4 mr-2" />
            )}
            Export {stats?.positive || 0} positive conversations
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * The reach map for the public assistant. Rows resolve from where each
 * decision actually lives — never a second copy of the dial.
 */
function ChatReachRows({ kbIncluded, pagesIncluded }: { kbIncluded: boolean; pagesIncluded: boolean }) {
  const { data: productsSkill } = useQuery({
    queryKey: ['chat-reach', 'browse_products-scope'],
    queryFn: async () => {
      const { data } = await supabase
        .from('agent_skills').select('scope, enabled').eq('name', 'browse_products').maybeSingle();
      return data as { scope?: string; enabled?: boolean } | null;
    },
    staleTime: 30_000,
  });
  const productsReachable = !!productsSkill?.enabled && productsSkill?.scope !== 'internal';

  const Row = ({ ok, label, why }: { ok: boolean; label: string; why: React.ReactNode }) => (
    <div className="flex items-start gap-2 py-1.5 text-sm">
      <span className={ok ? 'text-primary' : 'text-muted-foreground'}>{ok ? '✓' : '✗'}</span>
      <span className="font-medium w-40 shrink-0">{label}</span>
      <span className="text-muted-foreground">{why}</span>
    </div>
  );

  return (
    <div className="divide-y">
      <Row ok={kbIncluded} label="Knowledge Base" why="Published articles as context — your setting below." />
      <Row ok={pagesIncluded} label="Website pages" why="Published page content as context — your setting below." />
      <Row ok={false} label="Wiki" why="Internal by design: the wiki grounds staff surfaces (FlowWork), never visitors." />
      <Row
        ok={productsReachable}
        label="Products"
        why={
          <>Not context — a live lookup through the <code className="text-xs">browse_products</code> skill
          (prices and stock stay fresh). Its public/internal switch lives per skill in{' '}
          <Link to="/admin/skills" className="text-primary hover:underline">Skills</Link>
          {productsReachable ? ' — currently public on this instance.' : ' — currently internal on this instance, so the assistant tells the service story from identity and pages instead of listing SKUs.'}</>
        }
      />
    </div>
  );
}
