import { useState, useMemo, useEffect } from 'react';
import {
  FileText,
  Palette,
  MessageSquare,
  Settings,
  Cookie,
  Search,
  ArrowRight,
  Check,
  X,
  AlertTriangle,
  Eye,
  Download,
  Send,
  ImageIcon,
  Trash2,
  Newspaper,
  BookOpen,
  Package,
  Users,
} from 'lucide-react';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';

import { Separator } from '@/components/ui/separator';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { StarterTemplate } from '@/data/templates';
import { cn } from '@/lib/utils';
import { countOf } from '@/lib/count-words';

export interface TemplateOverwriteOptions {
  pages: boolean;
  branding: boolean;
  chatSettings: boolean;
  headerSettings: boolean;
  footerSettings: boolean;
  seoSettings: boolean;
  cookieBannerSettings: boolean;
  blogPosts: boolean;
  kbContent: boolean;
  products: boolean;
  consultants: boolean;
  modules: boolean;
  // Additional options
  resetObjectives: boolean;
  clearMedia: boolean;
  downloadImages: boolean;
  publishPages: boolean;
  publishBlogPosts: boolean;
  publishKbArticles: boolean;
}

/**
 * Default install/overwrite options for a template.
 *
 * Content the template SHIPS defaults to ON: branded blog posts, KB articles,
 * products and consultant profiles are part of the site the template
 * describes (the flowwink-platform template without its 15 blog posts is not
 * that site). This replaced a hardcoded `blogPosts: false` era whose comment
 * said "module data is no longer seeded by templates" — that conflated two
 * different things. The distinction that holds: BRANDED content belongs to
 * the template; EDUCATIONAL state-space demo data belongs to each module's
 * "Seed demo data". A template with no blog simply shows no blog row.
 */
export function buildDefaultOverwriteOptions(
  template: StarterTemplate,
  templateImageCount: number,
): TemplateOverwriteOptions {
  return {
    pages: true,
    branding: true,
    chatSettings: true,
    headerSettings: true,
    footerSettings: true,
    seoSettings: true,
    cookieBannerSettings: true,
    blogPosts: !!template.blogPosts?.length,
    kbContent: !!template.kbCategories?.length,
    products: !!template.products?.length,
    consultants: !!template.consultants?.length,
    modules: !!template.requiredModules?.length,
    resetObjectives: false,
    clearMedia: false,
    downloadImages: templateImageCount > 0,
    publishPages: true,
    publishBlogPosts: !!template.blogPosts?.length,
    publishKbArticles: !!template.kbCategories?.length,
  };
}

interface ExistingContent {
  pagesCount: number;
  blogPostsCount: number;
  kbCategoriesCount: number;
  productsCount: number;
  mediaCount: number;
  hasBranding: boolean;
  hasChatSettings: boolean;
  hasFooter: boolean;
  hasSeo: boolean;
  hasCookieBanner: boolean;
}

interface TemplatePreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  template: StarterTemplate;
  existingContent: ExistingContent;
  templateImageCount: number;
  onApply: (options: TemplateOverwriteOptions) => void;
}

interface SettingRowProps {
  icon: React.ReactNode;
  label: string;
  templateValue: string | number;
  existingValue: string | number;
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
  hasExisting: boolean;
}

