/**
 * Template Export Tab
 * 
 * Extracted from TemplateExportPage — provides export configuration,
 * preview, and download options for the current site as a reusable template.
 */

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Progress } from '@/components/ui/progress';
import { 
  FileCode, 
  FileJson, 
  Download, 
  Copy, 
  CheckCircle, 
  AlertTriangle, 
  XCircle,
  Rocket,
  Building2,
  Shield,
  ShieldCheck,
  Layers,
  HelpCircle,
  Sparkles,
  Archive,
  Image,
  Loader2,
} from 'lucide-react';
import { useTemplateExport } from '@/hooks/useTemplateExport';
import { TemplateMetadata } from '@/lib/template-exporter';
import { countOf } from '@/lib/count-words';

const CATEGORY_OPTIONS = [
  { value: 'startup', label: 'Startup', icon: Rocket },
  { value: 'enterprise', label: 'Enterprise', icon: Building2 },
  { value: 'compliance', label: 'Compliance', icon: Shield },
  { value: 'platform', label: 'Platform', icon: Layers },
  { value: 'helpcenter', label: 'Help Center', icon: HelpCircle },
] as const;

const ICON_OPTIONS = [
  'Rocket', 'Building2', 'Shield', 'Layers', 'HelpCircle', 
  'Sparkles', 'Zap', 'Heart', 'Star', 'Globe',
  'Briefcase', 'Code', 'Palette', 'ShoppingCart', 'Users',
];

