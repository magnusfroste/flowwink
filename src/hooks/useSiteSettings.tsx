import { logger } from '@/lib/logger';
import { defaultFeedbackSettings, type FeedbackSettings } from '@/lib/feedback-endpoint';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import type { Json } from '@/integrations/supabase/types';
import { FALLBACK_CURRENCY } from '@/lib/platform-fallbacks';
import { coverDialFromQuery, type BlogCoverDial, type BlogCoverStyle } from '@/lib/blog-cover';
import { HOME_SETTING_KEYS, resolveHome, type Home, type HomeSettingRows } from '../../supabase/functions/_shared/locale/home';
import { readDocumentPage, type DocumentPage } from '@/lib/document-page';


export interface GeneralSettings {
  homepageSlug: string;
  selectedTemplate?: string;
  contentReviewEnabled?: boolean;
  /**
   * Public site URL (e.g. https://www.autoversio.ai). Used by backend skills
   * to build absolute links (contract signing, invoice PDFs, briefings, etc).
   * Falls back to the PUBLIC_SITE_URL env var on the backend when empty.
   */
  siteUrl?: string;
  /**
   * Slug of the page where published contract terms live (the page holding a
   * `terms` block). Generated agreements build their {{terms_url}} from
   * siteUrl + this slug. Unset → 'terms' (migration 20261002200000 wrote the
   * old Swedish fallback 'villkor' explicitly on every instance that had such
   * a page, so nothing moved for them).
   */
  termsSlug?: string;
  /**
   * ISO 3166-1 alpha-2 country code for the operating business. Used as the
   * suggestion input to the accounting locale pack installer (Sweden →
   * se-bas2024; other countries → ifrs-generic). Does NOT override an
   * existing choice — precedence is: existing choice > packForCountry(country)
   * > template default.
   */
  country?: string;
}

const defaultGeneralSettings: GeneralSettings = {
  homepageSlug: 'home',
  contentReviewEnabled: false,
  siteUrl: '',
  country: '',
};


export interface SeoSettings {
  siteTitle: string;
  titleTemplate: string;
  defaultDescription: string;
  ogImage: string;
  twitterHandle: string;
  googleSiteVerification: string;
  robotsIndex: boolean;
  robotsFollow: boolean;
  developmentMode: boolean;
  requireAuthInDevMode: boolean;
}

export interface PerformanceSettings {
  lazyLoadImages: boolean;
  prefetchLinks: boolean;
  minifyHtml: boolean;
  enableServiceWorker: boolean;
  imageCacheMaxAge: number;
  cacheStaticAssets: boolean;
  // Edge caching
  enableEdgeCaching: boolean;
  edgeCacheTtlMinutes: number;
}

export interface BrandingSettings {
  // Identity
  logo?: string;
  logoDark?: string;
  /**
   * Raster logo (PNG/JPG) for outbound email. Gmail and Outlook block SVG in
   * mail bodies, so when `logo` is an SVG the email shell falls back to a text
   * wordmark unless this is set. Not used anywhere on the website.
   */
  logoEmail?: string;
  favicon?: string;
  organizationName?: string;
  brandTagline?: string;
  
  // Admin panel branding
  adminName?: string;
  
  // Colors (HSL format)
  primaryColor?: string;
  /**
   * Optional dark-theme override for primary. The design system was born with
   * TWO primaries (index.css: deep 220 100% 26% light / lifted 210 60% 60%
   * dark) but branding used to flatten both to one value — the unsatisfiable
   * contrast loop Magnus hit when locking optic to dark (2026-08-26): links on
   * dark want a light primary, which then fails as a surface under the theme's
   * near-black foreground. Unset = primaryColor is used in both themes, with
   * the foreground auto-derived per theme (see applyBrandingToDocument).
   * Naming follows the logoDark convention.
   */
  primaryColorDark?: string;
  secondaryColor?: string;
  accentColor?: string;
  /**
   * The page GROUND per theme (HSL): `backgroundColor` where the page is light,
   * `backgroundColorDark` where it is dark. Unset = the design system's own
   * (near-white / dark navy). A manual whose dark ground is pure black sets
   * the dark one; the inverse band of each theme takes the other's.
   */
  backgroundColor?: string;
  backgroundColorDark?: string;
  /**
   * The light tone of the brand's PIXEL GRADIENT (HSL) — Synclair's frost
   * blue, used only inside the gradient. Read by the pixel-gradient divider
   * (--gradient-highlight); unset = the gradient runs ground → primary → ground.
   */
  gradientHighlight?: string;
  /**
   * The renderer's AUTOMATIC band alternation: every second plain block
   * (not full-bleed, not self-styled, no sectionBackground of its own) gets
   * a muted tint. auto (default) keeps it; none paints every plain block on
   * the page ground — a flat design (Synclair's draft changes surface only
   * through its pixel gradient) or a site that bands by hand. Until
   * 2026-10-21 the only way off was sectionBackground "none" per block.
   */
  sectionAlternation?: 'auto' | 'none';
  