function SettingRow({ icon, label, templateValue, existingValue, enabled, onToggle, hasExisting }: SettingRowProps) {
  const willOverwrite = hasExisting && enabled;
  
  return (
    <div className={cn(
      "flex items-center justify-between py-3 px-4 rounded-lg transition-colors",
      enabled ? "bg-primary/5" : "bg-muted/30"
    )}>
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <div className={cn(
          "p-2 rounded-lg",
          enabled ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
        )}>
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <Label className="font-medium">{label}</Label>
            {willOverwrite && (
              <Badge variant="outline" className="text-xs border-amber-300 bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-800">
                Replaces existing
              </Badge>
            )}
            {!hasExisting && enabled && (
              <Badge variant="outline" className="text-xs border-emerald-300 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800">
                New
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-2 mt-1 text-sm">
            {hasExisting ? (
              <>
                <span className="text-muted-foreground truncate">{existingValue}</span>
                {enabled && (
                  <>
                    <ArrowRight className="h-3 w-3 text-muted-foreground shrink-0" />
                    <span className="text-primary font-medium truncate">{templateValue}</span>
                  </>
                )}
              </>
            ) : (
              <span className={cn(
                "truncate",
                enabled ? "text-primary font-medium" : "text-muted-foreground"
              )}>{templateValue}</span>
            )}
          </div>
        </div>
      </div>
      <Switch
        checked={enabled}
        onCheckedChange={onToggle}
        className="shrink-0 ml-4"
      />
    </div>
  );
}

interface OptionRowProps {
  icon: React.ReactNode;
  label: string;
  description: string;
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
  variant?: 'default' | 'destructive';
}

function OptionRow({ icon, label, description, enabled, onToggle, variant = 'default' }: OptionRowProps) {
  return (
    <div className="flex items-center justify-between py-2">
      <div className="space-y-0.5">
        <Label className={cn(
          "text-sm font-medium flex items-center gap-2",
          variant === 'destructive' && enabled && "text-destructive"
        )}>
          {icon}
          {label}
        </Label>
        <p className="text-xs text-muted-foreground pl-6">{description}</p>
      </div>
      <Switch
        checked={enabled}
        onCheckedChange={onToggle}
      />
    </div>
  );
}

export function TemplatePreviewDialog({
  open,
  onOpenChange,
  template,
  existingContent,
  templateImageCount,
  onApply
}: TemplatePreviewDialogProps) {
  const [options, setOptions] = useState<TemplateOverwriteOptions>(() =>
    buildDefaultOverwriteOptions(template, templateImageCount),
  );

  // The dialog instance survives across template selections — without this
  // reset, options derived from the FIRST template (e.g. "has no blog") would
  // silently apply to every template opened after it.
  useEffect(() => {
    if (open) setOptions(buildDefaultOverwriteOptions(template, templateImageCount));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, template.id]);

  const updateOption = (key: keyof TemplateOverwriteOptions, value: boolean) => {
    setOptions(prev => ({ ...prev, [key]: value }));
  };

  const stats = useMemo(() => {
    let overwriteCount = 0;
    let newCount = 0;
    if (options.pages) {
      if (existingContent.pagesCount > 0) overwriteCount++; else newCount++;
    }
    if (options.branding) {
      if (existingContent.hasBranding) overwriteCount++; else newCount++;
    }
    if (options.chatSettings) {
      if (existingContent.hasChatSettings) overwriteCount++; else newCount++;
    }
    if (options.footerSettings) {
      if (existingContent.hasFooter) overwriteCount++; else newCount++;
    }
    if (options.seoSettings) {
      if (existingContent.hasSeo) overwriteCount++; else newCount++;
    }
    if (options.cookieBannerSettings) {
      if (existingContent.hasCookieBanner) overwriteCount++; else newCount++;
    }
    return { overwriteCount, newCount };
  }, [options, existingContent]);


  // Count items being cleared
  const clearCount = useMemo(() => {
    let count = 0;
    if (options.pages && existingContent.pagesCount > 0) count += existingContent.pagesCount;
    if (options.clearMedia && existingContent.mediaCount > 0) count += existingContent.mediaCount;
    return count;
  }, [options, existingContent]);

  const handleApply = () => {
    onApply(options);
    onOpenChange(false);
  };

  const handleSelectAll = () => {
    setOptions(buildDefaultOverwriteOptions(template, templateImageCount));
  };

  const handleSelectNone = () => {
    setOptions({
      pages: false,
      branding: false,
      chatSettings: false,
      headerSettings: false,
      footerSettings: false,
      seoSettings: false,
      cookieBannerSettings: false,
      blogPosts: false,
      kbContent: false,
      products: false,
      consultants: false,
      modules: false,
      resetObjectives: false,
      clearMedia: false,
      downloadImages: false,
      publishPages: false,
      publishBlogPosts: false,
      publishKbArticles: false,
    });
  };

  // Check if anything is selected
  const hasSelection = options.pages || options.branding || options.chatSettings || 
    options.headerSettings || options.footerSettings || options.seoSettings || options.cookieBannerSettings;


  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] min-h-0 !flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Eye className="h-5 w-5 text-primary" />
            Review Changes: {template.name}
          </DialogTitle>
          <DialogDescription>
            Choose which settings to apply. Toggle off any settings you want to keep as-is.
          </DialogDescription>
        </DialogHeader>

        {/* Quick actions */}
        <div className="flex items-center gap-2 pb-2">
          <Button variant="outline" size="sm" onClick={handleSelectAll} className="gap-1.5">
            <Check className="h-3.5 w-3.5" />
            Select All
          </Button>
          <Button variant="outline" size="sm" onClick={handleSelectNone} className="gap-1.5">
            <X className="h-3.5 w-3.5" />
            Deselect All
          </Button>
          
          {/* Stats badges */}
          <div className="flex-1" />
          {stats.newCount > 0 && (
            <Badge variant="outline" className="text-xs border-emerald-300 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400">
              {stats.newCount} new
            </Badge>
          )}
          {stats.overwriteCount > 0 && (
            <Badge variant="outline" className="text-xs border-amber-300 bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400">
              {stats.overwriteCount} replacing
            </Badge>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto -mx-6 px-6">
          <div className="space-y-2">
            {/* Content Settings Section */}
            <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide pb-1">
              Content & Settings
            </div>
            
            {/* Pages */}
            <SettingRow
              icon={<FileText className="h-4 w-4" />}
              label="Pages"
              templateValue={`${countOf(template.pages.length, 'page')}`}
              existingValue={`${countOf(existingContent.pagesCount, 'page')}`}
              enabled={options.pages}
              onToggle={(v) => updateOption('pages', v)}
              hasExisting={existingContent.pagesCount > 0}
            />

            {/* Branding */}
            <SettingRow
              icon={<Palette className="h-4 w-4" />}
              label="Branding & Colors"
              templateValue={`${template.branding.headingFont || 'Default'} / ${template.branding.bodyFont || 'Default'}`}
              existingValue="Custom branding"
              enabled={options.branding}
              onToggle={(v) => updateOption('branding', v)}
              hasExisting={existingContent.hasBranding}
            />

            {/* Chat Settings */}
            <SettingRow
              icon={<MessageSquare className="h-4 w-4" />}
              label="AI Chat Settings"
              templateValue={template.chatSettings?.enabled ? 'Enabled' : 'Disabled'}
              existingValue="Custom settings"
              enabled={options.chatSettings}
              onToggle={(v) => updateOption('chatSettings', v)}
              hasExisting={existingContent.hasChatSettings}
            />


            {/* Header */}
            <SettingRow
              icon={<Settings className="h-4 w-4" />}
              label="Header / Navigation"
              templateValue={template.headerSettings?.variant || 'Default'}
              existingValue="Custom header"
              enabled={options.headerSettings}
              onToggle={(v) => updateOption('headerSettings', v)}
              hasExisting={false}
            />

            {/* Footer */}
            <SettingRow
              icon={<Settings className="h-4 w-4" />}
              label="Footer"
              templateValue="Template footer"
              existingValue="Custom footer"
              enabled={options.footerSettings}
              onToggle={(v) => updateOption('footerSettings', v)}
              hasExisting={existingContent.hasFooter}
            />

            {/* SEO */}
            <SettingRow
              icon={<Search className="h-4 w-4" />}
              label="SEO Settings"
              templateValue="Template SEO"
              existingValue="Custom SEO"
              enabled={options.seoSettings}
              onToggle={(v) => updateOption('seoSettings', v)}
              hasExisting={existingContent.hasSeo}
            />

            {/* Cookie Banner */}
            <SettingRow
              icon={<Cookie className="h-4 w-4" />}
              label="Cookie Banner"
              templateValue="Template settings"
              existingValue="Custom settings"
              enabled={options.cookieBannerSettings}
              onToggle={(v) => updateOption('cookieBannerSettings', v)}
              hasExisting={existingContent.hasCookieBanner}
            />

            {/* Branded template content — shown only when the template ships
                it. (Educational demo data is a different thing: each module's
                "Seed demo data" under /admin/modules.) */}
            {!!template.blogPosts?.length && (
              <SettingRow
                icon={<Newspaper className="h-4 w-4" />}
                label={`Blog Posts (${template.blogPosts.length})`}
                templateValue="Template articles"
                existingValue={`${existingContent.blogPostsCount} existing`}
                enabled={options.blogPosts}
                onToggle={(v) => updateOption('blogPosts', v)}
                hasExisting={existingContent.blogPostsCount > 0}
              />
            )}
            {!!template.kbCategories?.length && (
              <SettingRow
                icon={<BookOpen className="h-4 w-4" />}
                label={`Knowledge Base (${countOf(template.kbCategories.length, 'category')})`}
                templateValue="Template articles"
                existingValue={`${existingContent.kbCategoriesCount} existing`}
                enabled={options.kbContent}
                onToggle={(v) => updateOption('kbContent', v)}
                hasExisting={existingContent.kbCategoriesCount > 0}
              />
            )}
            {!!template.products?.length && (
              <SettingRow
                icon={<Package className="h-4 w-4" />}
                label={`Products (${template.products.length})`}
                templateValue="Template products"
                existingValue={`${existingContent.productsCount} existing`}
                enabled={options.products}
                onToggle={(v) => updateOption('products', v)}
                hasExisting={existingContent.productsCount > 0}
              />
            )}
            {!!template.consultants?.length && (
              <SettingRow
                icon={<Users className="h-4 w-4" />}
                label={`Consultant Profiles (${template.consultants.length})`}
                templateValue="Template profiles"
                existingValue="Existing profiles"
                enabled={options.consultants}
                onToggle={(v) => updateOption('consultants', v)}
                hasExisting={false}
              />
            )}


            {/* Additional Options Section */}
            <Separator className="my-4" />
            <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide pb-1">
              Additional Options
            </div>

            {/* Clear Media */}
            {existingContent.mediaCount > 0 && (
              <OptionRow
                icon={<Trash2 className="h-4 w-4" />}
                label={`Clear Media Library (${countOf(existingContent.mediaCount, 'file')})`}
                description="Remove all existing files from the media library"
                enabled={options.clearMedia}
                onToggle={(v) => updateOption('clearMedia', v)}
                variant="destructive"
              />
            )}

            {/* Download Images */}
            {templateImageCount > 0 && (
              <OptionRow
                icon={<Download className="h-4 w-4" />}
                label="Download Images to Media Library"
                description={`Save ${countOf(templateImageCount, 'image')} locally instead of using external links`}
                enabled={options.downloadImages}
                onToggle={(v) => updateOption('downloadImages', v)}
              />
            )}

            {/* Publish Pages */}
            {options.pages && (
              <OptionRow
                icon={<Send className="h-4 w-4" />}
                label="Publish Pages Immediately"
                description={`Publish all ${countOf(template.pages.length, 'page')} when creating the site`}
                enabled={options.publishPages}
                onToggle={(v) => updateOption('publishPages', v)}
              />
            )}



          </div>
        </div>

        <Separator />

        {/* Warning if overwriting/clearing */}
        {(stats.overwriteCount > 0 || clearCount > 0) && (
          <Alert variant="destructive" className="py-2">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription className="text-sm">
              {stats.overwriteCount > 0 && (
                <span>{stats.overwriteCount} existing {stats.overwriteCount === 1 ? 'setting' : 'settings'} will be replaced. </span>
              )}
              {options.clearMedia && existingContent.mediaCount > 0 && (
                <span>{existingContent.mediaCount} media files will be deleted. </span>
              )}
              <span className="font-medium">This cannot be undone.</span>
            </AlertDescription>
          </Alert>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleApply} disabled={!hasSelection} className="gap-2">
            <Check className="h-4 w-4" />
            Apply {hasSelection ? `${stats.newCount + stats.overwriteCount} Settings` : 'Template'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
