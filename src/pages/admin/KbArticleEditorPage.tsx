import { useEffect, useState } from "react";
import { useParams, useNavigate, useSearchParams, Link as RouterLink } from "react-router-dom";
import { Eye, EyeOff, Sparkles, Loader2, Bold, Italic, List, ListOrdered, Quote, Heading2, Heading3, Globe, Lock, Activity, PanelRight, Share } from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

import { toast } from "sonner";
import { TitleField } from "@/components/admin/TitleField";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidePanel, type SidePanelSection } from "@/components/admin/side-panel/SidePanel";
import { RecordTitleMenu } from "@/components/admin/side-panel/RecordTitleMenu";
import { ReadingColumn } from "@/components/admin/side-panel/ReadingColumn";
import { AskTab } from "@/components/admin/side-panel/AskTab";
import { useSidePanelState } from "@/hooks/useSidePanelState";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import {
  useKbCategories,
  useKbArticle,
  useCreateKbArticle,
  useUpdateKbArticle,
} from "@/hooks/useKnowledgeBase";
import { extractPlainText } from "@/lib/tiptap-utils";
import { AITiptapToolbar } from "@/components/admin/AITiptapToolbar";
import { READING_TEXT } from "@/hooks/useReadingTextSize";
import { ReadingTextSize } from "@/components/admin/side-panel/ReadingTextSize";
import { AITextAssistant } from "@/components/admin/AITextAssistant";
import { KbVersionHistoryCard } from "@/components/admin/kb/KbVersionHistoryCard";
import { Toggle } from "@/components/ui/toggle";
import { Separator } from "@/components/ui/separator";
import { slugify } from '@/lib/slugify';

/*
 * On the admin-surface rule (docs/contributing/admin-surfaces.md, 2026-12-13):
 * the question and its answer are the middle. Two panels, as a contact and
 * the wiki (2026-12-14): Activity holds the article's versions; the details
 * hold where it is filed, who may read it and its address, with Ask in the
 * head. Both closed until asked for; below BOTH_FIT one at a time. Top right
 * Save, Share and the two panel toggles; the article's name in the
 * breadcrumb is its menu.
 */

/** Below this window width one panel is open at a time. */
const BOTH_FIT = 1600;