  // Typography
  headingFont?: string;
  bodyFont?: string;
  /**
   * Heading STYLE — the dials a font name does not carry. Synclair's ChatGPT
   * (2026-10-19) wanted uppercase, weight 800, tight tracking; with no dial it
   * wrote 84 CSS rules with !important into custom_scripts. Unset = the base
   * stylesheet's bold / tight / no transform.
   */
  headingTransform?: 'none' | 'uppercase';
  headingWeight?: 'semibold' | 'bold' | 'black';
  headingTracking?: 'tight' | 'normal' | 'wide';
  /**
   * Heading COLOUR per surface — Synclair's manual: yellow headings on a dark
   * ground, deep blue on a light one. `headingColor` where the page is light,
   * `headingColorDark` where it is dark; the inverse section swaps them.
   * foreground (default) = headings follow the text.
   */
  headingColor?: 'foreground' | 'primary' | 'accent';
  headingColorDark?: 'foreground' | 'primary' | 'accent';
  /**
   * The logo-mark ANIMATED (mp4/webm), per surface like the logos: `logoAnimation`
   * plays where `logo` shows, `logoAnimationDark` where `logoDark` shows. The
   * header plays it and settles into the static logo (see BrandMark). Mode:
   * once per browser session (default), loop, or off.
   */
  logoAnimation?: string;
  logoAnimationDark?: string;
  logoAnimationMode?: 'once' | 'loop' | 'off';
  
  // Appearance
  borderRadius?: 'none' | 'sm' | 'md' | 'lg';
  shadowIntensity?: 'none' | 'subtle' | 'medium';
  heroOverlayOpacity?: 'none' | 'light' | 'medium' | 'strong';
  scrollAnimations?: 'on' | 'eager' | 'off';
  
  /**
   * Identity: the organisation NAME next to the mark in the public header. The
   * only owner — the header block (layout: show logo, logo size) carried a copy
   * until 2026-10-02 and the header OR-ed them. Logo visibility and size are
   * header layout and live on the header block, not here.
   */
  showNameWithLogo?: boolean;
  
  // Theme toggle
  allowThemeToggle?: boolean;
  defaultTheme?: 'light' | 'dark' | 'system';
}

export const defaultBrandingSettings: BrandingSettings = {
  logo: '',
  logoDark: '',
  favicon: '',
  organizationName: '',
  brandTagline: '',
  adminName: '', // Empty default — the sidebar and sign-in fall back to the organisation's name, then "FlowWink"
  primaryColor: '220 100% 26%',
  secondaryColor: '210 40% 96%',
  accentColor: '199 89% 48%',
  headingFont: 'PT Serif',
  bodyFont: 'Inter',
  borderRadius: 'md',
  shadowIntensity: 'subtle',
  heroOverlayOpacity: 'medium',
  scrollAnimations: 'on',
  showNameWithLogo: false,
  allowThemeToggle: true,
  defaultTheme: 'light',
};


const defaultSeoSettings: SeoSettings = {
  siteTitle: '',
  titleTemplate: '%s',
  defaultDescription: '',
  ogImage: '',
  twitterHandle: '',
  googleSiteVerification: '',
  robotsIndex: true,
  robotsFollow: true,
  developmentMode: false,
  requireAuthInDevMode: false,
};

const defaultPerformanceSettings: PerformanceSettings = {
  lazyLoadImages: true,
  prefetchLinks: true,
  minifyHtml: false,
  enableServiceWorker: false,
  imageCacheMaxAge: 31536000,
  cacheStaticAssets: true,
  enableEdgeCaching: false,
  edgeCacheTtlMinutes: 5,
};

export interface CustomScriptsSettings {
  headStart: string;
  headEnd: string;
  bodyStart: string;
  bodyEnd: string;
}

const defaultCustomScriptsSettings: CustomScriptsSettings = {
  headStart: '',
  headEnd: '',
  bodyStart: '',
  bodyEnd: '',
};

export interface CookieBannerSettings {
  enabled: boolean;
  title: string;
  description: string;
  policyLinkText: string;
  policyLinkUrl: string;
  acceptButtonText: string;
  rejectButtonText: string;
}

const defaultCookieBannerSettings: CookieBannerSettings = {
  enabled: true,
  title: 'We use cookies',
  description: 'We use cookies to improve your experience on our website, analyze traffic, and personalize content. By clicking "Accept all", you consent to our use of cookies.',
  policyLinkText: 'Read our Privacy Policy',
  policyLinkUrl: '/privacy-policy',
  acceptButtonText: 'Accept all',
  rejectButtonText: 'Essential only',
};

export interface MaintenanceSettings {
  enabled: boolean;
  title: string;
  message: string;
  expectedEndTime?: string;
}

export const defaultMaintenanceSettings: MaintenanceSettings = {
  enabled: false,
  title: 'Site under maintenance',
  message: 'We are currently performing scheduled maintenance. The site will be back online shortly.',
  expectedEndTime: '',
};

// Chat settings
export type ChatAiProvider = 'openai' | 'gemini' | 'local' | 'n8n';
/** Per-surface provider pin for the public chat; 'system' = follow the AI map. */
export type ChatProviderOverride = 'system' | 'openai' | 'gemini' | 'anthropic';
export type ChatSttProvider = 'browser' | 'openai' | 'gemini' | 'local' | 'elevenlabs';
export type ChatTtsProvider = 'none' | 'openai' | 'gemini' | 'local';
export type ChatWidgetStyle = 'floating' | 'pill' | 'expanded';
export type ChatWidgetSize = 'sm' | 'md' | 'lg';

export interface ChatSettings {
  // Core — `enabled` is deprecated; module on/off is the single source of truth
  /** @deprecated Use useIsModuleEnabled('chat') instead */
  enabled: boolean;
  title: string;
  placeholder: string;
  welcomeMessage: string;
  
