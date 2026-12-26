/**
 * Template Import Dialog
 * 
 * Allows importing JSON or ZIP template files for preview and application.
 */

import { useState, useCallback } from 'react';
import { 
  Upload, 
  FileJson, 
  CheckCircle, 
  XCircle, 
  AlertTriangle, 
  Sparkles, 
  FileText, 
  Palette, 
  MessageSquare,
  Archive,
  Image,
  Loader2,
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Progress } from '@/components/ui/progress';
import { StarterTemplate } from '@/data/templates';
import { importTemplateFromFile, parseTemplateJson, modifyTemplate, generateTemplateId, ImportResult } from '@/lib/template-importer';
import { importTemplateFromZip, ZipExportProgress, ZipImportResult } from '@/lib/template-zip';
import { cn } from '@/lib/utils';
import { countOf } from '@/lib/count-words';

interface TemplateImportDialogProps {
  trigger?: React.ReactNode;
  onImport: (template: StarterTemplate) => void;
}

export function TemplateImportDialog({ trigger, onImport }: TemplateImportDialogProps) {
  const [open, setOpen] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editedTemplate, setEditedTemplate] = useState<StarterTemplate | null>(null);
  const [jsonInput, setJsonInput] = useState('');
  const [isZipImporting, setIsZipImporting] = useState(false);
  const [zipProgress, setZipProgress] = useState<ZipExportProgress | null>(null);
  const [imageCount, setImageCount] = useState(0);

  const handleFileSelect = useCallback(async (file: File) => {
    // Check if it's a ZIP file
    if (file.name.endsWith('.zip') || file.type === 'application/zip') {
      setIsZipImporting(true);
      setZipProgress(null);
      
      try {
        const result = await importTemplateFromZip(file, (progress) => {
          setZipProgress(progress);
        });
        
        if (result.success && result.template) {
          setImportResult({
            success: true,
            template: result.template,
            errors: result.errors,
            warnings: result.warnings,
          });
          setEditedTemplate(result.template);
          setImageCount(result.imageCount);
        } else {
          setImportResult({
            success: false,
            template: null,
            errors: result.errors,
            warnings: result.warnings,
          });
        }
      } finally {
        setIsZipImporting(false);
        setZipProgress(null);
      }
      return;
    }
    
    // JSON file
    const result = await importTemplateFromFile(file);
    setImportResult(result);
    if (result.template) {
      setEditedTemplate(result.template);
    }
    setImageCount(0);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    const file = e.dataTransfer.files[0];
    if (file && (
      file.type === 'application/json' || 
      file.name.endsWith('.json') ||
      file.type === 'application/zip' ||
      file.name.endsWith('.zip')
    )) {
      handleFileSelect(file);
    }
  }, [handleFileSelect]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback(() => {
    setIsDragging(false);
  }, []);

  const handleFileInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileSelect(file);
    }
  }, [handleFileSelect]);

  const handleJsonPaste = useCallback(() => {
    if (!jsonInput.trim()) return;
    const result = parseTemplateJson(jsonInput);
    setImportResult(result);
    if (result.template) {
      setEditedTemplate(result.template);
    }
    setImageCount(0);
  }, [jsonInput]);

  const handleModifyTemplate = useCallback((field: keyof StarterTemplate, value: string) => {
    if (!editedTemplate) return;
    
    setEditedTemplate(modifyTemplate(editedTemplate, { [field]: value }));
  }, [editedTemplate]);

  const handleApply = useCallback(() => {
    if (!editedTemplate) return;
    
    // Generate unique ID if needed
    const finalTemplate = {
      ...editedTemplate,
      id: editedTemplate.id || generateTemplateId(editedTemplate.name),
    };
    
    onImport(finalTemplate);
    setOpen(false);
    resetState();
  }, [editedTemplate, onImport]);

  const resetState = useCallback(() => {
    setImportResult(null);
    setEditedTemplate(null);
    setEditMode(false);
    setJsonInput('');
    setImageCount(0);
    setIsZipImporting(false);
    setZipProgress(null);
  }, []);

  const handleOpenChange = useCallback((newOpen: boolean) => {
    setOpen(newOpen);
    if (!newOpen) {
      resetState();
    }
  }, [resetState]);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="outline" className="gap-2">
            <Upload className="h-4 w-4" />
            Import Template
          </Button>
        )}
      </DialogTrigger>
      
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-hidden !flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileJson className="h-5 w-5 text-primary" />
            Import Template
          </DialogTitle>
          <DialogDescription>
            Upload a JSON or ZIP template file to import and apply
          </DialogDescription>
        </DialogHeader>

        {/* Explicit höjd, inte flex-1: DialogContent har max-height men INGEN
   definit höjd, och Radix scroll-viewport (h-full) kan inte lösa procent
   mot en flexsatt förälder — den växte till 4 104 px innanför en ram på
   610 och klippte slutet. Uppmätt i webbläsare 2026-08-30. */}
          <ScrollArea className="h-[70vh] pr-4">
          <div className="space-y-4">
            {/* ZIP Import Progress */}
            {isZipImporting && (
              <div className="space-y-3 p-4 border rounded-lg bg-muted/30">
                <div className="flex items-center gap-2 text-sm">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  <span>{zipProgress?.message || 'Processing ZIP file...'}</span>
                </div>
                {zipProgress && zipProgress.total > 0 && (
                  <Progress 
                    value={(zipProgress.current / zipProgress.total) * 100} 
                    className="h-2"
                  />
                )}
              </div>
            )}
            {/* File Upload / Paste Area */}
            {!importResult && !isZipImporting && (
              <div className="space-y-4">
                {/* Drag & Drop Zone */}
                <div
                  className={cn(
                    "border-2 border-dashed rounded-lg p-8 text-center transition-colors",
                    isDragging ? "border-primary bg-primary/5" : "border-muted-foreground/25 hover:border-muted-foreground/50"
                  )}
                  onDrop={handleDrop}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                >
                  <div className="flex justify-center gap-2 mb-4">
                    <FileJson className="h-8 w-8 text-muted-foreground/50" />
                    <Archive className="h-8 w-8 text-muted-foreground/50" />
                  </div>
                  <p className="text-sm font-medium mb-2">
                    Drag & drop a template file
                  </p>
                  <p className="text-xs text-muted-foreground mb-4">
                    Supports JSON or ZIP (with images)
                  </p>
                  <input
                    type="file"
                    accept=".json,.zip,application/json,application/zip"
                    onChange={handleFileInputChange}
                    className="hidden"
                    id="template-file-input"
                  />
                  <label htmlFor="template-file-input">
                    <Button variant="secondary" size="sm" className="cursor-pointer" asChild>
                      <span>Browse Files</span>
                    </Button>
                  </label>
                </div>

                {/* Or paste JSON */}
                <div className="relative">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t" />
                  </div>
                  <div className="relative flex justify-center text-xs uppercase">
                    <span className="bg-background px-2 text-muted-foreground">or paste JSON</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <Textarea
                    placeholder='{"id": "my-template", "name": "My Template", ...}'
                    value={jsonInput}
                    onChange={(e) => setJsonInput(e.target.value)}
                    rows={6}
                    className="font-mono text-xs"
                  />
                  <Button 
                    variant="secondary" 
                    onClick={handleJsonPaste}
                    disabled={!jsonInput.trim()}
                    className="w-full"
                  >
                    Parse JSON
                  </Button>
                </div>
              </div>
            )}

            {/* Import Result */}
            {importResult && (
              <div className="space-y-4">
                {/* Validation Status */}
                <div className={cn(
                  "p-4 rounded-lg border",
                  importResult.success ? "bg-success/10 border-success/30" : "bg-destructive/10 border-destructive/30"
                )}>
                  <div className="flex items-center gap-2 mb-2">
                    {importResult.success ? (
                      <CheckCircle className="h-5 w-5 text-success" />
                    ) : (
                      <XCircle className="h-5 w-5 text-destructive" />
                    )}
                    <span className="font-medium">
                      {importResult.success ? 'Template Valid' : 'Validation Failed'}
                    </span>
                  </div>
                  
                  {importResult.errors.length > 0 && (
                    <div className="space-y-1 mt-2">
                      {importResult.errors.map((error, i) => (
                        <div key={i} className="flex items-start gap-2 text-sm text-destructive">
                          <XCircle className="h-4 w-4 mt-0.5 shrink-0" />
                          {error}
                        </div>
                      ))}
                    </div>
                  )}

                  {importResult.warnings.length > 0 && (
                    <div className="space-y-1 mt-2">
                      {importResult.warnings.map((warning, i) => (
                        <div key={i} className="flex items-start gap-2 text-sm text-warning">
                          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                          {warning}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Template Preview / Edit */}
                {editedTemplate && (
                  <Card>
                    <CardHeader className="pb-3">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-base">Template Details</CardTitle>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditMode(!editMode)}
                        >
                          {editMode ? 'Done' : 'Edit'}
                        </Button>
                      </div>
                      <CardDescription>
                        {editMode ? 'Modify template metadata before applying' : 'Review template before applying'}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {editMode ? (
                        <>
                          <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                              <Label>Template ID</Label>
                              <Input
                                value={editedTemplate.id}
                                onChange={(e) => handleModifyTemplate('id', e.target.value.toLowerCase().replace(/\s+/g, '-'))}
                              />
                            </div>
                            <div className="space-y-2">
                              <Label>Name</Label>
                              <Input
                                value={editedTemplate.name}
                                onChange={(e) => handleModifyTemplate('name', e.target.value)}
                              />
                            </div>
                          </div>
                          <div className="space-y-2">
                            <Label>Tagline</Label>
                            <Input
                              value={editedTemplate.tagline}
                              onChange={(e) => handleModifyTemplate('tagline', e.target.value)}
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Description</Label>
                            <Textarea
                              value={editedTemplate.description}
                              onChange={(e) => handleModifyTemplate('description', e.target.value)}
                              rows={2}
                            />
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="flex items-start gap-3">
                            <div className="p-2 rounded-lg bg-primary/10">
                              <Sparkles className="h-5 w-5 text-primary" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <h4 className="font-semibold">{editedTemplate.name}</h4>
                              <p className="text-sm text-muted-foreground">{editedTemplate.tagline}</p>
                              <div className="flex items-center gap-2 mt-2">
                                <Badge variant="secondary" className="capitalize">
                                  {editedTemplate.category}
                                </Badge>
                                <Badge variant="outline">
                                  {countOf(editedTemplate.pages.length, 'page')}
                                </Badge>
                              </div>
                            </div>
                          </div>

                          {/* Stats */}
                          <div className={cn("grid gap-2 text-center pt-2", imageCount > 0 ? "grid-cols-4" : "grid-cols-3")}>
                            <div className="p-2 rounded bg-muted/50">
                              <div className="flex items-center justify-center gap-1 text-muted-foreground">
                                <FileText className="h-3.5 w-3.5" />
                                <span className="text-sm font-medium">{editedTemplate.pages.length}</span>
                              </div>
                              <div className="text-xs text-muted-foreground">Pages</div>
                            </div>
                            <div className="p-2 rounded bg-muted/50">
                              <div className="flex items-center justify-center gap-1 text-muted-foreground">
                                <Palette className="h-3.5 w-3.5" />
                                <span className="text-sm font-medium">
                                  {editedTemplate.branding?.primaryColor ? '✓' : '–'}
                                </span>
                              </div>
                              <div className="text-xs text-muted-foreground">Branding</div>
                            </div>
                            <div className="p-2 rounded bg-muted/50">
                              <div className="flex items-center justify-center gap-1 text-muted-foreground">
                                <MessageSquare className="h-3.5 w-3.5" />
                                <span className="text-sm font-medium">
                                  {editedTemplate.chatSettings?.enabled ? '✓' : '–'}
                                </span>
                              </div>
                              <div className="text-xs text-muted-foreground">Chat</div>
                            </div>
                            {imageCount > 0 && (
                              <div className="p-2 rounded bg-muted/50">
                                <div className="flex items-center justify-center gap-1 text-muted-foreground">
                                  <Image className="h-3.5 w-3.5" />
                                  <span className="text-sm font-medium">{imageCount}</span>
                                </div>
                                <div className="text-xs text-muted-foreground">Images</div>
                              </div>
                            )}
                          </div>

                          {/* Pages list */}
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {editedTemplate.pages.map((page) => (
                              <Badge key={page.slug} variant="secondary" className="text-xs">
                                {page.title}
                                {page.isHomePage && <span className="ml-1 opacity-60">(Home)</span>}
                              </Badge>
                            ))}
                          </div>
                        </>
                      )}
                    </CardContent>
                  </Card>
                )}

                {/* Try again button */}
                {!importResult.success && (
                  <Button variant="outline" onClick={resetState} className="w-full">
                    Try Another File
                  </Button>
                )}
              </div>
            )}
          </div>
        </ScrollArea>

        <DialogFooter className="pt-4 border-t">
          <Button variant="outline" onClick={() => handleOpenChange(false)}>
            Cancel
          </Button>
          <Button 
            onClick={handleApply}
            disabled={!importResult?.success || !editedTemplate}
          >
            <Sparkles className="h-4 w-4 mr-2" />
            Apply Template
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
