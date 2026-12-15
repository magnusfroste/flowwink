import { logger } from '@/lib/logger';
import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { Star, StarOff, PanelRight, Share } from "lucide-react";
import type { JSONContent } from "@tiptap/react";
import { TitleField } from "@/components/admin/TitleField";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidePanel, type SidePanelSection } from "@/components/admin/side-panel/SidePanel";
import { RecordTitleMenu } from "@/components/admin/side-panel/RecordTitleMenu";
import { ReadingColumn } from "@/components/admin/side-panel/ReadingColumn";
import { AskTab } from "@/components/admin/side-panel/AskTab";
import { useSidePanelState } from "@/hooks/useSidePanelState";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { BlogContentEditor } from "@/components/admin/BlogContentEditor";
import { ReadingTextSize } from "@/components/admin/side-panel/ReadingTextSize";
import { ImagePickerField } from "@/components/admin/ImagePickerField";
import { AITextAssistant } from "@/components/admin/AITextAssistant";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import {
  useBlogPost,
  useCreateBlogPost,
  useUpdateBlogPost,
  useUpdateBlogPostStatus,
  useAuthors,
} from "@/hooks/useBlogPosts";
import { useBlogCategories } from "@/hooks/useBlogCategories";
import { useBlogTags, useGetOrCreateBlogTag } from "@/hooks/useBlogTags";
import { useBlogSettings, useGeneralSettings } from "@/hooks/useSiteSettings";
import type { PageStatus, BlogPostMeta, TiptapDocument } from "@/types/cms";
import { slugify } from '@/lib/slugify';

/*
 * On the admin-surface rule (docs/contributing/admin-surfaces.md, 2026-12-13):
 * the post is the middle — title, one line, excerpt, picture, text. Its
 * address, author, reviewer, categories, tags, featured flag and SEO are the
 * side panel, closed until asked for (they were a sheet behind "Settings"),
 * as sections — Settings, then SEO folded — with Ask in its head (2026-12-14,
 * the contact's pattern). A post keeps no version history here, so there is
 * no Activity panel. Save, the next step (publish / submit for review), Share
 * and the panel keep their place top right; the post's name in the
 * breadcrumb is its menu.
 */
function generateSlug(title: string): string {
  return slugify(title);
}