  // AI-leverantör: 'n8n' är ett vägval ut ur plattformen; allt annat betyder
  // "plattformens AI" (historiskt default 'openai' på de flesta rader).
  aiProvider: ChatAiProvider;
  /**
   * Chattens egen LEVERANTÖR — aldrig modell. 'system' följer AI-kartan
   * (site_settings.system_ai); en molnleverantör pinnar bara den publika
   * chatten dit medan FlowWork, FlowPilot och alla interna skills kör kvar på
   * kartans leverantör. Modellerna kommer alltid ur kartans tabell per
   * leverantör. (De gamla modellfälten openaiModel/geminiModel/localEndpoint
   * m.fl. lästes inte av någon sedan kartan infördes och är borta ur typen;
   * raderna i DB får behålla dem.)
   */
  providerOverride: ChatProviderOverride;

  // N8N Integration - webhook config (keys managed via integrations or Supabase secrets)
  n8nWebhookUrl: string;
  n8nWebhookType: 'chat' | 'generic';
  n8nTriggerMode: 'always' | 'keywords' | 'fallback';
  n8nTriggerKeywords: string[];
  
  // System prompt
  systemPrompt: string;
  
  // Tool Calling (Agentic AI)
  toolCallingEnabled: boolean;
  /** Optional allow-list of skill names (FlowPilot action skills). Empty = all external skills. */
  allowedSkillNames: string[];
  /** May the chat search the web (any provider of the web layer). */
  webSearchEnabled?: boolean;
  /** Legacy name of webSearchEnabled — still read and written. */
  firecrawlSearchEnabled: boolean;
  humanHandoffEnabled: boolean;
  /** Routing policy for ALL inbound channels (web, telegram, sms, voice).
   *  ai_first   = AI answers, escalates on demand (default, today's behavior)
   *  human_first= goes directly to live-support; AI fallback only if no agent online
   *  ai_only    = AI always answers, no escalation
   *  human_only = always live-support; never AI (queues if offline) */
  routingMode: 'ai_first' | 'human_first' | 'ai_only' | 'human_only';
  sentimentDetectionEnabled: boolean;
  sentimentThreshold: number; // 0-10, triggers handoff when exceeded
  localSupportsToolCalling: boolean; // Whether local AI supports OpenAI-compatible tool calling
  
  // General Knowledge
  allowGeneralKnowledge: boolean; // Allow AI to use its own knowledge beyond page content
  
  // Widget settings
  widgetEnabled: boolean;
  widgetPosition: 'bottom-right' | 'bottom-left';
  widgetButtonText: string;
  widgetStyle: ChatWidgetStyle;
  widgetSize: ChatWidgetSize;
  widgetMaxPrompts: number;
  widgetShowOnMobile: boolean;

  /** Lead capture: after the visitor's first message, show a dismissible
   *  email prompt that creates/associates a CRM lead (source 'chat-widget'). */
  leadCaptureEnabled: boolean;

  // Landing page
  landingPageEnabled: boolean;
  
  // Block
  blockEnabled: boolean;
  
  // Privacy & Compliance
  saveConversations: boolean;
  anonymizeData: boolean;
  auditLogging: boolean;
  dataRetentionDays: number;
  
  // Knowledge Base (CAG)
  includeContentAsContext: boolean;
  contentContextMaxTokens: number;
  includedPageSlugs: string[];
  
  // KB Articles in context
  includeKbArticles: boolean;
  
  // Context indicator
  showContextIndicator: boolean;
  
  // Feedback
  feedbackEnabled: boolean;
  
  // Suggested prompts (shown in empty state)
  suggestedPrompts: string[];
  
  // Live agent indicator settings
  showLiveAgentBanner: boolean;
  liveAgentIconStyle: 'avatar' | 'person' | 'headphones';
  
  // Chat appearance
  showChatIcons: boolean;


  
  // Speech — STT & TTS
  sttProvider: ChatSttProvider;
  sttLocalEndpoint: string;  // OpenAI-compatible Whisper endpoint
  sttLocalModel: string;
  ttsProvider: ChatTtsProvider;
  ttsLocalEndpoint: string;  // OpenAI-compatible TTS endpoint
  ttsLocalModel: string;
  ttsVoice: string;          // Voice ID (e.g. 'alloy', 'shimmer')
  ttsAutoPlay: boolean;      // Auto-play TTS in check-in mode
}

export const defaultChatSettings: ChatSettings = {
  enabled: false,
  title: 'AI Assistant',
  placeholder: 'Ask a question...',
  welcomeMessage: 'Hi! How can I help you today?',
  aiProvider: 'openai',
  providerOverride: 'system',
  n8nWebhookUrl: '',
  n8nWebhookType: 'chat',
  n8nTriggerMode: 'always',
  n8nTriggerKeywords: [],
  systemPrompt: 'You are a helpful AI assistant. Always respond in the same language the user writes in.',
  toolCallingEnabled: false,
  allowedSkillNames: [],
  firecrawlSearchEnabled: false,
  humanHandoffEnabled: false,
  routingMode: 'ai_first',
  sentimentDetectionEnabled: true,
  sentimentThreshold: 7,
  localSupportsToolCalling: false,
  allowGeneralKnowledge: false,
  widgetEnabled: false,
  widgetPosition: 'bottom-right',
  widgetButtonText: 'Chat with us',
  widgetStyle: 'floating',
  widgetSize: 'md',
  widgetMaxPrompts: 3,
  widgetShowOnMobile: true,
  leadCaptureEnabled: false,
  landingPageEnabled: false,
  blockEnabled: true,
  saveConversations: true,
  anonymizeData: false,
  auditLogging: true,
  dataRetentionDays: 90,
  includeContentAsContext: false,
  contentContextMaxTokens: 50000,
  includedPageSlugs: [],
  includeKbArticles: false,
  showContextIndicator: true,
  feedbackEnabled: true,
  suggestedPrompts: [
    'What can you help me with?',
    'Tell me about your services',
    'How do I book an appointment?',
  ],
  showLiveAgentBanner: true,
  liveAgentIconStyle: 'avatar',
  showChatIcons: true,
  sttProvider: 'browser',
  sttLocalEndpoint: '',
  sttLocalModel: 'whisper-1',
  ttsProvider: 'none',
  ttsLocalEndpoint: '',
  ttsLocalModel: 'tts-1',
  ttsVoice: 'alloy',
  ttsAutoPlay: false,
};