export function TemplateExportTab() {
  const { 
    isExporting, 
    exportResult, 
    exportTemplate, 
    downloadJson, 
    downloadCode, 
    copyToClipboard,
    exportAsZip,
    isZipExporting,
    zipProgress,
  } = useTemplateExport();
  
  const [metadata, setMetadata] = useState<TemplateMetadata>({
    id: 'my-template',
    name: 'My Site Template',
    description: 'A custom template exported from my site configuration.',
    category: 'enterprise',
    icon: 'Sparkles',
    tagline: 'Professional and customizable',
  });

  const handleExport = async () => {
    await exportTemplate(metadata);
  };

  const getCategoryIcon = (category: string) => {
    const option = CATEGORY_OPTIONS.find(c => c.value === category);
    return option ? option.icon : Layers;
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Configuration Panel */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5" />
              Template Configuration
            </CardTitle>
            <CardDescription>
              Export your current site as a reusable template
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="template-id">Template ID</Label>
              <Input
                id="template-id"
                value={metadata.id}
                onChange={(e) => setMetadata({ ...metadata, id: e.target.value.toLowerCase().replace(/\s+/g, '-') })}
                placeholder="my-template"
              />
              <p className="text-xs text-muted-foreground">
                Unique identifier (lowercase, hyphens only)
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="template-name">Template Name</Label>
              <Input
                id="template-name"
                value={metadata.name}
                onChange={(e) => setMetadata({ ...metadata, name: e.target.value })}
                placeholder="My Amazing Template"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="template-tagline">Tagline</Label>
              <Input
                id="template-tagline"
                value={metadata.tagline}
                onChange={(e) => setMetadata({ ...metadata, tagline: e.target.value })}
                placeholder="A short catchy description"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="template-description">Description</Label>
              <Textarea
                id="template-description"
                value={metadata.description}
                onChange={(e) => setMetadata({ ...metadata, description: e.target.value })}
                placeholder="Detailed description of what this template includes..."
                rows={3}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Category</Label>
                <Select
                  value={metadata.category}
                  onValueChange={(value: TemplateMetadata['category']) => 
                    setMetadata({ ...metadata, category: value })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORY_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        <div className="flex items-center gap-2">
                          <option.icon className="h-4 w-4" />
                          {option.label}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Icon</Label>
                <Select
                  value={metadata.icon}
                  onValueChange={(value) => setMetadata({ ...metadata, icon: value })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ICON_OPTIONS.map((icon) => (
                      <SelectItem key={icon} value={icon}>
                        {icon}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <Button 
              onClick={handleExport} 
              disabled={isExporting}
              className="w-full"
              size="lg"
            >
              {isExporting ? (
                <>
                  <span className="animate-spin mr-2">⏳</span>
                  Exporting...
                </>
              ) : (
                <>
                  <Sparkles className="mr-2 h-4 w-4" />
                  Generate Template
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* Preview Panel */}
        <Card>
          <CardHeader>
            <CardTitle>Template Preview</CardTitle>
            <CardDescription>
              Preview how your template will appear in the gallery
            </CardDescription>
          </CardHeader>
          <CardContent>
            {exportResult ? (
              <div className="space-y-4">
                {/* Template Card Preview */}
                <div className="border rounded-lg p-4 bg-gradient-to-br from-background to-muted/30">
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-md bg-primary/10">
                      {(() => {
                        const Icon = getCategoryIcon(metadata.category);
                        return <Icon className="h-6 w-6 text-primary" />;
                      })()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold">{metadata.name}</h3>
                      <p className="text-sm text-muted-foreground line-clamp-2">
                        {metadata.tagline}
                      </p>
                      <div className="flex items-center gap-2 mt-2">
                        <Badge variant="secondary" className="capitalize">
                          {metadata.category}
                        </Badge>
                        <Badge variant="outline">
                          {countOf(exportResult.template.pages.length, 'page')}
                        </Badge>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Validation Status */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    {exportResult.validation.valid ? (
                      <CheckCircle className="h-5 w-5 text-green-500" />
                    ) : (
                      <XCircle className="h-5 w-5 text-destructive" />
                    )}
                    <span className="font-medium">
                      {exportResult.validation.valid ? 'Valid Template' : 'Validation Failed'}
                    </span>
                  </div>
                  
                  {exportResult.validation.errors.length > 0 && (
                    <div className="space-y-1">
                      {exportResult.validation.errors.map((error, i) => (
                        <div key={i} className="flex items-start gap-2 text-sm text-destructive">
                          <XCircle className="h-4 w-4 mt-0.5 shrink-0" />
                          {error}
                        </div>
                      ))}
                    </div>
                  )}

                  {exportResult.validation.warnings.length > 0 && (
                    <div className="space-y-1">
                      {exportResult.validation.warnings.map((warning, i) => (
                        <div key={i} className="flex items-start gap-2 text-sm text-yellow-600">
                          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                          {warning}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Identity — what does NOT travel with the template */}
                {exportResult.identity && (exportResult.identity.stripped.length > 0
                  || exportResult.identity.possible_secrets.length > 0
                  || exportResult.identity.broken_nav_targets.length > 0) && (
                  <div className="space-y-2 rounded-md border border-border bg-muted/40 p-3">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-5 w-5 text-primary" />
                      <span className="font-medium">Instance identity</span>
                    </div>

                    {exportResult.identity.stripped.length > 0 && (
                      <div className="space-y-1">
                        <p className="text-sm text-muted-foreground">
                          Removed {exportResult.identity.stripped.length} field(s) that identify this
                          instance — the installed site supplies its own.
                        </p>
                        <ul className="space-y-1">
                          {exportResult.identity.stripped.map((f) => (
                            <li key={f.path} className="text-xs text-muted-foreground">
                              <code className="text-foreground">{f.path}</code> — {f.why}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* #100: a field NAMED placeholder holds example text by
                        definition. Still listed — nothing is hidden — but in
                        one quiet line, so a real leak stands out instead of
                        drowning among "din@epost.se". */}
                    {exportResult.identity.possible_secrets.some((h) => !h.placeholder) && (
                      <div className="space-y-1">
                        <p className="text-sm font-medium text-destructive">
                          Still in the body, and it looks sensitive — check before sharing this template:
                        </p>
                        {exportResult.identity.possible_secrets.filter((h) => !h.placeholder).map((h, i) => (
                          <div key={i} className="flex items-start gap-2 text-xs text-destructive">
                            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                            <span><code>{h.path}</code> — {h.kind}: {h.redacted}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {exportResult.identity.possible_secrets.some((h) => h.placeholder) && (
                      <p className="text-xs text-muted-foreground">
                        {exportResult.identity.possible_secrets.filter((h) => h.placeholder).length} example
                        value(s) in placeholder fields left as they are — form hints, not real data.
                      </p>
                    )}

                    {exportResult.identity.broken_nav_targets.length > 0 && (
                      <div className="space-y-1">
                        <p className="text-sm text-yellow-600">
                          Navigation points at pages this template does not contain:
                        </p>
                        {exportResult.identity.broken_nav_targets.map((n) => (
                          <div key={n.url} className="text-xs text-yellow-600">
                            {n.label} → <code>{n.url}</code>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Stats */}
                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="p-2 rounded bg-muted/50">
                    <div className="text-2xl font-bold">{exportResult.template.pages.length}</div>
                    <div className="text-xs text-muted-foreground">Pages</div>
                  </div>
                  <div className="p-2 rounded bg-muted/50">
                    <div className="text-2xl font-bold">
                      {exportResult.template.pages.reduce((acc, p) => acc + p.blocks.length, 0)}
                    </div>
                    <div className="text-xs text-muted-foreground">Blocks</div>
                  </div>
                </div>

              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                <FileCode className="h-12 w-12 mb-4 opacity-50" />
                <p>Configure and generate your template</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Output Tabs */}
      {exportResult && (
        <Card>
          <CardHeader>
            <CardTitle>Generated Output</CardTitle>
            <CardDescription>
              Download or copy the generated template code
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="json">
              <div className="flex items-center justify-between mb-4">
                <TabsList>
                  <TabsTrigger value="json" className="flex items-center gap-2">
                    <FileJson className="h-4 w-4" />
                    JSON
                  </TabsTrigger>
                  <TabsTrigger value="typescript" className="flex items-center gap-2">
                    <FileCode className="h-4 w-4" />
                    TypeScript
                  </TabsTrigger>
                </TabsList>

                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => copyToClipboard(exportResult.json, 'json')}
                  >
                    <Copy className="h-4 w-4 mr-2" />
                    Copy
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => downloadJson(exportResult.template)}
                  >
                    <Download className="h-4 w-4 mr-2" />
                    JSON
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => downloadCode(exportResult.template)}
                  >
                    <Download className="h-4 w-4 mr-2" />
                    TS
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => exportAsZip(exportResult.template)}
                    disabled={isZipExporting}
                    className="gap-2"
                  >
                    {isZipExporting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Archive className="h-4 w-4" />
                    )}
                    ZIP + Images
                  </Button>
                </div>
              </div>

              {/* ZIP Export Progress */}
              {isZipExporting && zipProgress && (
                <div className="space-y-2 p-4 border rounded-lg bg-muted/30">
                  <div className="flex items-center gap-2 text-sm">
                    <Image className="h-4 w-4 text-primary" />
                    <span>{zipProgress.message}</span>
                  </div>
                  {zipProgress.total > 0 && (
                    <Progress 
                      value={(zipProgress.current / zipProgress.total) * 100} 
                      className="h-2"
                    />
                  )}
                </div>
              )}

              <TabsContent value="json">
                <ScrollArea className="h-[400px] rounded-md border bg-muted/30">
                  <pre className="p-4 text-sm font-mono whitespace-pre-wrap">
                    {exportResult.json}
                  </pre>
                </ScrollArea>
              </TabsContent>

              <TabsContent value="typescript">
                <ScrollArea className="h-[400px] rounded-md border bg-muted/30">
                  <pre className="p-4 text-sm font-mono whitespace-pre-wrap">
                    {exportResult.code}
                  </pre>
                </ScrollArea>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