export default function BlogPostEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, isAdmin, isApprover, isWriter } = useAuth();
  const panel = useSidePanelState("blog-post", "settings");
  const isNew = !id || id === "new";
  
  const { data: post, isLoading } = useBlogPost(isNew ? undefined : id);
  const { data: blogSettings } = useBlogSettings();
  const { data: generalSettings } = useGeneralSettings();
  const reviewEnabled = generalSettings?.contentReviewEnabled === true;
  const { data: authors } = useAuthors();
  const { data: categories } = useBlogCategories();
  const { data: tags } = useBlogTags();
  
  const createMutation = useCreateBlogPost();
  const updateMutation = useUpdateBlogPost();
  const statusMutation = useUpdateBlogPostStatus();
  const getOrCreateTag = useGetOrCreateBlogTag();
  
  // Form state
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [featuredImage, setFeaturedImage] = useState("");
  const [featuredImageAlt, setFeaturedImageAlt] = useState("");
  const [authorId, setAuthorId] = useState<string>("");
  const [reviewerId, setReviewerId] = useState<string>("");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [isFeatured, setIsFeatured] = useState(false);
  const [meta, setMeta] = useState<BlogPostMeta>({});
  const [newTagInput, setNewTagInput] = useState("");
  
  // Content is now Tiptap JSON
  const [content, setContent] = useState<JSONContent | null>(null);
  
  const [hasChanges, setHasChanges] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Helper to check if content is Tiptap JSON
  const isTiptapContent = (c: unknown): c is TiptapDocument => {
    return c !== null && typeof c === 'object' && 'type' in c && (c as { type: string }).type === 'doc';
  };

  // Load post data
  useEffect(() => {
    if (post) {
      setTitle(post.title);
      setSlug(post.slug);
      setExcerpt(post.excerpt || "");
      
      // Handle different content formats
      if (isTiptapContent(post.content_json)) {
        // Direct Tiptap document
        setContent(post.content_json as JSONContent);
      } else if (Array.isArray(post.content_json) && post.content_json.length > 0) {
        // Wrapped content from campaigns - extract Tiptap document
        const firstBlock = post.content_json[0];
        if (firstBlock?.type === 'text' && firstBlock?.data?.content) {
          setContent(firstBlock.data.content as JSONContent);
        } else {
          // Unknown format - empty document
          setContent({ type: 'doc', content: [{ type: 'paragraph' }] });
        }
      } else {
        // Empty or unknown format
        setContent({ type: 'doc', content: [{ type: 'paragraph' }] });
      }
      
      setFeaturedImage(post.featured_image || "");
      setFeaturedImageAlt(post.featured_image_alt || "");
      setAuthorId(post.author_id || "");
      setReviewerId(post.reviewer_id || "");
      setSelectedCategories(post.categories?.map(c => c.id) || []);
      setSelectedTags(post.tags?.map(t => t.id) || []);
      setIsFeatured(post.is_featured);
      setMeta(post.meta_json || {});
    } else if (isNew && user) {
      setAuthorId(user.id);
      setContent({ type: 'doc', content: [{ type: 'paragraph' }] });
    }
  }, [post, isNew, user]);
  
  // Track changes
  useEffect(() => {
    if (isNew) {
      setHasChanges(title.trim().length > 0);
    } else if (post) {
      const changed =
        title !== post.title ||
        slug !== post.slug ||
        excerpt !== (post.excerpt || "") ||
        JSON.stringify(content) !== JSON.stringify(post.content_json) ||
        featuredImage !== (post.featured_image || "") ||
        isFeatured !== post.is_featured ||
        authorId !== (post.author_id || "") ||
        JSON.stringify(selectedCategories) !== JSON.stringify(post.categories?.map(c => c.id) || []) ||
        JSON.stringify(selectedTags) !== JSON.stringify(post.tags?.map(t => t.id) || []);
      setHasChanges(changed);
    }
  }, [title, slug, excerpt, content, featuredImage, isFeatured, authorId, selectedCategories, selectedTags, post, isNew]);
  
  const handleTitleChange = (value: string) => {
    setTitle(value);
    if (isNew || !post?.slug) {
      setSlug(generateSlug(value));
    }
  };
  
  const handleSave = useCallback(async () => {
    if (!title.trim()) {
      toast({ title: "Error", description: "Title is required", variant: "destructive" });
      return;
    }
    
    if (!slug.trim()) {
      toast({ title: "Error", description: "Slug is required", variant: "destructive" });
      return;
    }
    
    setIsSaving(true);
    
    try {
      if (isNew) {
        const newPost = await createMutation.mutateAsync({
          title,
          slug,
          content: content as TiptapDocument,
          excerpt: excerpt || undefined,
          featured_image: featuredImage || undefined,
          featured_image_alt: featuredImageAlt || undefined,
          author_id: authorId || undefined,
          meta,
          categories: selectedCategories,
          tags: selectedTags,
        });
        
        navigate(`/admin/blog/${newPost.id}`, { replace: true });
      } else if (post) {
        await updateMutation.mutateAsync({
          id: post.id,
          title,
          slug,
          excerpt,
          content_json: content as TiptapDocument,
          featured_image: featuredImage,
          featured_image_alt: featuredImageAlt,
          author_id: authorId || undefined,
          reviewer_id: reviewerId || null,
          reviewed_at: reviewerId ? new Date().toISOString() : null,
          meta_json: meta,
          is_featured: isFeatured,
          categories: selectedCategories,
          tags: selectedTags,
        });
        
        toast({ title: "Saved", description: "Post has been saved." });
        setHasChanges(false);
      }
    } finally {
      setIsSaving(false);
    }
  }, [title, slug, excerpt, content, featuredImage, featuredImageAlt, authorId, reviewerId, meta, isFeatured, selectedCategories, selectedTags, isNew, post, createMutation, updateMutation, navigate, toast]);
  
  const handleStatusChange = async (newStatus: PageStatus) => {
    if (!post) return;
    await statusMutation.mutateAsync({ id: post.id, status: newStatus });
  };
  
  const handleAddTag = async () => {
    if (!newTagInput.trim()) return;
    
    try {
      const tag = await getOrCreateTag.mutateAsync(newTagInput.trim());
      if (!selectedTags.includes(tag.id)) {
        setSelectedTags([...selectedTags, tag.id]);
      }
      setNewTagInput("");
    } catch (error) {
      logger.error("Failed to create tag:", error);
    }
  };
  
  const canEdit = isNew || post?.status === "draft" || isAdmin || isApprover || !reviewEnabled;
  const canPublish = isAdmin || isApprover || !reviewEnabled;
  
  if (!isNew && isLoading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center h-64">
          <p className="text-muted-foreground">Loading post...</p>
        </div>
      </AdminLayout>
    );
  }
  
  const authorName = authors?.find((a) => a.id === authorId)?.full_name;
  const publicUrl = !isNew && post?.status === "published" ? `${window.location.origin}/blog/${post.slug}` : null;
  const iconBtn = "h-8 w-8 p-0 text-muted-foreground hover:text-foreground";
  const copy = (text: string, what: string) => {
    navigator.clipboard.writeText(text).then(
      () => toast({ title: `${what} copied` }),
      () => toast({ title: `Could not copy the ${what.toLowerCase()}`, variant: "destructive" }),
    );
  };
  const STATUS_WORDS: Record<string, string> = { draft: "Draft", reviewing: "In review", published: "Published", archived: "Archived" };

  const sections: SidePanelSection[] = [
    {
      id: "settings",
      label: "Settings",
      content: (
        <div className="space-y-6">
          <div className="space-y-2">
            <Label>Address</Label>
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">/blog/</span>
              <Input
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="url-slug"
                disabled={!canEdit}
              />
            </div>
          </div>

          <Separator />

          {/* Featured */}
          <div className="flex items-center justify-between">
            <Label>Featured Post</Label>
            <Button
              variant={isFeatured ? "default" : "outline"}
              size="sm"
              onClick={() => setIsFeatured(!isFeatured)}
              disabled={!canEdit}
            >
              {isFeatured ? (
                <>
                  <Star className="mr-2 h-4 w-4 fill-current" />
                  Featured
                </>
              ) : (
                <>
                  <StarOff className="mr-2 h-4 w-4" />
                  Not Featured
                </>
              )}
            </Button>
          </div>
          
          <Separator />
          
          {/* Author */}
          <div className="space-y-2">
            <Label>Author</Label>
            <Select value={authorId} onValueChange={setAuthorId} disabled={!canEdit}>
              <SelectTrigger>
                <SelectValue placeholder="Select author" />
              </SelectTrigger>
              <SelectContent>
                {authors?.map((author) => (
                  <SelectItem key={author.id} value={author.id}>
                    {author.full_name || "Unnamed"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          
          {/* Reviewer (if enabled) */}
          {blogSettings?.showReviewer && (
            <div className="space-y-2">
              <Label>Content Reviewer</Label>
              <Select
                value={reviewerId || 'none'}
                onValueChange={(v) => setReviewerId(v === 'none' ? '' : v)}
                disabled={!canEdit}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select reviewer" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {authors?.map((author) => (
                    <SelectItem key={author.id} value={author.id}>
                      {author.full_name || "Unnamed"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          
          <Separator />
          
          {/* Categories */}
          <div className="space-y-2">
            <Label>Categories</Label>
            <div className="flex flex-wrap gap-2">
              {categories?.map((category) => (
                <Badge
                  key={category.id}
                  variant={selectedCategories.includes(category.id) ? "default" : "outline"}
                  className="cursor-pointer"
                  onClick={() => {
                    if (!canEdit) return;
                    setSelectedCategories(prev =>
                      prev.includes(category.id)
                        ? prev.filter(id => id !== category.id)
                        : [...prev, category.id]
                    );
                  }}
                >
                  {category.name}
                </Badge>
              ))}
              {(!categories || categories.length === 0) && (
                <p className="text-sm text-muted-foreground">
                  No categories. Create some first.
                </p>
              )}
            </div>
          </div>
          
          {/* Tags */}
          <div className="space-y-2">
            <Label>Tags</Label>
            <div className="flex flex-wrap gap-2 mb-2">
              {selectedTags.map((tagId) => {
                const tag = tags?.find(t => t.id === tagId);
                return (
                  <Badge
                    key={tagId}
                    variant="secondary"
                    className="cursor-pointer"
                    onClick={() => {
                      if (!canEdit) return;
                      setSelectedTags(prev => prev.filter(id => id !== tagId));
                    }}
                  >
                    {tag?.name || tagId} ×
                  </Badge>
                );
              })}
            </div>
            <div className="flex gap-2">
              <Input
                placeholder="Add tag..."
                value={newTagInput}
                onChange={(e) => setNewTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddTag();
                  }
                }}
                disabled={!canEdit}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={handleAddTag}
                disabled={!canEdit || !newTagInput.trim()}
              >
                Add
              </Button>
            </div>
          </div>
          
        </div>
      ),
    },
    {
      id: "seo",
      label: "SEO",
      collapsed: true,
      content: (
        <div className="space-y-4">
          <div className="space-y-2">
            <Label className="text-sm">SEO Title</Label>
            <Input
              value={meta.seoTitle || ""}
              onChange={(e) => setMeta({ ...meta, seoTitle: e.target.value })}
              placeholder={title}
              disabled={!canEdit}
            />
          </div>
          
          <div className="space-y-2">
            <Label className="text-sm">Meta Description</Label>
            <Textarea
              value={meta.description || ""}
              onChange={(e) => setMeta({ ...meta, description: e.target.value })}
              placeholder={excerpt || "Enter a description for search engines"}
              rows={3}
              disabled={!canEdit}
            />
          </div>

          <div className="space-y-2">
            <Label className="text-sm">Open Graph image URL</Label>
            <Input
              value={meta.ogImage || ""}
              onChange={(e) => setMeta({ ...meta, ogImage: e.target.value })}
              placeholder="https://example.com/social-preview.jpg"
              disabled={!canEdit}
            />
            <p className="text-xs text-muted-foreground">
              Falls back to the featured image if empty.
            </p>
          </div>

          <div className="space-y-2">
            <Label className="text-sm">Canonical URL</Label>
            <Input
              value={meta.canonicalUrl || ""}
              onChange={(e) => setMeta({ ...meta, canonicalUrl: e.target.value })}
              placeholder="Auto — leave empty to use the post URL"
              disabled={!canEdit}
            />
          </div>

          <div className="space-y-2">
            <Label className="text-sm">Keywords</Label>
            <Input
              value={Array.isArray(meta.keywords) ? (meta.keywords as string[]).join(", ") : (meta.keywords as string || "")}
              onChange={(e) =>
                setMeta({
                  ...meta,
                  keywords: e.target.value
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              placeholder="comma, separated, keywords"
              disabled={!canEdit}
            />
          </div>
        </div>
      ),
    },
  ];

  const ask = isWriter && !isNew ? (
    <AskTab
      subject={`the blog post "${title}" (slug ${slug})`}
      intro="Ask FlowPilot about this post. Your question opens in FlowChat, where it reads the post, the site and the editorial plan."
      suggestions={[
        "Is this post ready to publish?",
        "Suggest a sharper title and excerpt",
        "Which earlier posts should it link to?",
      ]}
    />
  ) : undefined;

  const postName = isNew ? "New post" : title || "Untitled";

  return (
    <AdminLayout>
      {/* The top bar: where you are on the left, what you can do on the right. */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
          <Link to="/admin/blog" className="shrink-0 hover:text-foreground">Blog</Link>
          <span aria-hidden="true">/</span>
          {/* The post's name is its menu (RecordTitleMenu), as a contact's is. */}
          <RecordTitleMenu name={postName} label={`${postName} — actions`}>
            <DropdownMenuItem onSelect={() => copy(window.location.href, "Link")}>Copy link</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => panel.show("settings")}>Post settings</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => panel.show("seo")}>SEO</DropdownMenuItem>
            <DropdownMenuSeparator />
            <ReadingTextSize />
          </RecordTitleMenu>
        </nav>
        <div className="flex items-center gap-1">
          {canEdit && (
            <Button variant="ghost" size="sm" onClick={handleSave} disabled={isSaving || !hasChanges}>
              {isSaving ? "Saving..." : "Save"}
            </Button>
          )}
          {!isNew && post && (
            <>
              {post.status === "draft" && reviewEnabled && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleStatusChange("reviewing")}
                  disabled={statusMutation.isPending}
                >
                  Submit for Review
                </Button>
              )}
              
              {post.status === "draft" && !reviewEnabled && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleStatusChange("published")}
                  disabled={statusMutation.isPending}
                >
                  Publish
                </Button>
              )}
              
              {post.status === "reviewing" && canPublish && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleStatusChange("published")}
                  disabled={statusMutation.isPending}
                >
                  Publish
                </Button>
              )}
            </>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 rounded-full px-3">
                <Share className="mr-1.5 h-3.5 w-3.5" /> Share
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => copy(window.location.href, "Link")}>Copy link</DropdownMenuItem>
              {publicUrl && (
                <>
                  <DropdownMenuItem onSelect={() => copy(publicUrl, "Public link")}>Copy public link</DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <a href={publicUrl} target="_blank" rel="noopener noreferrer">View on the site</a>
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
          <Button
            variant="ghost"
            size="sm"
            className={cn(iconBtn, panel.open && "bg-muted text-foreground")}
            onClick={panel.toggle}
            aria-label={panel.open ? "Hide post settings" : "Show post settings"}
            aria-pressed={panel.open}
            title="Details — address, author, categories, tags, SEO, Ask"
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
              value={title}
              onChange={handleTitleChange}
              placeholder="Post title"
              aria-label="Title"
              disabled={!canEdit}
            />
            {/* ONE line: where it stands, who wrote it, where it lives. */}
            <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
              <span>{isNew ? "New" : STATUS_WORDS[post?.status ?? "draft"] ?? post?.status}</span>
              {isFeatured && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Featured</span>
                </>
              )}
              {authorName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>By {authorName}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <button type="button" className="hover:text-foreground" onClick={() => panel.show("settings")}>
                /blog/{slug || "…"}
              </button>
            </p>
          </header>

          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Excerpt</Label>
              <AITextAssistant
                value={excerpt}
                onChange={setExcerpt}
                context={content ? `Blog post titled: ${title}` : undefined}
                actions={['summarize', 'improve']}
                compact
              />
            </div>
            <Textarea
              value={excerpt}
              onChange={(e) => setExcerpt(e.target.value)}
              placeholder="A brief summary of the post (shown in listings)"
              rows={2}
              disabled={!canEdit}
            />
          </section>

          <section className="space-y-2">
            <Label>Featured image</Label>
            <ImagePickerField
              value={featuredImage}
              onChange={setFeaturedImage}
            />
            {featuredImage && (
              <div className="mt-3">
                <Label className="text-sm">Alt Text</Label>
                <Input
                  value={featuredImageAlt}
                  onChange={(e) => setFeaturedImageAlt(e.target.value)}
                  placeholder="Describe the image"
                  className="mt-1"
                  disabled={!canEdit}
                />
              </div>
            )}
          </section>

          <section>
            <BlogContentEditor
              content={content}
              onChange={setContent}
              disabled={!canEdit}
              placeholder="Start writing your article..."
            />
          </section>
          </ReadingColumn>
        </main>

        <SidePanel
          label="Post settings"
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