// Generic hook for fetching settings
function useSiteSettings<T>(key: string, defaultValue: T) {
  return useQuery({
    queryKey: ['site-settings', key],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('site_settings')
        .select('value')
        .eq('key', key)
        .maybeSingle();

      if (error) throw error;
      if (!data?.value) return defaultValue;
      // Always merge with defaults so new fields get their default values
      return { ...defaultValue, ...(data.value as unknown as T) };
    },
    staleTime: 1000 * 60 * 5,
  });
}

// Generic hook for updating settings
function useUpdateSiteSettings<T>(key: string, successMessage: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (settings: T) => {
      const { data: existing } = await supabase
        .from('site_settings')
        .select('id')
        .eq('key', key)
        .maybeSingle();

      const jsonValue = settings as unknown as Json;

      if (existing) {
        // .select().single() makes an RLS-blocked write ERROR instead of
        // silently updating zero rows and toasting success (Svante edited the
        // chat prompt as sales/marketing, saw "saved", nothing was written —
        // the read-back rule: never trust a write you did not read back).
        const { error } = await supabase
          .from('site_settings')
          .update({ 
            value: jsonValue,
            updated_at: new Date().toISOString()
          })
          .eq('key', key)
          .select('key')
          .single();

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('site_settings')
          .insert({ 
            key, 
            value: jsonValue
          });

        if (error) throw error;
      }

      return settings;
    },
    onSuccess: (settings) => {
      queryClient.setQueryData(['site-settings', key], settings);
      // Narrower readers of the same row (useSiteLanguages' declared-or-not
      // query) live under longer keys — refetch those, keep the one just set.
      queryClient.invalidateQueries({
        predicate: (q) => q.queryKey.length > 2 && q.queryKey[0] === 'site-settings' && q.queryKey[1] === key,
      });
      // The business's home is read from four keys at once.
      if ((HOME_SETTING_KEYS as readonly string[]).includes(key)) {
        queryClient.invalidateQueries({ queryKey: BUSINESS_HOME_QUERY_KEY });
      }
      toast({
        title: 'Saved',
        description: successMessage,
      });
    },
    onError: (error) => {
      toast({
        title: 'Error',
        description: 'Could not save settings.',
        variant: 'destructive',
      });
      logger.error(`Failed to update ${key} settings:`, error);
    },
  });
}


// UI-text hooks — the flat visitor-string pack read by src/lib/ui-text.tsx.
// The updater takes the FULL map; callers merge their keys into the current
// map first so other translations survive (the pack is shared by cookie
// banner, search empty-states, chat lead capture, …).
export function useUiTextSettings() {
  // Values are strings in the base layer and objects under `@<locale>` overlay
  // keys — see src/lib/ui-text.tsx. Typed honestly so a writer cannot assume
  // the map is flat and quietly drop a translation overlay.
  return useSiteSettings<Record<string, string | Record<string, string>>>('ui_text', {});
}

export function useUpdateUiTextSettings() {
  return useUpdateSiteSettings<Record<string, string | Record<string, string>>>('ui_text', 'Visitor texts updated.');
}

// SEO hooks
export function useSeoSettings() {
  return useSiteSettings<SeoSettings>('seo', defaultSeoSettings);
}

// Security — the dials the role gate reads. session_mfa_ok() in the database
// reads `security.mfaRequiredForStaff` by this exact key.
export interface SecuritySettings {
  /** Staff must enroll a second factor; a staff session without one reads nothing until it has. */
  mfaRequiredForStaff: boolean;
}

export const defaultSecuritySettings: SecuritySettings = { mfaRequiredForStaff: false };

export function useSecuritySettings() {
  return useSiteSettings<SecuritySettings>('security', defaultSecuritySettings);
}

export function useUpdateSecuritySettings() {
  return useUpdateSiteSettings<SecuritySettings>('security', 'Security settings have been updated.');
}

// Feedback hooks — where this instance sends feedback and its daily ping
// (src/lib/feedback-endpoint.ts owns the default and the shape).
export function useFeedbackSettings() {
  return useSiteSettings<FeedbackSettings>('feedback', defaultFeedbackSettings);
}

export function useUpdateFeedbackSettings() {
  return useUpdateSiteSettings<FeedbackSettings>('feedback', 'Feedback settings have been updated.');
}

export function useUpdateSeoSettings() {
  return useUpdateSiteSettings<SeoSettings>('seo', 'SEO settings have been updated.');
}

// Performance hooks
export function usePerformanceSettings() {
  return useSiteSettings<PerformanceSettings>('performance', defaultPerformanceSettings);
}

export function useUpdatePerformanceSettings() {
  return useUpdateSiteSettings<PerformanceSettings>('performance', 'Performance settings have been updated.');
}

// The page every printed document is on — src/lib/document-page.ts.
export function useDocumentPage() {
  const q = useSiteSettings<Record<string, unknown>>('document_page', {});
  return { ...q, page: readDocumentPage(q.data) };
}

export function useUpdateDocumentPage() {
  return useUpdateSiteSettings<DocumentPage>('document_page', 'Page setup has been updated.');
}

