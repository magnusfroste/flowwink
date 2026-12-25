import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { PageLanguageSwitch } from '@/components/admin/pages/PageLanguageSwitch';
import { PageTranslationsSheet } from '@/components/admin/pages/PageTranslationsSheet';
import { ArrowLeft, Save, Send, Check, X, Loader2, ExternalLink, Eye, Clock, Undo2, Redo2, Monitor, Smartphone, Tablet } from 'lucide-react';
import { format } from 'date-fns';
import { enUS } from 'date-fns/locale';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { StatusBadge } from '@/components/StatusBadge';
import { VersionHistoryPanel } from '@/components/admin/VersionHistoryPanel';
import { BlockEditor } from '@/components/admin/blocks/BlockEditor';
import { PreviewFrame } from '@/components/admin/PreviewFrame';
import { PageWidthCheck } from '@/components/admin/PageWidthCheck';
import { PageBlocks } from '@/components/public/PageBlocks';
import { useBranding } from '@/providers/BrandingProvider';
import { useDebounce } from '@/hooks/useDebounce';
import { PageSettingsDialog } from '@/components/admin/PageSettingsDialog';
import { SchedulePublishDialog } from '@/components/admin/SchedulePublishDialog';
import { AeoAnalyzer } from '@/components/admin/AeoAnalyzer';
import { usePage, useUpdatePage, useUpdatePageStatus } from '@/hooks/usePages';
import { useAuth } from '@/hooks/useAuth';
import { useGeneralSettings } from '@/hooks/useSiteSettings';
import { useToast } from '@/hooks/use-toast';
import { useUnsavedChanges, UnsavedChangesDialog } from '@/hooks/useUnsavedChanges';
import { useUndoRedo } from '@/hooks/useUndoRedo';
import { useUndoRedoKeyboard } from '@/hooks/useUndoRedoKeyboard';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ContentBlock, PageMeta } from '@/types/cms';

type PreviewMode = 'desktop' | 'tablet' | 'mobile';