export default function KbArticleEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isNew = !id || id === "new";
  /* Kommer man hit från "Unanswered questions" bär adressen besökarens EGNA
     formulering. En KB-artikel är en fråga och ett svar, så frågan flyttas in
     ordagrant — den som skriver ska svara, inte formulera om. */
  const askedQuestion = isNew ? (searchParams.get("question") || "").trim() : "";

  const { data: categories, isLoading: categoriesLoading } = useKbCategories();
  const { data: article, isLoading: articleLoading } = useKbArticle(isNew ? "" : id || "");
  const createArticle = useCreateKbArticle();
  const updateArticle = useUpdateKbArticle();
  const { isWriter } = useAuth();
  const panel = useSidePanelState("kb-article", "settings");
  const activity = useSidePanelState("kb-article-activity", "history");
  // Both remembered open, then the window shrank: keep the details.
  useEffect(() => {
    if (panel.open && activity.open && window.innerWidth < BOTH_FIT) activity.setOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Opening one panel closes the other unless the window holds both.
  const togglePanel = (which: "activity" | "details") => {
    const [mine, other] = which === "activity" ? [activity, panel] : [panel, activity];
    if (!mine.open && other.open && window.innerWidth < BOTH_FIT) other.setOpen(false);
    mine.toggle();
  };
  const showPanel = (which: "activity" | "details", section: string) => {
    const other = which === "activity" ? panel : activity;
    if (other.open && window.innerWidth < BOTH_FIT) other.setOpen(false);
    (which === "activity" ? activity : panel).show(section);
  };

  const [formData, setFormData] = useState({
    title: "",
    slug: "",
    question: "",
    category_id: "",
    is_published: true,
    is_featured: false,
    visibility: "public" as "public" | "internal",
  });


  const editor = useEditor({
    extensions: [
      StarterKit,
      Link.configure({ openOnClick: false }),
      Placeholder.configure({ placeholder: "Write a detailed answer..." }),
    ],
    content: "",
    editorProps: {
      attributes: {
        class: `prose dark:prose-invert max-w-none min-h-[200px] focus:outline-none p-4 ${READING_TEXT}`,
      },
    },
  });

  // Load existing article
  // Förifyll EN gång när frågan kommer med i adressen.
  useEffect(() => {
    if (!askedQuestion) return;
    setFormData((prev) => (prev.question || prev.title
      ? prev
      : { ...prev, question: askedQuestion, title: askedQuestion.slice(0, 120) }));
  }, [askedQuestion]);

  useEffect(() => {
    if (article && editor) {
      setFormData({
        title: article.title,
        slug: article.slug,
        question: article.question,
        category_id: article.category_id,
        is_published: article.is_published,
        is_featured: article.is_featured,
        // Rows written before the column existed have no value → public.
        visibility: article.visibility === "internal" ? "internal" : "public",
      });

      // Prefer answer_json (Tiptap doc). Fallback to answer_text for articles
      // created via MCP/agent that only wrote the plain-text mirror.
      const json: any = article.answer_json;
      const hasJsonContent =
        json && typeof json === "object" && Array.isArray(json.content) && json.content.length > 0;
      if (hasJsonContent) {
        editor.commands.setContent(json);
      } else if (article.answer_text && article.answer_text.trim()) {
        const paragraphs = article.answer_text
          .split(/\n{2,}/)
          .map((p) => p.trim())
          .filter(Boolean)
          .map((text) => ({ type: "paragraph", content: [{ type: "text", text }] }));
        editor.commands.setContent({ type: "doc", content: paragraphs.length ? paragraphs : [{ type: "paragraph" }] });
      }
    }
  }, [article, editor]);

  // Auto-generate slug from title
  useEffect(() => {
    if (isNew && formData.title) {
      const slug = slugify(formData.title);
      setFormData(prev => ({ ...prev, slug }));
    }
  }, [formData.title, isNew]);

  const handleSave = async () => {
    
    if (!editor) {
      toast.error("Editor not ready");
      return;
    }
    
    if (!formData.category_id) {
      toast.error("Please select a category");
      showPanel("details", "settings");
      return;
    }

    if (!formData.title.trim()) {
      toast.error("Please enter a title");
      return;
    }

    if (!formData.question.trim()) {
      toast.error("Please enter a question");
      return;
    }
    
    

    const answer_json = editor.getJSON() as unknown;
    const answer_text = extractPlainText(answer_json);

    const data = {
      category_id: formData.category_id,
      title: formData.title.trim(),
      slug: formData.slug.trim(),
      question: formData.question.trim(),
      is_published: formData.is_published,
      is_featured: formData.is_featured,
      visibility: formData.visibility,

      answer_json: answer_json as import("@/integrations/supabase/types").Json,
      answer_text,
    };

    try {
      if (isNew) {
        const created = await createArticle.mutateAsync(data);
        toast.success("Article created!");
        navigate(`/admin/knowledge-base/${created.id}`);
      } else if (id) {
        await updateArticle.mutateAsync({ id, ...data });
        toast.success("Article saved!");
      }
    } catch (error) {
      toast.error(`Save failed: ${(error as Error).message}`);
    }
  };

  const isPending = createArticle.isPending || updateArticle.isPending;
  const isLoading = !isNew && articleLoading;

  if (isLoading) {
    return (
      <AdminLayout>
        <div className="space-y-4">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-[400px]" />
        </div>
      </AdminLayout>
    );
  }

  const categoryName = categories?.find((c) => c.id === formData.category_id)?.name;
  const publicUrl = !isNew && formData.slug ? `${window.location.origin}/kb/${formData.slug}` : null;
  const iconBtn = "h-8 w-8 p-0 text-muted-foreground hover:text-foreground";
  const copy = (text: string, what: string) => {
    navigator.clipboard.writeText(text).then(() => toast.success(`${what} copied`), () => toast.error(`Could not copy the ${what.toLowerCase()}`));
  };

  const sections: SidePanelSection[] = [
    {
      id: "settings",
      label: "Settings",
      content: (
        <div className="space-y-4 text-[13px]">
        <div>
          <Label>Category</Label>
          {categoriesLoading ? (
            <Skeleton className="h-10" />
          ) : (
            <Select
              value={formData.category_id}
              onValueChange={value => setFormData(prev => ({ ...prev, category_id: value }))}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                {categories?.map(category => (
                  <SelectItem key={category.id} value={category.id}>
                    {category.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>


        {/* Audience — who may ever see this article */}
        <div className="space-y-2">
          <Label>Audience</Label>
          <ToggleGroup
            type="single"
            value={formData.visibility}
            onValueChange={(value) => {
              if (value === "public" || value === "internal") {
                setFormData(prev => ({ ...prev, visibility: value }));
              }
            }}
            className="grid grid-cols-2 gap-2"
          >
            <ToggleGroupItem value="public" className="justify-center gap-2 border rounded-md data-[state=on]:bg-primary/10 data-[state=on]:text-primary">
              <Globe className="h-4 w-4" />
              Public
            </ToggleGroupItem>
            <ToggleGroupItem value="internal" className="justify-center gap-2 border rounded-md data-[state=on]:bg-warning/10 data-[state=on]:text-warning">
              <Lock className="h-4 w-4" />
              Internal
            </ToggleGroupItem>
          </ToggleGroup>
          <p className="text-xs text-muted-foreground">
            {formData.visibility === "internal"
              ? "Internal — staff only. Live for signed-in staff and staff-facing agents, invisible to visitors and the site chat. Not the same as unpublished: unpublished is a draft nobody sees, staff included."
              : "Public — visitors and the site chat. Anyone can read it once published. Not the same as unpublished: unpublished is a draft nobody sees, staff included."}
          </p>
        </div>

        <div className="flex items-center justify-between rounded-lg border p-3">
          <div className="flex items-center gap-2">
            {formData.is_published ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            <div>
              <Label>Published</Label>
              <p className="text-xs text-muted-foreground">
                {formData.is_published
                  ? formData.visibility === "internal" ? "Live for staff" : "Live on public pages"
                  : "Draft — nobody sees it, staff included"}
              </p>
            </div>
          </div>
          <Switch
            checked={formData.is_published}
            onCheckedChange={checked => setFormData(prev => ({ ...prev, is_published: checked }))}
          />
        </div>


        <div className="flex items-center justify-between rounded-lg border p-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4" />
            <div>
              <Label>Featured</Label>
              <p className="text-xs text-muted-foreground">Show prominently</p>
            </div>
          </div>
          <Switch
            checked={formData.is_featured}
            onCheckedChange={checked => setFormData(prev => ({ ...prev, is_featured: checked }))}
          />
        </div>

          <div>
            <Label>Slug</Label>
            <Input
              value={formData.slug}
              onChange={e => setFormData(prev => ({ ...prev, slug: e.target.value }))}
              placeholder="how-to-reset-password"
            />
            <p className="mt-1 text-xs text-muted-foreground">The address: /kb/{formData.slug || "…"}</p>
          </div>
        </div>
      ),
    },
  ];

  const activitySections: SidePanelSection[] = [
    {
      id: "history",
      label: "Versions",
      hidden: isNew || !id,
      content: id ? <KbVersionHistoryCard articleId={id} /> : null,
    },
  ];

  const ask = isWriter && !isNew ? (
    <AskTab
      subject={`the knowledge base article "${formData.title}" (slug ${formData.slug})`}
      intro="Ask FlowPilot about this article. Your question opens in FlowChat, where it reads the article and what visitors ask."
      suggestions={[
        "Is this answer complete and correct?",
        "Which visitor questions does it not answer yet?",
        "Suggest a shorter, clearer answer",
      ]}
    />
  ) : undefined;

  const articleName = isNew ? "New article" : formData.title || "Untitled";

  return (
    <AdminLayout>
      {/* The top bar: where you are on the left, what you can do on the right. */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
          <RouterLink to="/admin/knowledge-base" className="shrink-0 hover:text-foreground">Knowledge base</RouterLink>
          <span aria-hidden="true">/</span>
          {/* The article's name is its menu (RecordTitleMenu), as a contact's is. */}
          <RecordTitleMenu name={articleName} label={`${articleName} — actions`}>
            <DropdownMenuItem onSelect={() => copy(window.location.href, "Link")}>Copy link</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => showPanel("details", "settings")}>Settings</DropdownMenuItem>
            {!isNew && (
              <DropdownMenuItem onSelect={() => showPanel("activity", "history")}>Version history</DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <ReadingTextSize />
          </RecordTitleMenu>
        </nav>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={handleSave} disabled={isPending}>
            {isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
            {isPending ? "Saving..." : "Save"}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 rounded-full px-3">
                <Share className="mr-1.5 h-3.5 w-3.5" /> Share
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => copy(window.location.href, "Link")}>Copy link</DropdownMenuItem>
              {publicUrl && formData.is_published && formData.visibility === "public" && (
                <>
                  <DropdownMenuItem onSelect={() => copy(publicUrl, "Public link")}>Copy public link</DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <a href={publicUrl} target="_blank" rel="noreferrer">Open on the site</a>
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
          {!isNew && (
            <Button
              variant="ghost"
              size="sm"
              className={cn(iconBtn, activity.open && "bg-muted text-foreground")}
              onClick={() => togglePanel("activity")}
              aria-label={activity.open ? "Hide activity" : "Show activity"}
              aria-pressed={activity.open}
              title="Activity — the article's versions"
            >
              <Activity className="h-4 w-4" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            className={cn(iconBtn, panel.open && "bg-muted text-foreground")}
            onClick={() => togglePanel("details")}
            aria-label={panel.open ? "Hide article settings" : "Show article settings"}
            aria-pressed={panel.open}
            title="Details — category, audience, address, Ask"
          >
            <PanelRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="flex items-start gap-6">
        <main className="min-w-0 flex-1">
          <ReadingColumn width="document" as="article" className="space-y-8 pb-24">
          <header>
            <TitleField
              value={formData.title}
              onChange={(v) => setFormData(prev => ({ ...prev, title: v }))}
              placeholder="How to reset your password"
              aria-label="Title"
            />
            {/* ONE line: where it is filed, who may read it, whether it is live. */}
            <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
              <button type="button" className="hover:text-foreground" onClick={() => showPanel("details", "settings")}>
                {categoryName ? `In ${categoryName}` : "No category yet"}
              </button>
              <span aria-hidden="true">·</span>
              <span>{formData.visibility === "internal" ? "Internal" : "Public"}</span>
              <span aria-hidden="true">·</span>
              <span>{formData.is_published ? "Published" : "Draft"}</span>
              {formData.is_featured && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Featured</span>
                </>
              )}
            </p>
          </header>

          <section>
            <div className="flex items-center justify-between">
              <Label>Question</Label>
              <AITextAssistant
                value={formData.question}
                onChange={(text) => setFormData(prev => ({ ...prev, question: text }))}
                actions={['improve']}
                compact
              />
            </div>
            <Textarea
              value={formData.question}
              onChange={e => setFormData(prev => ({ ...prev, question: e.target.value }))}
              placeholder="How do I reset my password?"
              rows={2}
            />
            <p className="text-xs text-muted-foreground mt-1">
              The question as users would ask it
            </p>
          </section>

          <section>
            <Label className="mb-2 block">Answer</Label>
            <div className="border rounded-lg overflow-hidden bg-card">
            {editor && (
              <div className="border-b px-3 py-2 flex items-center gap-1 flex-wrap bg-muted/30">
                <Toggle
                  size="sm"
                  pressed={editor.isActive('bold')}
                  onPressedChange={() => editor.chain().focus().toggleBold().run()}
                  aria-label="Bold"
                >
                  <Bold className="h-4 w-4" />
                </Toggle>
                <Toggle
                  size="sm"
                  pressed={editor.isActive('italic')}
                  onPressedChange={() => editor.chain().focus().toggleItalic().run()}
                  aria-label="Italic"
                >
                  <Italic className="h-4 w-4" />
                </Toggle>
                <Separator orientation="vertical" className="h-6 mx-1" />
                <Toggle
                  size="sm"
                  pressed={editor.isActive('heading', { level: 2 })}
                  onPressedChange={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                  aria-label="Heading 2"
                >
                  <Heading2 className="h-4 w-4" />
                </Toggle>
                <Toggle
                  size="sm"
                  pressed={editor.isActive('heading', { level: 3 })}
                  onPressedChange={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
                  aria-label="Heading 3"
                >
                  <Heading3 className="h-4 w-4" />
                </Toggle>
                <Separator orientation="vertical" className="h-6 mx-1" />
                <Toggle
                  size="sm"
                  pressed={editor.isActive('bulletList')}
                  onPressedChange={() => editor.chain().focus().toggleBulletList().run()}
                  aria-label="Bullet list"
                >
                  <List className="h-4 w-4" />
                </Toggle>
                <Toggle
                  size="sm"
                  pressed={editor.isActive('orderedList')}
                  onPressedChange={() => editor.chain().focus().toggleOrderedList().run()}
                  aria-label="Numbered list"
                >
                  <ListOrdered className="h-4 w-4" />
                </Toggle>
                <Toggle
                  size="sm"
                  pressed={editor.isActive('blockquote')}
                  onPressedChange={() => editor.chain().focus().toggleBlockquote().run()}
                  aria-label="Quote"
                >
                  <Quote className="h-4 w-4" />
                </Toggle>
                <Separator orientation="vertical" className="h-6 mx-1" />
                <AITiptapToolbar editor={editor} context="Knowledge base article" />
              </div>
            )}
              <EditorContent editor={editor} className="tiptap" />
            </div>
          </section>
          </ReadingColumn>
        </main>

        {!isNew && (
          <SidePanel
            label="Article activity"
            title="Activity"
            sections={activitySections}
            active={activity.tab}
            onActiveChange={activity.setTab}
            open={activity.open}
            onOpenChange={activity.setOpen}
          />
        )}
        <SidePanel
          label="Article settings"
          title="Details"
          sections={sections}
          ask={ask}
          active={panel.tab}
          onActiveChange={panel.setTab}
          open={panel.open}
          onOpenChange={panel.setOpen}
        />
      </div>
    </AdminLayout>
  );
}