// Branding hooks
export function useBrandingSettings() {
  return useSiteSettings<BrandingSettings>('branding', defaultBrandingSettings);
}

export function useUpdateBrandingSettings() {
  return useUpdateSiteSettings<BrandingSettings>('branding', 'Branding settings have been updated.');
}

// Custom Scripts hooks
export function useCustomScriptsSettings() {
  return useSiteSettings<CustomScriptsSettings>('custom_scripts', defaultCustomScriptsSettings);
}

export function useUpdateCustomScriptsSettings() {
  return useUpdateSiteSettings<CustomScriptsSettings>('custom_scripts', 'Script settings have been updated.');
}

// Cookie Banner hooks
export function useCookieBannerSettings() {
  return useSiteSettings<CookieBannerSettings>('cookie_banner', defaultCookieBannerSettings);
}

export function useUpdateCookieBannerSettings() {
  return useUpdateSiteSettings<CookieBannerSettings>('cookie_banner', 'Cookie settings have been updated.');
}

// Maintenance hooks
export function useMaintenanceSettings() {
  return useSiteSettings<MaintenanceSettings>('maintenance', defaultMaintenanceSettings);
}

export function useUpdateMaintenanceSettings() {
  return useUpdateSiteSettings<MaintenanceSettings>('maintenance', 'Maintenance settings have been updated.');
}

// Chat hooks
export function useChatSettings() {
  return useSiteSettings<ChatSettings>('chat', defaultChatSettings);
}

export function useUpdateChatSettings() {
  return useUpdateSiteSettings<ChatSettings>('chat', 'Chat settings have been updated.');
}

// General settings hooks
export function useGeneralSettings() {
  return useSiteSettings<GeneralSettings>('general', defaultGeneralSettings);
}

export function useUpdateGeneralSettings() {
  return useUpdateSiteSettings<GeneralSettings>('general', 'General settings have been updated.');
}

/**
 * Platform locale defaults — presentation-level formatting for the whole app.
 * NOT the accounting/functional currency (that stays on the accounting locale
 * pack). Consumed by usePlatformFormat().
 */
export interface PlatformLocaleSettings {
  /**
   * BCP-47, e.g. sv-SE. Legacy: a stored value still wins (resolveHome), but
   * the card no longer writes one — the locale is the site's language in the
   * business's country (docs/architecture/locale-and-formatting.md).
   */
  default_locale?: string;
  /** ISO 4217, e.g. SEK — the fallback display currency (symbol only). */
  default_currency: string;
  /** IANA, e.g. Europe/Stockholm — applied to timestamps, never to date-only. */
  default_timezone: string;
  /**
   * Decimals shown in money amounts everywhere (deals, quotes, invoices,
   * accounting …): 'auto' = the currency's own (öre for SEK), 0 = whole
   * units. Display only — amounts are stored and computed in minor units.
   */
  amount_decimals?: 'auto' | 0 | 2;
}

const defaultPlatformLocaleSettings: PlatformLocaleSettings = {
  default_locale: 'sv-SE',
  default_currency: 'SEK',
  default_timezone: 'Europe/Stockholm',
};

export interface QuoteProcessSettings {
  /** What accepting a quote means for the business.
   *  'invoice'  — Quote-to-Cash: accept auto-creates a draft invoice and the
   *               public page offers Pay now. Right for straightforward sales.
   *  'contract' — Two-step: accept expresses intent, the binding moment is the
   *               agreement signature, invoicing follows delivery. quote-sign
   *               reads the same setting server-side. */
  accept_behavior: 'invoice' | 'contract';
}

const defaultQuoteProcessSettings: QuoteProcessSettings = {
  accept_behavior: 'invoice',
};

export function useQuoteProcessSettings() {
  return useSiteSettings<QuoteProcessSettings>('quotes', defaultQuoteProcessSettings);
}

export function useUpdateQuoteProcessSettings() {
  return useUpdateSiteSettings<QuoteProcessSettings>('quotes', 'Quote process updated.');
}

export interface SalesPipelineSettings {
  /** Which derived figure headlines a recurring deal (recurring-value model).
   *  'per_period' — the product's period price with its dimension (10 000/mo)
   *  'arr'        — annualised, so a 10 000/mo deal isn't shown 12× smaller
   *                 than a 120 000 one-time deal (the default)
   *  'tcv'        — per-period × the product's suggested term; falls back to
   *                 ARR when no term is known.
   *  One-time deals always show the plain amount — the basis only matters when
   *  a cadence exists. */
  deal_value_basis: 'per_period' | 'arr' | 'tcv';
}

const defaultSalesPipelineSettings: SalesPipelineSettings = {
  deal_value_basis: 'arr',
};

export function useSalesPipelineSettings() {
  return useSiteSettings<SalesPipelineSettings>('sales_pipeline', defaultSalesPipelineSettings);
}

export function useUpdateSalesPipelineSettings() {
  return useUpdateSiteSettings<SalesPipelineSettings>('sales_pipeline', 'Pipeline settings updated.');
}

export interface SiteLanguages {
  /** The language a visitor gets when they have not asked for another. */
  default: string;
  /** Every language the site publishes content in, including the default. */
  enabled: string[];
}

const FALLBACK: SiteLanguages = { default: 'en', enabled: ['en'] };