export default function PageEditorPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [editorSearchParams] = useSearchParams();
  const translationsParam = editorSearchParams.get('translations');
  const { toast } = useToast();
  const { isApprover } = useAuth();
  const { data: generalSettings } = useGeneralSettings();
  const { branding } = useBranding();
  const reviewEnabled = generalSettings?.contentReviewEnabled === true;
  
  const { data: page, isLoading, refetch } = usePage(id);
  const updatePage = useUpdatePage();
  const updateStatus = useUpdatePageStatus();
  
  const [title, setTitle] = useState('');
  const [meta, setMeta] = useState<PageMeta>({});
  const [hasChanges, setHasChanges] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [previewMode, setPreviewMode] = useState<PreviewMode>('desktop');
  const isDevicePreview = previewMode !== 'desktop';
  // Undo/Redo for blocks
  const {
    present: blocks,
    set: setBlocks,
    undo,
    redo,
    reset: resetBlocks,
    canUndo,
    canRedo,
  } = useUndoRedo<ContentBlock[]>({ initialValue: [], maxHistory: 50 });

  // Keyboard shortcuts for undo/redo
  useUndoRedoKeyboard({ undo, redo, canUndo, canRedo });

  // The device preview re-renders the full public renderer on every blocks
  // change (e.g. undo/redo while a preview is open) — debounce so bursts
  // collapse into one iframe re-render.
  const previewBlocks = useDebounce(blocks, 300);

  const { blocker } = useUnsavedChanges({ hasChanges });

  useEffect(() => {
    if (page) {
      setTitle(page.title);
      // Reset undo/redo history with fresh data — ensure all blocks have IDs
      const rawBlocks: ContentBlock[] = JSON.parse(JSON.stringify(page.content_json || []));
      const hydratedBlocks = rawBlocks.map((block, i) => ({
        ...block,
        id: block.id || `block-${Date.now()}-${i}`,
      }));
      resetBlocks(hydratedBlocks);
      setMeta(JSON.parse(JSON.stringify(page.meta_json || {})));
      setHasChanges(false);
      userInteracted.current = false; // fresh page: absorb init-normalisation anew
    }
  }, [page?.id, page?.updated_at, resetBlocks]);

  // Everything that happens before the FIRST user gesture is, by definition,
  // not an edit. Tiptap normalises stored content on initialisation (schema
  // fixes, trailing paragraphs — especially on agent-written pages that came
  // through markdownToTiptap), and that normalisation fires the same onUpdate →
  // onChange path a keystroke does. Latching hasChanges on it meant: open a
  // page, touch nothing, get the "unsaved changes" prompt on the way out. The
  // gate absorbs those mount-time writes into state WITHOUT marking dirty; the
  // first pointer/keyboard gesture inside the editor arms the latch. A user
  // action triggered by that gesture (including AI-toolbar generation) still
  // marks dirty, because the gesture came first.
  const userInteracted = useRef(false);
  const armDirtyTracking = useCallback(() => {
    userInteracted.current = true;
  }, []);

  const handleBlocksChange = useCallback((newBlocks: ContentBlock[]) => {
    setBlocks(newBlocks);
    if (userInteracted.current) setHasChanges(true);
  }, []);

  const handleMetaChange = useCallback((newMeta: PageMeta) => {
    setMeta(newMeta);
    if (userInteracted.current) setHasChanges(true);
  }, []);

  const handleSave = useCallback(async () => {
    if (!id) return;
    
    setIsSaving(true);
    try {
      await updatePage.mutateAsync({
        id,
        title,
        content_json: blocks,
        meta_json: meta,
      });
      setHasChanges(false);
      toast({ title: 'Saved ✓', description: 'Changes have been saved.' });
    } finally {
      setIsSaving(false);
    }
  }, [id, title, blocks, meta, updatePage, toast]);

  const handleSendForReview = async (scheduledAt?: Date | null) => {
    await handleSave();
    if (id) {
      await updateStatus.mutateAsync({ id, status: 'reviewing', scheduledAt });
    }
  };

  const handlePublishDirectly = async () => {
    await handleSave();
    if (id) {
      await updateStatus.mutateAsync({ id, status: 'published' });
    }
  };

  const handleSchedule = async (scheduledAt: Date | null) => {
    if (!id) return;
    
    if (page?.status === 'draft') {
      // Save first, then send for review with schedule
      await handleSave();
      await updateStatus.mutateAsync({ id, status: 'reviewing', scheduledAt });
      toast({
        title: 'Scheduled',
        description: scheduledAt 
          ? `Page will be published on ${format(scheduledAt, "MMMM d 'at' HH:mm", { locale: enUS })}`
          : 'Schedule removed',
      });
    } else if (page?.status === 'reviewing') {
      // Just update the schedule
      await updateStatus.mutateAsync({ id, status: 'reviewing', scheduledAt });
      toast({
        title: scheduledAt ? 'Scheduled' : 'Schedule removed',
        description: scheduledAt 
          ? `Page will be published on ${format(scheduledAt, "MMMM d 'at' HH:mm", { locale: enUS })}`
          : 'Page is now awaiting manual approval',
      });
    }
  };

  const handleApprove = async () => {
    if (id) {
      await updateStatus.mutateAsync({ id, status: 'published' });
    }
  };

  const handleReject = async () => {
    if (id) {
      await updateStatus.mutateAsync({ id, status: 'draft', feedback: 'Needs changes' });
    }
  };

  const handlePreview = useCallback(() => {
    if (!id || !page) return;
    
    const previewData = {
      id,
      slug: page.slug,
      title,
      content_json: blocks,
      meta_json: meta,
      savedAt: new Date().toISOString(),
    };
    
    sessionStorage.setItem(`preview-${id}`, JSON.stringify(previewData));
    window.open(`/preview/${id}`, '_blank');
  }, [id, page, title, blocks, meta]);

  const handleVersionRestore = () => {
    refetch();
    setHasChanges(false);
  };

  if (isLoading) {
    return (
      <AdminLayout>
        <div>
          <Skeleton className="h-10 w-48 mb-6" />
          <Skeleton className="h-[500px] w-full" />
        </div>
      </AdminLayout>
    );
  }

  if (!page) {
    return (
      <AdminLayout>
        <div className="text-center">
          <h1 className="font-serif text-2xl font-bold text-foreground mb-4">Page not found</h1>
          <Button onClick={() => navigate('/admin/pages')}>Back to pages</Button>
        </div>
      </AdminLayout>
    );
  }

  const canEdit = page.status === 'draft' || isApprover || !reviewEnabled;
  const canSendForReview = page.status === 'draft' && reviewEnabled;
  const canPublishDirectly = page.status === 'draft' && !reviewEnabled;
  const canApprove = page.status === 'reviewing' && isApprover;

  return (
    <AdminLayout>
      <div className="flex flex-col h-full -m-8">
        {/* Header */}
        <div className="border-b bg-card p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button variant="ghost" size="icon" onClick={() => navigate('/admin/pages')} aria-label="Back" title="Back">
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <div>
                <Input
                  value={title}
                  onChange={(e) => { userInteracted.current = true; setTitle(e.target.value); setHasChanges(true); }}
                  className="text-xl font-serif font-bold border-none p-0 h-auto focus-visible:ring-0"
                  disabled={!canEdit}
                />
                <p className="text-sm text-muted-foreground">/{page.slug}</p>
              </div>
              {/* Same gesture as the pages list, carried in here so a translator
                  never has to go back out to switch. Renders nothing unless the
                  page actually has another language. */}
              <PageLanguageSwitch
                pageId={page.id}
                translationGroupId={page.translation_group_id}
                locale={page.locale}
              />
            </div>
            <div className="flex items-center gap-3">
              {/* Preview mode toggle */}
              <ToggleGroup 
                type="single" 
                value={previewMode} 
                onValueChange={(value) => value && setPreviewMode(value as PreviewMode)}
                className="border rounded-md p-0.5"
              >
                <Tooltip>
                  <TooltipTrigger asChild>
                    <ToggleGroupItem value="desktop" size="sm" className="h-7 w-7 p-0">
                      <Monitor className="h-3.5 w-3.5" />
                    </ToggleGroupItem>
                  </TooltipTrigger>
                  <TooltipContent>Desktop</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <ToggleGroupItem value="tablet" size="sm" className="h-7 w-7 p-0">
                      <Tablet className="h-3.5 w-3.5" />
                    </ToggleGroupItem>
                  </TooltipTrigger>
                  <TooltipContent>Tablet</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <ToggleGroupItem value="mobile" size="sm" className="h-7 w-7 p-0">
                      <Smartphone className="h-3.5 w-3.5" />
                    </ToggleGroupItem>
                  </TooltipTrigger>
                  <TooltipContent>Mobile</TooltipContent>
                </Tooltip>
              </ToggleGroup>

              <div className="relative">
                <AeoAnalyzer
                  title={title}
                  blocks={blocks}
                  meta={meta}
                  slug={page.slug}
                />
              </div>

              <PageSettingsDialog 
                meta={meta} 
                onMetaChange={handleMetaChange}
                disabled={!canEdit}
                pageTitle={title}
                blocks={blocks}
              />
              {id && <VersionHistoryPanel pageId={id} onRestore={handleVersionRestore} />}
              {/* Editing the page "in English" is editing its overlay: units,
                  not blocks. Renders nothing on a single-language site. */}
              <PageTranslationsSheet
                page={{ id: page.id, slug: page.slug, locale: page.locale, status: page.status }}
                title={title}
                meta={meta}
                blocks={blocks}
                initialLocale={translationsParam}
              />
              <Button variant="outline" size="sm" onClick={handlePreview}>
                <Eye className="h-4 w-4 mr-2" />
                Preview
              </Button>
              {id && (
                <PageWidthCheck
                  pageId={id}
                  preview={{ slug: page.slug, title, content_json: blocks, meta_json: meta }}
                  saved={!hasChanges}
                />
              )}
              {page.status === 'published' && (
                <Button variant="outline" size="sm" asChild>
                  <a href={`/${page.slug}`} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-4 w-4 mr-2" />
                    View Live
                  </a>
                </Button>
              )}
              <StatusBadge status={page.status} />
            </div>
          </div>
        </div>

        {/* Editing surface (desktop) / device preview (mobile & tablet).
            A narrowed container can't change which md:/lg: media queries
            match, so mobile/tablet render the PUBLIC renderer inside a real
            iframe whose viewport IS 375/768 px. Editing stays a desktop-mode
            activity — the frame is read-only. */}
        {isDevicePreview ? (
          <div className="flex-1 min-h-0 p-8 bg-muted/40 flex justify-center">
            <PreviewFrame
              width={previewMode === 'mobile' ? 375 : 768}
              title={`${previewMode === 'mobile' ? 'Mobile' : 'Tablet'} preview`}
              branding={branding}
            >
              <main className="min-h-screen bg-background">
                {meta?.showTitle !== false && (
                  <div className="max-w-4xl mx-auto px-6 pt-12">
                    <h1
                      className={`text-4xl md:text-5xl font-serif font-bold text-foreground ${
                        (meta?.titleAlignment || 'left') === 'center' ? 'text-center' : 'text-left'
                      }`}
                    >
                      {title}
                    </h1>
                  </div>
                )}
                <PageBlocks blocks={previewBlocks} pageId={id} />
              </main>
            </PreviewFrame>
          </div>
        ) : (
          <div
            className="flex-1 min-h-0 overflow-auto p-8 bg-background"
            onPointerDownCapture={armDirtyTracking}
            onKeyDownCapture={armDirtyTracking}
          >
            <div className="mx-auto pb-4 max-w-3xl">
              <BlockEditor
                blocks={blocks}
                onChange={handleBlocksChange}
                canEdit={canEdit}
              />
            </div>
          </div>
        )}

        {/* Sticky Save Bar */}
        <div className="sticky-save-bar">
          <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <StatusBadge status={page.status} />
              {hasChanges && <span className="text-sm text-muted-foreground">Unsaved changes</span>}
            </div>
            <div className="flex items-center gap-3">
              {/* Undo/Redo buttons */}
              {canEdit && (
                <div className="flex items-center gap-1 mr-2">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={undo}
                        disabled={!canUndo}
                        className="h-8 w-8"
                       aria-label="Undo" title="Undo">
                        <Undo2 className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Undo (Ctrl+Z)</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={redo}
                        disabled={!canRedo}
                        className="h-8 w-8"
                       aria-label="Redo" title="Redo">
                        <Redo2 className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Redo (Ctrl+Shift+Z)</TooltipContent>
                  </Tooltip>
                </div>
              )}
              {canEdit && (
                <Button variant="outline" onClick={handleSave} disabled={isSaving || !hasChanges}>
                  {isSaving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
                  SAVE DRAFT
                </Button>
              )}
              {canPublishDirectly && (
                <Button onClick={handlePublishDirectly} disabled={updateStatus.isPending} className="bg-success hover:bg-success/90">
                  <Check className="h-4 w-4 mr-2" />
                  PUBLISH
                </Button>
              )}
              {canSendForReview && (
                <Button onClick={() => handleSendForReview()} disabled={updateStatus.isPending}>
                  <Send className="h-4 w-4 mr-2" />
                  SEND FOR REVIEW
                </Button>
              )}
              {canApprove && (
                <>
                  <Button variant="outline" onClick={handleReject} disabled={updateStatus.isPending}>
                    <X className="h-4 w-4 mr-2" />
                    REJECT
                  </Button>
                  <SchedulePublishDialog
                    scheduledAt={page.scheduled_at}
                    onSchedule={handleSchedule}
                    disabled={updateStatus.isPending}
                  />
                  <Button onClick={handleApprove} disabled={updateStatus.isPending} className="bg-success hover:bg-success/90">
                    <Check className="h-4 w-4 mr-2" />
                    APPROVE & PUBLISH
                  </Button>
                </>
              )}
              {page.status === 'reviewing' && page.scheduled_at && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground bg-muted px-3 py-1.5 rounded-md">
                  <Clock className="h-4 w-4" />
                  <span>Publishes {format(new Date(page.scheduled_at), "MMM d 'at' HH:mm", { locale: enUS })}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <UnsavedChangesDialog blocker={blocker} />
    </AdminLayout>
  );
}
