import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Textarea } from '@/components/ui/textarea';
import { Plus, Trash2, GripVertical, ExternalLink, Sparkles, Pin, LayoutGrid, ChevronDown, ChevronRight, Link2 } from 'lucide-react';
import { HeaderBlockData, HeaderNavItem, HeaderNavSubItem, HeaderVariant } from '@/types/cms';
import { headerVariantPresets, useFooterBlock } from '@/hooks/useGlobalBlocks';
import { ProvenanceLine } from '@/components/ui/provenance-line';
import { useSortable, SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { arrayMove } from '@dnd-kit/sortable';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { TranslatedLabels } from '@/components/admin/i18n/TranslatedLabels';

interface HeaderBlockEditorProps {
  data: HeaderBlockData;
  onChange: (data: HeaderBlockData) => void;
}

// Simple nav item for regular links (non-mega-menu)
function SimpleNavItem({
  item,
  onUpdate,
  onRemove,
}: {
  item: HeaderNavItem;
  onUpdate: (item: HeaderNavItem) => void;
  onRemove: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id: item.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg"
    >
      <div {...attributes} {...listeners} className="cursor-grab">
        <GripVertical className="h-4 w-4 text-muted-foreground" />
      </div>
      
      <div className="flex-1 grid grid-cols-2 gap-3">
        <Input
          value={item.label}
          onChange={(e) => onUpdate({ ...item, label: e.target.value })}
          placeholder="Label"
        />
        <Input
          value={item.url}
          onChange={(e) => onUpdate({ ...item, url: e.target.value })}
          placeholder="URL"
        />
        <div className="col-span-2">
          <TranslatedLabels value={item.labels} onChange={(labels) => onUpdate({ ...item, labels })} placeholder={item.label} />
        </div>
      </div>

      {/* Open in new tab toggle */}
      <div className="flex items-center gap-1" title="Open in new tab">
        <Switch
          checked={item.openInNewTab}
          onCheckedChange={(checked) => onUpdate({ ...item, openInNewTab: checked })}
        />
        <ExternalLink className="h-4 w-4 text-muted-foreground" />
      </div>

      <Button
        variant="ghost"
        size="icon"
        onClick={onRemove}
        className="text-destructive hover:text-destructive"
       aria-label="Delete" title="Delete">
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  );
}

// Sub-item editor for mega menu children with drag-and-drop
function SubItemEditor({
  subItem,
  onUpdate,
  onRemove,
}: {
  subItem: HeaderNavSubItem;
  onUpdate: (subItem: HeaderNavSubItem) => void;
  onRemove: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id: subItem.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="flex items-start gap-3 p-3 bg-background border rounded-lg"
    >
      <div {...attributes} {...listeners} className="cursor-grab mt-2">
        <GripVertical className="h-4 w-4 text-muted-foreground" />
      </div>

      <div className="flex-1 space-y-3">
        <div className="grid grid-cols-3 gap-2">
          <Input
            value={subItem.icon || ''}
            onChange={(e) => onUpdate({ ...subItem, icon: e.target.value })}
            placeholder="Emoji 🎯"
            className="w-full"
          />
          <Input
            value={subItem.label}
            onChange={(e) => onUpdate({ ...subItem, label: e.target.value })}
            placeholder="Rubrik"
            className="col-span-2"
          />
          <TranslatedLabels value={subItem.labels} onChange={(labels) => onUpdate({ ...subItem, labels })} placeholder={subItem.label} />
        </div>
        <Input
          value={subItem.url}
          onChange={(e) => onUpdate({ ...subItem, url: e.target.value })}
          placeholder="URL (e.g. /solutions/analytics)"
        />
        <Input
          value={subItem.description || ''}
          onChange={(e) => onUpdate({ ...subItem, description: e.target.value })}
          placeholder="Short description..."
        />
      </div>
      
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-1">
          <Switch
            checked={subItem.openInNewTab}
            onCheckedChange={(checked) => onUpdate({ ...subItem, openInNewTab: checked })}
          />
          <ExternalLink className="h-3 w-3 text-muted-foreground" />
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={onRemove}
          className="text-destructive hover:text-destructive h-8 w-8"
         aria-label="Delete" title="Delete">
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

// Mega menu parent item with expandable children
function MegaMenuParentItem({
  item,
  onUpdate,
  onRemove,
}: {
  item: HeaderNavItem;
  onUpdate: (item: HeaderNavItem) => void;
  onRemove: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id: item.id });

  const subItemSensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor)
  );

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const addSubItem = () => {
    const newSubItem: HeaderNavSubItem = {
      id: crypto.randomUUID(),
      label: '',
      url: '',
      description: '',
      icon: '',
    };
    onUpdate({
      ...item,
      children: [...(item.children || []), newSubItem],
    });
  };

  const updateSubItem = (subItemId: string, updatedSubItem: HeaderNavSubItem) => {
    onUpdate({
      ...item,
      children: (item.children || []).map((sub) =>
        sub.id === subItemId ? updatedSubItem : sub
      ),
    });
  };

  const removeSubItem = (subItemId: string) => {
    onUpdate({
      ...item,
      children: (item.children || []).filter((sub) => sub.id !== subItemId),
    });
  };

  const handleSubItemDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const children = item.children || [];
      const oldIndex = children.findIndex((sub) => sub.id === active.id);
      const newIndex = children.findIndex((sub) => sub.id === over.id);
      onUpdate({
        ...item,
        children: arrayMove(children, oldIndex, newIndex),
      });
    }
  };

  const childCount = item.children?.length || 0;
  const subItemIds = (item.children || []).map((sub) => sub.id);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="border rounded-lg overflow-hidden"
    >
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <div className="flex items-center gap-3 p-3 bg-muted/50">
          <div {...attributes} {...listeners} className="cursor-grab">
            <GripVertical className="h-4 w-4 text-muted-foreground" />
          </div>
          
          <CollapsibleTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Show more" title="Show more">
              {isOpen ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </Button>
          </CollapsibleTrigger>

          <div className="flex-1 grid grid-cols-3 gap-3">
            <Input
              value={item.label}
              onChange={(e) => onUpdate({ ...item, label: e.target.value })}
              placeholder="Menu heading"
            />
            <Input
              value={item.url || ''}
              onChange={(e) => onUpdate({ ...item, url: e.target.value })}
              placeholder="URL (optional)"
            />
            <Input
              value={item.description || ''}
              onChange={(e) => onUpdate({ ...item, description: e.target.value })}
              placeholder="Description"
            />
            <div className="col-span-3">
              <TranslatedLabels value={item.labels} onChange={(labels) => onUpdate({ ...item, labels })} placeholder={item.label} />
            </div>
          </div>

          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className="bg-primary/10 text-primary px-2 py-0.5 rounded text-xs font-medium">
              {childCount} {childCount === 1 ? 'link' : 'links'}
            </span>
          </div>

          <Switch
            checked={item.enabled}
            onCheckedChange={(checked) => onUpdate({ ...item, enabled: checked })}
          />

          <Button
            variant="ghost"
            size="icon"
            onClick={onRemove}
            className="text-destructive hover:text-destructive"
           aria-label="Delete" title="Delete">
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>

        <CollapsibleContent>
          <div className="p-4 bg-muted/20 border-t space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-medium">Dropdown links</h4>
              <Button variant="outline" size="sm" onClick={addSubItem}>
                <Plus className="h-4 w-4 mr-2" />
                Add link
              </Button>
            </div>

            {(item.children || []).length > 0 ? (
              <DndContext
                sensors={subItemSensors}
                collisionDetection={closestCenter}
                onDragEnd={handleSubItemDragEnd}
              >
                <SortableContext items={subItemIds} strategy={verticalListSortingStrategy}>
                  <div className="space-y-2">
                    {(item.children || []).map((subItem) => (
                      <SubItemEditor
                        key={subItem.id}
                        subItem={subItem}
                        onUpdate={(updated) => updateSubItem(subItem.id, updated)}
                        onRemove={() => removeSubItem(subItem.id)}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            ) : (
              <p className="text-sm text-muted-foreground text-center py-4 border-2 border-dashed rounded-lg">
                No dropdown links yet. Add links to create a mega menu.
              </p>
            )}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}

export function HeaderBlockEditor({ data, onChange }: HeaderBlockEditorProps) {
  // The footer can show this menu as its link columns; say so where the menu
  // is edited, so a change here is not a surprise down there.
  const { data: footerBlock } = useFooterBlock();
  const menuInFooter = (footerBlock?.data as { showMenuColumns?: boolean } | undefined)?.showMenuColumns === true;
  const footerNote = menuInFooter ? (
    <ProvenanceLine icon={Link2} to="/admin/pages?tab=footer" linkLabel="Footer settings">
      This menu is also the footer's link columns.
    </ProvenanceLine>
  ) : null;
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor)
  );

  const isMegaMenuVariant = data.variant === 'mega-menu' || data.megaMenuEnabled;

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const items = data.customNavItems || [];
      const oldIndex = items.findIndex((item) => item.id === active.id);
      const newIndex = items.findIndex((item) => item.id === over.id);
      onChange({
        ...data,
        customNavItems: arrayMove(items, oldIndex, newIndex),
      });
    }
  };

  const addNavItem = () => {
    const newItem: HeaderNavItem = {
      id: crypto.randomUUID(),
      label: '',
      url: '',
      openInNewTab: false,
      enabled: true,
      children: isMegaMenuVariant ? [] : undefined,
    };
    onChange({
      ...data,
      customNavItems: [...(data.customNavItems || []), newItem],
    });
  };

  const updateNavItem = (id: string, updatedItem: HeaderNavItem) => {
    onChange({
      ...data,
      customNavItems: (data.customNavItems || []).map((item) =>
        item.id === id ? updatedItem : item
      ),
    });
  };

  const removeNavItem = (id: string) => {
    onChange({
      ...data,
      customNavItems: (data.customNavItems || []).filter((item) => item.id !== id),
    });
  };

  const applyVariantPreset = (variant: HeaderVariant) => {
    const preset = headerVariantPresets[variant];
    if (preset) {
      onChange({ ...data, ...preset });
    }
  };

  // A variant is a preset. When the saved fields disagree with the selected
  // variant (a template that named "clean" but carried blur + sticky), the
  // header renders as the fields say while the card shows the variant — the
  // reader deserves to know which, and one click to make them agree.
  const presetDrift = (() => {
    const preset = data.variant ? headerVariantPresets[data.variant] : undefined;
    if (!preset) return [] as string[];
    return Object.entries(preset)
      .filter(([k, v]) => k !== 'variant' && (data as Record<string, unknown>)[k] !== undefined && (data as Record<string, unknown>)[k] !== v)
      .map(([k]) => k);
  })();

  const variantDescriptions: Record<HeaderVariant, string> = {
    clean: 'Minimalist transparent header for creative pages',
    sticky: 'Fixed header with blur effect that follows on scroll',
    'mega-menu': 'Powerful header with dropdown mega menus',
  };

  const variantIcons: Record<HeaderVariant, React.ReactNode> = {
    clean: <Sparkles className="h-5 w-5" />,
    sticky: <Pin className="h-5 w-5" />,
    'mega-menu': <LayoutGrid className="h-5 w-5" />,
  };

  return (
    <Tabs defaultValue="variant" className="space-y-6">
      <TabsList className={cn("grid w-full", isMegaMenuVariant ? "grid-cols-5" : "grid-cols-4")}>
        <TabsTrigger value="variant">Variant</TabsTrigger>
        <TabsTrigger value="branding">Logo</TabsTrigger>
        <TabsTrigger value="appearance">Appearance</TabsTrigger>
        <TabsTrigger value="navigation">Navigation</TabsTrigger>
        {isMegaMenuVariant && <TabsTrigger value="megamenu">Mega Menu</TabsTrigger>}
      </TabsList>

      {/* Variant Selection */}
      <TabsContent value="variant" className="space-y-4">
        <div className="grid gap-3">
          {(['clean', 'sticky', 'mega-menu'] as HeaderVariant[]).map((variant) => (
            <Card
              key={variant}
              className={`cursor-pointer transition-all hover:border-primary/50 ${
                data.variant === variant ? 'border-primary ring-2 ring-primary/20' : ''
              }`}
              onClick={() => applyVariantPreset(variant)}
            >
              <CardContent className="p-4 flex items-start gap-4">
                <div className={`p-2 rounded-lg ${
                  data.variant === variant ? 'bg-primary text-primary-foreground' : 'bg-muted'
                }`}>
                  {variantIcons[variant]}
                </div>
                <div className="flex-1">
                  <h4 className="font-medium capitalize">{variant.replace('-', ' ')}</h4>
                  <p className="text-sm text-muted-foreground">{variantDescriptions[variant]}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
        {presetDrift.length > 0 && data.variant && (
          <p className="text-xs text-warning">
            The saved {presetDrift.join(', ')} differ{presetDrift.length === 1 ? 's' : ''} from the {data.variant.replace('-', ' ')} preset, so the header renders as those fields say.{' '}
            <button type="button" className="underline" onClick={() => applyVariantPreset(data.variant as HeaderVariant)}>
              Reapply the preset
            </button>
            , or keep the fields under Appearance.
          </p>
        )}
      </TabsContent>

      {/* Logo & Branding */}
      <TabsContent value="branding" className="space-y-4">
        <Card>
          <CardContent className="pt-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <Label>Show logo</Label>
                <p className="text-sm text-muted-foreground">Show the mark next to the name. With no logo uploaded the mark is the initial letter; turn this off for a name-only header.</p>
              </div>
              <Switch
                checked={data.showLogo !== false}
                onCheckedChange={(checked) => onChange({ ...data, showLogo: checked })}
              />
            </div>

            <ProvenanceLine icon={Link2} to="/admin/branding" linkLabel="Branding">
              Whether the organisation name shows next to the mark is identity, set under Branding.
            </ProvenanceLine>

            <div className="space-y-2">
              <Label>Logo size</Label>
              <Select
                value={data.logoSize || 'md'}
                onValueChange={(value: 'sm' | 'md' | 'lg') => onChange({ ...data, logoSize: value })}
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
              <Label>Header height</Label>
              <Select
                value={data.headerHeight || 'default'}
                onValueChange={(value: 'compact' | 'default' | 'tall') => onChange({ ...data, headerHeight: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="compact">Compact (48px)</SelectItem>
                  <SelectItem value="default">Standard (64px)</SelectItem>
                  <SelectItem value="tall">Tall (80px)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>
      </TabsContent>

      {/* Appearance */}
      <TabsContent value="appearance" className="space-y-4">
        <Card>
          <CardContent className="pt-6 space-y-4">
            <div className="space-y-2">
              <Label>Background style</Label>
              <Select
                value={data.backgroundStyle || 'solid'}
                onValueChange={(value: 'solid' | 'transparent' | 'blur') => onChange({ ...data, backgroundStyle: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="solid">Solid background</SelectItem>
                  <SelectItem value="transparent">Transparent (overlays the hero)</SelectItem>
                  <SelectItem value="blur">Blur (glass effect)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Shadow</Label>
              <Select
                value={data.headerShadow || 'none'}
                onValueChange={(value: 'none' | 'sm' | 'md' | 'lg') => onChange({ ...data, headerShadow: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  <SelectItem value="sm">Small</SelectItem>
                  <SelectItem value="md">Medium</SelectItem>
                  <SelectItem value="lg">Large</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Link color</Label>
              <Select
                value={data.linkColorScheme || 'default'}
                onValueChange={(value: 'default' | 'primary' | 'muted' | 'contrast') => onChange({ ...data, linkColorScheme: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="default">Default</SelectItem>
                  <SelectItem value="primary">Primary</SelectItem>
                  <SelectItem value="muted">Muted</SelectItem>
                  <SelectItem value="contrast">High Contrast</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <Label>Show Border</Label>
                <p className="text-sm text-muted-foreground">Show a bottom border on the header</p>
              </div>
              <Switch
                checked={data.showBorder !== false}
                onCheckedChange={(checked) => onChange({ ...data, showBorder: checked })}
              />
            </div>

            <div className="flex items-center justify-between">
              <div>
                <Label>Sticky header</Label>
                <p className="text-sm text-muted-foreground">Header stays visible on scroll</p>
              </div>
              <Switch
                checked={data.stickyHeader !== false}
                onCheckedChange={(checked) => onChange({ ...data, stickyHeader: checked })}
              />
            </div>
          </CardContent>
        </Card>
      </TabsContent>

      {/* Navigation */}
      <TabsContent value="navigation" className="space-y-4">
        <Card>
          <CardContent className="pt-6 space-y-4">
            <div className="space-y-2">
              <Label>Navigation alignment</Label>
              <Select
                value={data.navAlignment || 'right'}
                onValueChange={(value: 'left' | 'center' | 'right') => onChange({ ...data, navAlignment: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="left">Left (after logo)</SelectItem>
                  <SelectItem value="center">Centered</SelectItem>
                  <SelectItem value="right">Right</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Desktop menu</Label>
              <Select
                value={data.desktopMenu || 'inline'}
                onValueChange={(value: 'inline' | 'hamburger') => onChange({ ...data, desktopMenu: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="inline">Links in the header</SelectItem>
                  <SelectItem value="hamburger">Menu button (opens a full panel)</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                The menu button suits a large mega menu over a full-width hero. The panel shows the menu's groups as columns, placed by Navigation alignment (right = under the menu button).
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="header-cta-text">Header link text</Label>
                <Input
                  id="header-cta-text"
                  value={data.ctaText || ''}
                  placeholder="Contact"
                  onChange={(e) => onChange({ ...data, ctaText: e.target.value })}
                />
                <TranslatedLabels
                  value={data.ctaTexts}
                  onChange={(ctaTexts) => onChange({ ...data, ctaTexts })}
                  placeholder={data.ctaText || 'Contact'}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="header-cta-url">Header link URL</Label>
                <Input
                  id="header-cta-url"
                  value={data.ctaUrl || ''}
                  placeholder="/contact"
                  onChange={(e) => onChange({ ...data, ctaUrl: e.target.value })}
                />
              </div>
              <p className="text-xs text-muted-foreground sm:col-span-2">
                One link that stays visible in the header, shown as a button. Leave empty for none.
              </p>
            </div>

            <div className="space-y-2">
              <Label>Mobile menu style</Label>
              <Select
                value={data.mobileMenuStyle || 'default'}
                onValueChange={(value: 'default' | 'fullscreen' | 'slide') => onChange({ ...data, mobileMenuStyle: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="default">Dropdown</SelectItem>
                  <SelectItem value="fullscreen">Fullscreen</SelectItem>
                  <SelectItem value="slide">Slide from right</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Mobilmeny-animation</Label>
              <Select
                value={data.mobileMenuAnimation || 'fade'}
                onValueChange={(value: 'fade' | 'slide-down' | 'slide-up') => onChange({ ...data, mobileMenuAnimation: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="fade">Fade in</SelectItem>
                  <SelectItem value="slide-down">Slide ner</SelectItem>
                  <SelectItem value="slide-up">Slide upp</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Custom Navigation Items - Simple version for non-mega-menu */}
        {!isMegaMenuVariant && (
          <Card>
            <CardContent className="pt-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-medium">Custom navigation links</h3>
                  {footerNote && <div className="mt-1">{footerNote}</div>}
                  <p className="text-sm text-muted-foreground">
                    Add external links beyond CMS pages
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={addNavItem}>
                  <Plus className="h-4 w-4 mr-2" />
                  Add
                </Button>
              </div>

              {(data.customNavItems || []).length > 0 && (
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleDragEnd}
                >
                  <SortableContext
                    items={(data.customNavItems || []).map((item) => item.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className="space-y-2">
                      {(data.customNavItems || []).map((item) => (
                        <SimpleNavItem
                          key={item.id}
                          item={item}
                          onUpdate={(updated) => updateNavItem(item.id, updated)}
                          onRemove={() => removeNavItem(item.id)}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
              )}

              {(data.customNavItems || []).length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No custom navigation links. CMS pages are shown automatically.
                </p>
              )}
            </CardContent>
          </Card>
        )}
      </TabsContent>

      {/* Mega Menu Tab - Only shown when mega-menu variant is active */}
      {isMegaMenuVariant && (
        <TabsContent value="megamenu" className="space-y-4">
          {/* Mega Menu Settings */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <LayoutGrid className="h-4 w-4" />
                Mega menu settings
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <Label>Enable mega menu</Label>
                  <p className="text-sm text-muted-foreground">Show dropdowns with multiple columns</p>
                </div>
                <Switch
                  checked={data.megaMenuEnabled !== false}
                  onCheckedChange={(checked) => onChange({ ...data, megaMenuEnabled: checked })}
                />
              </div>

              <div className="space-y-2">
                <Label>Number of columns in dropdown</Label>
                <Select
                  value={String(data.megaMenuColumns || 3)}
                  onValueChange={(value) => onChange({ ...data, megaMenuColumns: Number(value) as 2 | 3 | 4 })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="2">2 columns</SelectItem>
                    <SelectItem value="3">3 columns</SelectItem>
                    <SelectItem value="4">4 columns</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Mega Menu Items */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base">Menu Groups</CardTitle>
                  <p className="text-sm text-muted-foreground mt-1">
                    Create dropdown menus with categories and links
                  </p>
                  {footerNote && <div className="mt-2">{footerNote}</div>}
                </div>
                <Button variant="outline" size="sm" onClick={addNavItem}>
                  <Plus className="h-4 w-4 mr-2" />
                  Add menu group
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {(data.customNavItems || []).length > 0 ? (
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleDragEnd}
                >
                  <SortableContext
                    items={(data.customNavItems || []).map((item) => item.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className="space-y-3">
                      {(data.customNavItems || []).map((item) => (
                        <MegaMenuParentItem
                          key={item.id}
                          item={item}
                          onUpdate={(updated) => updateNavItem(item.id, updated)}
                          onRemove={() => removeNavItem(item.id)}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
              ) : (
                <div className="text-center py-8 border-2 border-dashed rounded-lg">
                  <LayoutGrid className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
                  <p className="text-sm text-muted-foreground">
                    No menu groups yet. Add one to create dropdown menus.
                  </p>
                  <Button variant="outline" size="sm" className="mt-4" onClick={addNavItem}>
                    <Plus className="h-4 w-4 mr-2" />
                    Create first menu group
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Quick Tips */}
          <Card className="bg-primary/5 border-primary/20">
            <CardContent className="pt-6">
              <h4 className="font-medium text-sm mb-2">💡 Tips for mega menus</h4>
              <ul className="text-sm text-muted-foreground space-y-1">
                <li>• Use emojis as icons for visual clarity (e.g. 📊 🔒 ⚡)</li>
                <li>• Keep descriptions short and informative</li>
                <li>• Group related links under the same menu group</li>
                <li>• Leave URL empty on the menu group if it should only open a dropdown</li>
              </ul>
            </CardContent>
          </Card>
        </TabsContent>
      )}
    </Tabs>
  );
}