/**
 * The languages this site publishes in, declared rather than inferred.
 *
 * Before this existed, the set was computed by scanning which pages happened to
 * carry a locale, and the default was read off `platform_locale` — a setting
 * that governs number and date FORMAT. Three things followed, all the same
 * mistake: adding a language was a side effect of creating a page, the default
 * could not be changed because there was no dial, and `pages.locale` defaulted
 * to 'en' in the schema, so every reader had to guess whether an 'en' meant
 * English or meant nobody chose.
 *
 * A note on what is NOT here: English is not automatically enabled. For the
 * product's own chrome English genuinely is the floor — every `t()` call site
 * carries it and it cannot be removed. But a page has no free English version;
 * one exists only if somebody wrote it. Listing a language nobody has published
 * would put a door in the switcher that opens onto nothing.
 */
export function useSiteLanguages() {
  // Read the ROW, not the merged-with-defaults value: the generic settings
  // hook answers a missing row with its default, which made isDeclared true
  // on every site (the very optictunnels bug the flag exists for). The key
  // extends ['site-settings','site_languages'], so saving still invalidates it.
  const query = useQuery({
    queryKey: ['site-settings', 'site_languages', 'declared'],
    queryFn: async (): Promise<SiteLanguages | null> => {
      const { data, error } = await supabase.from('site_settings').select('value').eq('key', 'site_languages').maybeSingle();
      if (error) throw error;
      return data?.value ? { ...FALLBACK, ...(data.value as unknown as SiteLanguages) } : null;
    },
    staleTime: 1000 * 60 * 5,
  });
  const value = query.data ?? FALLBACK;
  const enabled = value.enabled?.length ? value.enabled : [value.default || 'en'];
  return {
    ...query,
    defaultLanguage: (value.default || 'en').toLowerCase(),
    languages: enabled.map((l) => l.toLowerCase()),
    /** True when the site publishes in more than one language. */
    isMultilingual: enabled.length > 1,
    /**
     * Whether the site has actually DECLARED its languages, or we are looking
     * at the fallback.
     *
     * The two are not the same answer and one caller must tell them apart:
     * hreflang's `x-default` names the version a stranger should get, and
     * naming the wrong one sends the wrong market to the wrong page. On
     * optictunnels.se the fallback pointed x-default at the ENGLISH page of a
     * Swedish site, because the row was unreadable to anonymous visitors and
     * the query answered with zero rows rather than an error. A guess that
     * looks like knowledge is the whole problem.
     */
    isDeclared: query.data != null,
  };
}

export function useUpdateSiteLanguages() {
  return useUpdateSiteSettings<SiteLanguages>('site_languages', 'Languages updated.');
}

const BUSINESS_HOME_QUERY_KEY = ['site-settings', '__business-home'] as const;

/**
 * The business's home — country, currency, time zone, format locale — read
 * the way every e-mail and PDF reads it (resolveHome in _shared/locale/home.ts),
 * so the admin and the server cannot disagree on how an amount looks.
 * docs/architecture/locale-and-formatting.md.
 *
 * RLS decides which keys a reader sees: an anonymous visitor gets the public
 * ones, and resolveHome fills the rest from the country or the fallback.
 */
export function useBusinessHome() {
  return useQuery({
    queryKey: BUSINESS_HOME_QUERY_KEY,
    queryFn: async (): Promise<Home> => {
      const { data, error } = await supabase
        .from('site_settings')
        .select('key, value')
        .in('key', [...HOME_SETTING_KEYS]);
      if (error) {
        logger.error('[business-home] settings read failed — using the platform default:', error);
      }
      const rows: HomeSettingRows = {};
      for (const r of data ?? []) (rows as Record<string, unknown>)[r.key] = r.value;
      return resolveHome(rows);
    },
    staleTime: 1000 * 60 * 5,
  });
}

export function usePlatformLocaleSettings() {
  return useSiteSettings<PlatformLocaleSettings>('platform_locale', defaultPlatformLocaleSettings);
}

export function useUpdatePlatformLocaleSettings() {
  return useUpdateSiteSettings<PlatformLocaleSettings>(
    'platform_locale',
    'Platform locale defaults have been updated.',
  );
}

// Blog settings
export interface BlogSettings {
  enabled: boolean;
  postsPerPage: number;
  showAuthorBio: boolean;
  showReadingTime: boolean;
  showReviewer: boolean;
  archiveTitle: string;
  /** @deprecated Never read: the blog lives at /blog (a fixed system route). docs/architecture/addresses.md */
  archiveSlug: string;
  rssEnabled: boolean;
  rssTitle: string;
  rssDescription: string;
  /**
   * The word floor an agent-written post must clear (write_blog_post and
   * manage_blog_posts update refuse a shorter body, CONTENT_TOO_THIN). 0 turns
   * it off. A person in the editor is never gated.
   */
  minWords: number;
  /**
   * What a post's picture is, everywhere one is shown (cards, the post hero,
   * the latest-posts block, the share card): 'photo' — the post's featured
   * image, as always; 'brand' — a cover drawn from the site's branding
   * (BlogCover), the same motif on every post and never an off-topic stock
   * photo. write_blog_post fetches no stock photo in brand mode.
   */
  coverStyle: BlogCoverStyle;
}

export const defaultBlogSettings: BlogSettings = {
  enabled: true,
  postsPerPage: 10,
  minWords: 600,
  coverStyle: 'photo',
  showAuthorBio: true,
  showReadingTime: true,
  showReviewer: false,
  // English, like every other default in the product. 'Blogg' sat here for
  // months and was the reason an English page showed a Swedish menu item —
  // nobody had chosen it, it was simply what the code fell back to. A Swedish
  // site sets its own word; the product does not assume a country.
  archiveTitle: 'Blog',
  archiveSlug: 'blog',
  rssEnabled: true,
  rssTitle: 'RSS Feed',
  rssDescription: 'Latest posts from our blog',
};

export function useBlogSettings() {
  return useSiteSettings<BlogSettings>('blog', defaultBlogSettings);
}

/**
 * The blog's cover dial (blog.coverStyle): 'pending' until the settings have
 * loaded (never an assumed 'photo' — that flashed the stock photo on a
 * brand-mode site), 'photo' when unset or when the read failed.
 */
export function useBlogCoverStyle(): BlogCoverDial {
  const { data, isError } = useBlogSettings();
  return coverDialFromQuery({ data, isError });
}

export function useUpdateBlogSettings() {
  return useUpdateSiteSettings<BlogSettings>('blog', 'Blog settings have been updated.');
}


// AEO (Answer Engine Optimization) settings
export type SchemaOrgType = 
  | 'Organization'
  | 'LocalBusiness'
  | 'ProfessionalService'
  | 'MedicalOrganization'
  | 'EducationalOrganization'
  | 'GovernmentOrganization'
  | 'Corporation';

export interface BusinessHours {
  dayOfWeek: string[];
  opens: string;
  closes: string;
}

export interface AeoSettings {
  // General
  enabled: boolean;
  organizationName: string;
  shortDescription: string;
  contactEmail: string;
  primaryLanguage: string;
  
  // llms.txt configuration
  llmsTxtEnabled: boolean;
  llmsTxtExcludedSlugs: string[];
  llmsFullTxtEnabled: boolean;
  maxWordsPerPage: number;
  
  // Schema.org / JSON-LD
  schemaOrgEnabled: boolean;
  schemaOrgType: SchemaOrgType;
  schemaOrgLogo: string;
  socialProfiles: string[];
  
  // LocalBusiness specific
  businessHours: BusinessHours[];
  priceRange: string;
  
  // FAQ Schema (auto-generated from accordion blocks)
  faqSchemaEnabled: boolean;
  
  // Article Schema for blog posts
  articleSchemaEnabled: boolean;
  
  // Sitemap
  sitemapEnabled: boolean;
  sitemapChangefreq: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';
  sitemapPriority: number;
}

const defaultAeoSettings: AeoSettings = {
  enabled: false,
  organizationName: '',
  shortDescription: '',
  contactEmail: '',
  primaryLanguage: 'en',
  llmsTxtEnabled: true,
  llmsTxtExcludedSlugs: [],
  llmsFullTxtEnabled: true,
  maxWordsPerPage: 2000,
  schemaOrgEnabled: true,
  schemaOrgType: 'Organization',
  schemaOrgLogo: '',
  socialProfiles: [],
  businessHours: [],
  priceRange: '',
  faqSchemaEnabled: true,
  articleSchemaEnabled: true,
  sitemapEnabled: true,
  sitemapChangefreq: 'weekly',
  sitemapPriority: 0.5,
};

export function useAeoSettings() {
  return useSiteSettings<AeoSettings>('aeo', defaultAeoSettings);
}

export function useUpdateAeoSettings() {
  return useUpdateSiteSettings<AeoSettings>('aeo', 'AEO settings have been updated.');
}

// System AI settings (internal AI tools: text generation, company enrichment, lead qualification, etc.)
export type SystemAiProvider = 'openai' | 'gemini' | 'anthropic' | 'local';

/**
 * This settings row IS the platform's AI model map: per provider a fast tier
 * (`<provider>Model`, used for chat and tool execution) and a reasoning tier
 * (`<provider>ReasoningModel`). Everything that calls a model — the public
 * chat included — reads the map; Integrations only holds credentials.
 *
 * Model ids are deliberately plain `string`, not a union: the name is passed
 * straight through to the provider, so a model released tomorrow works without
 * a catalog update here (the same rule the local LLM always had). The UI keeps
 * a suggestion list, never a constraint.
 */
export interface SystemAiSettings {
  provider: SystemAiProvider;
  openaiModel: string;
  openaiReasoningModel: string;
  geminiModel: string;
  geminiReasoningModel: string;
  anthropicModel: string;
  anthropicReasoningModel: string;
  // Content generation preferences
  defaultTone: 'professional' | 'friendly' | 'formal';
  defaultLanguage: string;
}

const defaultSystemAiSettings: SystemAiSettings = {
  provider: 'openai',
  openaiModel: 'gpt-4.1-mini',
  openaiReasoningModel: 'gpt-4.1',
  geminiModel: 'gemini-2.5-flash',
  geminiReasoningModel: 'gemini-2.5-pro',
  anthropicModel: 'claude-sonnet-4-20250514',
  anthropicReasoningModel: 'claude-sonnet-4-20250514',
  defaultTone: 'professional',
  defaultLanguage: 'en',
};

export function useSystemAiSettings() {
  return useSiteSettings<SystemAiSettings>('system_ai', defaultSystemAiSettings);
}

export function useUpdateSystemAiSettings() {
  return useUpdateSiteSettings<SystemAiSettings>('system_ai', 'System AI settings have been updated.');
}

// Store / Commerce settings
export interface StoreSettings {
  currency: string;
  taxRate: number;
  taxDisplay: 'inclusive' | 'exclusive' | 'hidden';
  taxLabel: string;
  storeName: string;
  /**
   * Show the public storefront chrome (cart indicator). The ecommerce module
   * is more than a webshop — its product catalog feeds quotes and contracts —
   * so a service business (telco, consultancy) runs the module with the
   * storefront OFF. A dial, not a module split: the module id stays stable
   * (wire policy) and a shop instance sees zero change (defaults true).
   */
  storefront?: boolean;
}

export const defaultStoreSettings: StoreSettings = {
  currency: FALLBACK_CURRENCY,
  taxRate: 0,
  taxDisplay: 'hidden',
  taxLabel: 'VAT',
  storeName: '',
  storefront: true,
};

export function useStoreSettings() {
  return useSiteSettings<StoreSettings>('store', defaultStoreSettings);
}

export function useUpdateStoreSettings() {
  return useUpdateSiteSettings<StoreSettings>('store', 'Store settings have been updated.');
}

// Autonomy Schedule settings
export interface AutonomyScheduleSettings {
  timezone: string;
  heartbeatEnabled: boolean;
  heartbeatHours: number[]; // e.g. [0, 12] = twice daily
  briefingEnabled: boolean;
  briefingHour: number; // local hour, e.g. 8
  learnEnabled: boolean;
  learnHour: number; // local hour, e.g. 3
}

export const defaultAutonomyScheduleSettings: AutonomyScheduleSettings = {
  // Retired: the schedule runs on the business's time zone (Where the business is).
  timezone: '',
  heartbeatEnabled: true,
  heartbeatHours: [0, 12],
  briefingEnabled: true,
  briefingHour: 8,
  learnEnabled: true,
  learnHour: 3,
};

export function useAutonomyScheduleSettings() {
  return useSiteSettings<AutonomyScheduleSettings>('autonomy_schedule', defaultAutonomyScheduleSettings);
}

export function useUpdateAutonomyScheduleSettings() {
  return useUpdateSiteSettings<AutonomyScheduleSettings>('autonomy_schedule', 'Autonomy schedule has been updated.');
}

// Customer Portal settings — controls self-signup for end-customers (e-commerce,
// bookings, webinars, etc.). Separate from staff signup, which is governed by
// the global `auth.disable_signup` Supabase flag.
export interface CustomerPortalSettings {
  /** Customer-facing account features are enabled (login page, account section). */
  enabled: boolean;
  /** Visitors can self-register from the public site / checkout. */
  allowSelfSignup: boolean;
  /** Require email verification before customers can sign in. */
  requireEmailVerification: boolean;
  /** Allow placing an order without creating an account (e-commerce only). */
  guestCheckout: boolean;
}

export const defaultCustomerPortalSettings: CustomerPortalSettings = {
  enabled: true,
  allowSelfSignup: true,
  requireEmailVerification: true,
  guestCheckout: true,
};

export function useCustomerPortalSettings() {
  return useSiteSettings<CustomerPortalSettings>('customer_portal', defaultCustomerPortalSettings);
}

export function useUpdateCustomerPortalSettings() {
  return useUpdateSiteSettings<CustomerPortalSettings>('customer_portal', 'Customer portal settings have been updated.');
}

// Accounting preferences — number & date formatting, fiscal year, rounding.
// Locale/chart-of-accounts is stored separately in `accounting_locale`
// (see useAccountingLocale) so users can switch COA without losing formatting.
export interface AccountingPreferences {
  /** ISO 4217 currency code (e.g. SEK, EUR, USD). Locale pack default is used
   *  as the seed but this override wins for display. */
  currency: string;
  /** Currency symbol/position for display. */
  currencyPosition: 'prefix' | 'suffix';
  /** Number of decimal places shown in reports and amount fields. */
  decimals: 0 | 2;
  /** Decimal separator character. */
  decimalSeparator: '.' | ',';
  /** Thousands grouping separator. `space` = non-breaking space (Swedish style). */
  thousandsSeparator: ' ' | ',' | '.' | '';
  /** Date format for journal entries and reports. */
  dateFormat: 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'DD.MM.YYYY';
  /** Fiscal year start month (1 = January). */
  fiscalYearStartMonth: number;
  /** Rounding mode for VAT / template expansion. */
  rounding: 'half-up' | 'half-even' | 'down';
  /**
   * How often the VAT return is filed, as registered with the tax agency.
   * The statutory calendar (statutory_deadlines, check_books) and the VAT
   * declaration tab's default period read it.
   */
  vatReturnPeriod: 'monthly' | 'quarterly' | 'yearly';
  /**
   * The legal form, a declared fact: the income tax return and annual report
   * deadlines depend on it. Empty = not set, and the calendar says so instead
   * of guessing a company form.
   */
  legalForm: '' | 'limited_company' | 'sole_trader' | 'partnership' | 'other';
  /**
   * Where the books are kept. 'external' = another system (Fortnox, Visma …)
   * carries the ledger: FlowWink books nothing by itself and check_books has
   * nothing to say. The database reads it through books_kept_here().
   */
  ledger?: 'internal' | 'external';
}

export const defaultAccountingPreferences: AccountingPreferences = {
  currency: 'SEK',
  currencyPosition: 'suffix',
  decimals: 2,
  decimalSeparator: ',',
  thousandsSeparator: ' ',
  dateFormat: 'YYYY-MM-DD',
  fiscalYearStartMonth: 1,
  rounding: 'half-up',
  vatReturnPeriod: 'quarterly',
  legalForm: '',
  ledger: 'internal',
};

export function useAccountingPreferences() {
  return useSiteSettings<AccountingPreferences>('accounting_preferences', defaultAccountingPreferences);
}

export function useUpdateAccountingPreferences() {
  return useUpdateSiteSettings<AccountingPreferences>('accounting_preferences', 'Accounting preferences have been updated.');
}

// Re-export modules hooks for convenience
export { useModules, useUpdateModules, useIsModuleEnabled, useEnabledModules } from './useModules';
export type { ModulesSettings, ModuleConfig } from './useModules';

