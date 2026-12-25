"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  FileUp,
  FolderTree,
  ImagePlus,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { formatIDR } from "@/lib/currency";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BlogArticleRenderer } from "./BlogArticleRenderer";
import { BlogStudioErrorBoundary } from "./BlogStudioErrorBoundary";
import { CategoryManagerDialog } from "./CategoryManagerDialog";
import type { TiptapRichEditorHandle } from "./TiptapRichEditor";

const TiptapRichEditor = dynamic(
  () => import("./TiptapRichEditor").then((m) => m.TiptapRichEditor),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-[420px] items-center justify-center bg-[#F7F5F2] text-sm text-[#6B7280]">
        Loading editor...
      </div>
    ),
  },
);
import { ensureHtmlForEditor, estimateReadingStats, slugifyTitle } from "./markdown-utils";
import type {
  ImportedBlogDraft,
  StudioBlogCategory,
  StudioBlogPost,
  StudioMediaItem,
  StudioProductItem,
} from "./types";

interface BlogStudioEditorProps {
  posts: StudioBlogPost[];
  categories?: StudioBlogCategory[];
  products: StudioProductItem[];
  initialProductId: string | null;
  storeName?: string;
}

export function BlogStudioEditor(props: BlogStudioEditorProps) {
  return (
    <BlogStudioErrorBoundary>
      <BlogStudioWorkspace {...props} />
    </BlogStudioErrorBoundary>
  );
}

function BlogStudioWorkspace({
  posts,
  categories: initialCategories = [],
  products,
  initialProductId,
  storeName = "YarnCraftCo",
}: BlogStudioEditorProps) {
  const router = useRouter();
  const richEditorRef = useRef<TiptapRichEditorHandle | null>(null);

  const [categories, setCategories] = useState<StudioBlogCategory[]>(initialCategories);
  const [categoryManagerOpen, setCategoryManagerOpen] = useState(false);
  const [filterCategoryId, setFilterCategoryId] = useState<string>("all");

  const [editorOpen, setEditorOpen] = useState(Boolean(initialProductId));
  const [editingPost, setEditingPost] = useState<StudioBlogPost | null>(null);
  const [paneMode, setPaneMode] = useState<"write" | "split" | "preview" | "seo">("write");

  // Article fields
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [content, setContent] = useState("");
  const [coverImage, setCoverImage] = useState("");
  const [productId, setProductId] = useState(initialProductId ?? "");
  const [categoryId, setCategoryId] = useState("");
  const [subCategoryId, setSubCategoryId] = useState("");
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");
  const [isPublished, setIsPublished] = useState(true);

  const topCategories = useMemo(
    () =>
      categories
        .filter((c) => !c.parentId)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [categories],
  );

  const availableSubCategories = useMemo(
    () =>
      categoryId
        ? categories
            .filter((c) => c.parentId === categoryId)
            .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
        : [],
    [categories, categoryId],
  );

  const filteredPosts = useMemo(() => {
    if (filterCategoryId === "all") return posts;
    if (filterCategoryId === "uncategorized") return posts.filter((p) => !p.categoryId);
    return posts.filter((p) => p.categoryId === filterCategoryId);
  }, [posts, filterCategoryId]);

  const [isSaving, setSaving] = useState(false);
  const [isImportingFile, setImportingFile] = useState(false);
  const [isUploadingImage, setUploadingImage] = useState(false);

  // Dialogs
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkText, setLinkText] = useState("");
  const [linkUrl, setLinkUrl] = useState("");

  const [affiliateDialogOpen, setAffiliateDialogOpen] = useState(false);
  const [affMode, setAffMode] = useState<"card" | "inline">("card");
  const [affTitle, setAffTitle] = useState("");
  const [affUrl, setAffUrl] = useState("");
  const [affButton, setAffButton] = useState("Check Price");
  const [affNote, setAffNote] = useState("");

  const [productPickerOpen, setProductPickerOpen] = useState(false);
  const [productSearch, setProductSearch] = useState("");

  const [imageDialogOpen, setImageDialogOpen] = useState(false);
  const [imageTarget, setImageTarget] = useState<"content" | "cover">("content");
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [imageAltInput, setImageAltInput] = useState("");
  const [mediaItems, setMediaItems] = useState<StudioMediaItem[]>([]);
  const [loadingMedia, setLoadingMedia] = useState(false);

  const productsBySlug = useMemo(() => {
    const map: Record<string, StudioProductItem> = {};
    for (const p of products) {
      map[p.slug] = p;
    }
    return map;
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.shortDescription.toLowerCase().includes(q),
    );
  }, [products, productSearch]);

  const deferredContent = useDeferredValue(content);
  const stats = useMemo(() => estimateReadingStats(deferredContent), [deferredContent]);

  useEffect(() => {
    if (initialProductId) {
      const matched = products.find((p) => p.id === initialProductId);
      if (matched) {
        setProductId(matched.id);
        setEditorOpen(true);
      }
    }
  }, [initialProductId, products]);

  const loadMediaLibrary = async () => {
    setLoadingMedia(true);
    try {
      const res = await fetch("/api/admin/media");
      if (!res.ok) return;
      const data = (await res.json()) as {
        uploaded: StudioMediaItem[];
        storeImages: StudioMediaItem[];
      };
      setMediaItems([...data.uploaded, ...data.storeImages]);
    } finally {
      setLoadingMedia(false);
    }
  };

  const openImageModal = (target: "content" | "cover") => {
    setImageTarget(target);
    setImageUrlInput("");
    setImageAltInput("");
    setImageDialogOpen(true);
    void loadMediaLibrary();
  };

  const openCreate = () => {
    setEditingPost(null);
    setTitle("");
    setSlug("");
    setExcerpt("");
    setContent("");
    setCoverImage("");
    setProductId("");
    setCategoryId("");
    setSubCategoryId("");
    setSeoTitle("");
    setSeoDescription("");
    setIsPublished(true);
    setPaneMode("write");
    setEditorOpen(true);
  };

  const openEdit = (post: StudioBlogPost) => {
    setEditingPost(post);
    setTitle(post.title);
    setSlug(post.slug);
    setExcerpt(post.excerpt);
    setContent(ensureHtmlForEditor(post.content));
    setCoverImage(post.coverImage ?? "");
    setProductId(post.productId ?? "");
    setCategoryId(post.categoryId ?? "");
    setSubCategoryId(post.subCategoryId ?? "");
    setSeoTitle(post.seoTitle ?? "");
    setSeoDescription(post.seoDescription ?? "");
    setIsPublished(post.isPublished);
    setPaneMode("write");
    setEditorOpen(true);
  };

  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setImportingFile(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/admin/blog/import", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json().catch(() => ({}))) as ImportedBlogDraft & { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to import file");
      }

      const htmlBody = ensureHtmlForEditor(data.content);
      setTitle(data.title);
      setSlug(data.slug);
      setExcerpt(data.excerpt);
      setContent(htmlBody);
      richEditorRef.current?.setContent(htmlBody);
      if (data.seoTitle) setSeoTitle(data.seoTitle);
      if (data.seoDescription) setSeoDescription(data.seoDescription);
      setEditorOpen(true);
      setPaneMode("write");

      toast.success(
        `Imported ${data.sourceType.toUpperCase()} file "${data.fileName}" into visual editor.`,
      );
    } catch (error) {
      toast.error("Import failed", {
        description: error instanceof Error ? error.message : "Could not parse file",
      });
    } finally {
      setImportingFile(false);
      event.target.value = "";
    }
  };

  const handleUploadImageFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/admin/media", { method: "POST", body: formData });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error ?? "Image upload failed");
      }

      setImageUrlInput(data.url);
      if (!imageAltInput.trim()) {
        setImageAltInput(file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "));
      }
      void loadMediaLibrary();
      toast.success("Image uploaded — set alt text and insert.");
    } catch (error) {
      toast.error("Image upload failed", {
        description: error instanceof Error ? error.message : "Something went wrong",
      });
    } finally {
      setUploadingImage(false);
      event.target.value = "";
    }
  };

  const handleConfirmInsertImage = (e: React.FormEvent) => {
    e.preventDefault();
    const url = imageUrlInput.trim();
    if (!url) {
      toast.error("Please upload, select, or paste an image URL");
      return;
    }

    if (imageTarget === "cover") {
      setCoverImage(url);
    } else {
      const alt = imageAltInput.trim() || title.trim() || `${storeName} pattern photo`;
      richEditorRef.current?.insertImage(url, alt);
    }
    setImageDialogOpen(false);
  };

  const handleInsertStandardLink = (e: React.FormEvent) => {
    e.preventDefault();
    const text = linkText.trim();
    const raw = linkUrl.trim();
    if (!text || !raw) {
      toast.error("Please enter both link text and destination URL");
      return;
    }
    const safeUrl =
      raw.startsWith("http://") || raw.startsWith("https://") || raw.startsWith("/")
        ? raw
        : `https://${raw}`;
    richEditorRef.current?.insertLink(text, safeUrl, false);
    setLinkText("");
    setLinkUrl("");
    setLinkDialogOpen(false);
  };

  const handleInsertAffiliate = (e: React.FormEvent) => {
    e.preventDefault();
    const label = affTitle.trim();
    const raw = affUrl.trim();
    if (!label || !raw) {
      toast.error("Please enter a title/anchor text and affiliate URL");
      return;
    }
    const safeUrl = raw.startsWith("http://") || raw.startsWith("https://") ? raw : `https://${raw}`;

    if (affMode === "inline") {
      richEditorRef.current?.insertLink(label, safeUrl, true);
    } else {
      const btn = affButton.trim() || "Check Price";
      const cleanNote = affNote.trim().replace(/[|\]]/g, "");
      const cleanLabel = label.replace(/[|\]]/g, "");
      const shortcode = cleanNote
        ? `[[affiliate:${cleanLabel}|${safeUrl}|${btn}|${cleanNote}]]`
        : `[[affiliate:${cleanLabel}|${safeUrl}|${btn}]]`;
      richEditorRef.current?.insertHtml(`<p>${shortcode}</p>`);
    }

    setAffTitle("");
    setAffUrl("");
    setAffButton("Check Price");
    setAffNote("");
    setAffiliateDialogOpen(false);
  };

  const handleEmbedStoreProduct = (product: StudioProductItem) => {
    richEditorRef.current?.insertHtml(`<p>[[product:${product.slug}]]</p>`);
    if (!productId) {
      setProductId(product.id);
    }
    setProductPickerOpen(false);
    toast.success(`Embedded "${product.title}" inside article`);
  };

  const handleSave = async () => {
    if (!title.trim() || !slug.trim() || content.trim().length < 10) {
      toast.error("Title, URL slug, and at least 10 characters of content are required.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        slug: slug.trim().toLowerCase(),
        excerpt: excerpt.trim(),
        content: content.trim(),
        coverImage: coverImage.trim() || null,
        productId: productId || null,
        categoryId: categoryId || null,
        subCategoryId: subCategoryId || null,
        seoTitle: seoTitle.trim() || null,
        seoDescription: seoDescription.trim() || null,
        isPublished,
      };

      const endpoint = editingPost ? `/api/admin/blog/${editingPost.id}` : "/api/admin/blog";
      const method = editingPost ? "PUT" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to save article");
      }

      toast.success(editingPost ? "Article updated" : "Article published");
      setEditorOpen(false);
      router.refresh();
    } catch (error) {
      toast.error("Could not save article", {
        description: error instanceof Error ? error.message : "Something went wrong",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (post: StudioBlogPost) => {
    const confirmed = window.confirm(`Delete article "${post.title}"?`);
    if (!confirmed) return;

    try {
      const res = await fetch(`/api/admin/blog/${post.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Delete failed");
      }
      toast.success("Article deleted");
      router.refresh();
    } catch (error) {
      toast.error("Delete failed", {
        description: error instanceof Error ? error.message : "Something went wrong",
      });
    }
  };

  if (editorOpen) {
    const seoTitleCount = (seoTitle || title).length;
    const seoDescCount = (seoDescription || excerpt).length;

    return (
      <div className="space-y-6">
        {/* Top Studio Bar */}
        <div className="flex flex-col gap-4 border-b border-[#E5E7EB] pb-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold tracking-tight text-[#111827] sm:text-2xl">
              {editingPost ? "Edit Blog Article" : "Blog Studio Editor"}
            </h1>
            <p className="mt-0.5 text-xs text-[#6B7280]">
              {stats.words} words · ~{stats.minutes} min read · Supports PDF/MD import, affiliate links, store products &amp; SEO images
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-medium text-[#111827] transition-colors hover:bg-[#F9FAFB]">
              <FileUp className="h-3.5 w-3.5 text-[#4B5563]" />
              <span>{isImportingFile ? "Importing..." : "Import PDF / MD"}</span>
              <input
                type="file"
                accept=".pdf,.md,.markdown,.txt,application/pdf,text/markdown,text/plain"
                disabled={isImportingFile}
                onChange={handleImportFile}
                className="hidden"
              />
            </label>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 border-[#E5E7EB] bg-white text-xs"
              onClick={() => setEditorOpen(false)}
            >
              Cancel
            </Button>

            <Button
              type="button"
              size="sm"
              className="h-9 bg-[#111827] px-4 text-xs text-white hover:bg-[#1F2937]"
              disabled={isSaving}
              onClick={handleSave}
            >
              {isSaving ? "Saving..." : isPublished ? "Publish Article" : "Save Draft"}
            </Button>
          </div>
        </div>

        {/* Mode Switcher (Mobile: Write / Preview / SEO & Settings; Desktop: Write / Split / Preview) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border border-[#E5E7EB] bg-white p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => setPaneMode("write")}
              className={`rounded-md px-3 py-1.5 ${
                paneMode === "write" ? "bg-[#111827] text-white" : "text-[#4B5563]"
              }`}
            >
              Write
            </button>
            <button
              type="button"
              onClick={() => setPaneMode("split")}
              className={`hidden rounded-md px-3 py-1.5 lg:inline-block ${
                paneMode === "split" ? "bg-[#111827] text-white" : "text-[#4B5563]"
              }`}
            >
              Split View
            </button>
            <button
              type="button"
              onClick={() => setPaneMode("preview")}
              className={`rounded-md px-3 py-1.5 ${
                paneMode === "preview" ? "bg-[#111827] text-white" : "text-[#4B5563]"
              }`}
            >
              Preview
            </button>
            <button
              type="button"
              onClick={() => setPaneMode("seo")}
              className={`rounded-md px-3 py-1.5 lg:hidden ${
                paneMode === "seo" ? "bg-[#111827] text-white" : "text-[#4B5563]"
              }`}
            >
              SEO &amp; Settings
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs text-[#4B5563]">
            <span>Publish live</span>
            <Switch checked={isPublished} onCheckedChange={setIsPublished} />
          </div>
        </div>

        {/* Main Studio Grid */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left / Main Editor Area */}
          <div
            className={`min-w-0 space-y-5 ${
              paneMode === "seo" ? "hidden lg:block" : ""
            } ${paneMode === "split" ? "lg:col-span-12" : "lg:col-span-8"}`}
          >
            {/* Title, Slug, Excerpt */}
            <section className="space-y-4 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="studio-title">Article Title</Label>
                  <Input
                    id="studio-title"
                    placeholder="e.g. Free Sea Turtle Amigurumi Crochet Pattern"
                    value={title}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTitle(val);
                      if (!editingPost) {
                        setSlug(slugifyTitle(val));
                      }
                    }}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="studio-slug">URL Slug (/blog/...)</Label>
                  <Input
                    id="studio-slug"
                    placeholder="free-sea-turtle-crochet-pattern"
                    value={slug}
                    onChange={(e) => setSlug(slugifyTitle(e.target.value))}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="studio-excerpt">Short Excerpt</Label>
                <Textarea
                  id="studio-excerpt"
                  rows={2}
                  placeholder="Concise summary displayed on /blog and social previews."
                  value={excerpt}
                  onChange={(e) => setExcerpt(e.target.value)}
                />
              </div>
            </section>

            {/* Pre-Built Tiptap WYSIWYG Editor & Live Preview */}
            <section className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
              <div className={paneMode === "split" ? "grid divide-x divide-[#E5E7EB] lg:grid-cols-2" : ""}>
                {(paneMode === "write" || paneMode === "split") && (
                  <TiptapRichEditor
                    key={editingPost?.id ?? "new-article"}
                    ref={richEditorRef}
                    value={content}
                    onChange={setContent}
                    onOpenLinkDialog={() => setLinkDialogOpen(true)}
                    onOpenAffiliateDialog={() => setAffiliateDialogOpen(true)}
                    onOpenProductPicker={() => setProductPickerOpen(true)}
                    onOpenImageDialog={() => openImageModal("content")}
                  />
                )}

                {(paneMode === "preview" || paneMode === "split") && (
                  <div className="min-h-[420px] overflow-y-auto bg-white p-4 sm:p-6">
                    {title && (
                      <h2 className="mb-4 font-serif text-2xl font-semibold text-[#111827]">
                        {title}
                      </h2>
                    )}
                    <BlogArticleRenderer
                      content={deferredContent}
                      articleTitle={title || "Untitled Article"}
                      storeName={storeName}
                      productsBySlug={productsBySlug}
                    />
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Right Sidebar: SEO, Cover Image, Linked Store Product */}
          <div
            className={`min-w-0 space-y-5 ${
              paneMode === "seo"
                ? "block lg:col-span-4"
                : paneMode === "split"
                  ? "lg:col-span-12 lg:grid lg:grid-cols-3 lg:gap-5 lg:space-y-0"
                  : "hidden lg:col-span-4 lg:block"
            }`}
          >
            {/* Cover Image */}
            <section className="space-y-3 rounded-xl border border-[#E5E7EB] bg-white p-5">
              <h2 className="text-sm font-semibold text-[#111827]">Cover Image</h2>
              {coverImage ? (
                <div className="relative aspect-[16/9] overflow-hidden rounded-lg border border-[#E5E7EB] bg-[#F9FAFB]">
                  <Image src={coverImage} alt="Article cover" fill className="object-cover" />
                  <button
                    type="button"
                    onClick={() => setCoverImage("")}
                    aria-label="Remove cover"
                    className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#111827] shadow-sm"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-[#D1D5DB] bg-[#FAFAFA] py-6 text-center text-xs text-[#6B7280]">
                  No cover image set
                </div>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full border-[#E5E7EB] text-xs"
                onClick={() => openImageModal("cover")}
              >
                Choose or Upload Cover Image
              </Button>
            </section>

            {/* Blog Category & Sub-Category */}
            <section className="space-y-3 rounded-xl border border-[#E5E7EB] bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#111827]">Category &amp; Sub-Category</h2>
                <button
                  type="button"
                  onClick={() => setCategoryManagerOpen(true)}
                  className="text-xs font-medium text-[#D44D7A] hover:underline"
                >
                  Manage
                </button>
              </div>
              <div className="space-y-2.5">
                <div className="space-y-1">
                  <Label htmlFor="studio-category" className="text-xs text-[#4B5563]">
                    Main Category
                  </Label>
                  <select
                    id="studio-category"
                    value={categoryId}
                    onChange={(e) => {
                      setCategoryId(e.target.value);
                      setSubCategoryId("");
                    }}
                    className="h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm text-[#111827]"
                  >
                    <option value="">Uncategorized</option>
                    {topCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="studio-subcategory" className="text-xs text-[#4B5563]">
                    Sub-Category
                  </Label>
                  <select
                    id="studio-subcategory"
                    value={subCategoryId}
                    disabled={!categoryId || availableSubCategories.length === 0}
                    onChange={(e) => setSubCategoryId(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm text-[#111827] disabled:bg-[#F9FAFB] disabled:text-[#9CA3AF]"
                  >
                    <option value="">
                      {!categoryId
                        ? "Select a main category first"
                        : availableSubCategories.length === 0
                          ? "No sub-categories yet"
                          : "None (main category only)"}
                    </option>
                    {availableSubCategories.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </section>

            {/* Primary Featured Store Product */}
            <section className="space-y-3 rounded-xl border border-[#E5E7EB] bg-white p-5">
              <h2 className="text-sm font-semibold text-[#111827]">Featured Store Product</h2>
              <select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm text-[#111827]"
              >
                <option value="">None (standalone article)</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({formatIDR(p.salePriceIDR ?? p.priceIDR)})
                  </option>
                ))}
              </select>
              <p className="text-xs text-[#6B7280]">
                Shown at the bottom of the blog post. Use <strong>Store Product</strong> in the toolbar to embed product cards anywhere inside the article.
              </p>
            </section>

            {/* SEO Title, Meta Description & Google SERP Preview */}
            <section className="space-y-4 rounded-xl border border-[#E5E7EB] bg-white p-5">
              <h2 className="text-sm font-semibold text-[#111827]">SEO &amp; Google Preview</h2>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="studio-seo-title">SEO Title</Label>
                  <span className="text-[11px] text-[#6B7280]">{seoTitleCount}/60</span>
                </div>
                <Input
                  id="studio-seo-title"
                  placeholder={title || "Custom search title"}
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="studio-seo-desc">Meta Description</Label>
                  <span className="text-[11px] text-[#6B7280]">{seoDescCount}/160</span>
                </div>
                <Textarea
                  id="studio-seo-desc"
                  rows={3}
                  placeholder={excerpt || "Compelling Google search description..."}
                  value={seoDescription}
                  onChange={(e) => setSeoDescription(e.target.value)}
                />
              </div>

              {/* Live SERP Preview */}
              <div className="rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] p-3.5 text-left">
                <p className="truncate text-[11px] text-[#4B5563]">
                  yarncraftco.com › blog › {slug || "your-slug"}
                </p>
                <p className="mt-0.5 line-clamp-1 text-sm font-medium text-[#1A0DAB]">
                  {seoTitle || title || "Your Article Title"} | {storeName}
                </p>
                <p className="mt-0.5 line-clamp-2 text-xs text-[#4D5156]">
                  {seoDescription ||
                    excerpt ||
                    "Your meta description will appear here in Google search results."}
                </p>
              </div>
            </section>
          </div>
        </div>

        {/* Standard Link Dialog */}
        <Dialog open={linkDialogOpen} onOpenChange={setLinkDialogOpen}>
          <DialogContent className="w-[calc(100vw-1.5rem)] max-w-md rounded-xl border-[#E5E7EB] bg-white p-5">
            <DialogHeader>
              <DialogTitle className="text-base font-semibold text-[#111827]">
                Insert Link
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleInsertStandardLink} className="mt-2 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="std-link-text">Anchor Text</Label>
                <Input
                  id="std-link-text"
                  placeholder="e.g. See our crochet stitch guide"
                  value={linkText}
                  onChange={(e) => setLinkText(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="std-link-url">URL</Label>
                <Input
                  id="std-link-url"
                  placeholder="https://..."
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setLinkDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" className="bg-[#111827] text-white">
                  Insert Link
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        {/* Affiliate Link / Card Dialog */}
        <Dialog open={affiliateDialogOpen} onOpenChange={setAffiliateDialogOpen}>
          <DialogContent className="w-[calc(100vw-1.5rem)] max-w-md rounded-xl border-[#E5E7EB] bg-white p-5">
            <DialogHeader>
              <DialogTitle className="text-base font-semibold text-[#111827]">
                Embed Affiliate Link
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleInsertAffiliate} className="mt-2 space-y-4">
              <div className="grid grid-cols-2 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-1 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setAffMode("card")}
                  className={`rounded-md py-1.5 ${
                    affMode === "card" ? "bg-[#111827] text-white" : "text-[#4B5563]"
                  }`}
                >
                  Affiliate CTA Card
                </button>
                <button
                  type="button"
                  onClick={() => setAffMode("inline")}
                  className={`rounded-md py-1.5 ${
                    affMode === "inline" ? "bg-[#111827] text-white" : "text-[#4B5563]"
                  }`}
                >
                  Inline Sponsored Link
                </button>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="aff-title">
                  {affMode === "card" ? "Product / Supply Name" : "Link Anchor Text"}
                </Label>
                <Input
                  id="aff-title"
                  placeholder="e.g. Clover Amour 3.5mm Crochet Hook"
                  value={affTitle}
                  onChange={(e) => setAffTitle(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="aff-url">Affiliate URL (Amazon, Etsy, etc.)</Label>
                <Input
                  id="aff-url"
                  placeholder="https://amzn.to/..."
                  value={affUrl}
                  onChange={(e) => setAffUrl(e.target.value)}
                />
              </div>

              {affMode === "card" && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="aff-btn">Button Label</Label>
                    <Input
                      id="aff-btn"
                      placeholder="Check Price on Amazon"
                      value={affButton}
                      onChange={(e) => setAffButton(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="aff-note">Short Note (optional)</Label>
                    <Input
                      id="aff-note"
                      placeholder="Best hook for plush velvet yarn"
                      value={affNote}
                      onChange={(e) => setAffNote(e.target.value)}
                    />
                  </div>
                </>
              )}

              <p className="text-[11px] text-[#6B7280]">
                Automatically renders with <code>rel=&quot;sponsored noopener noreferrer&quot;</code> for Google SEO &amp; AdSense compliance.
              </p>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAffiliateDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" className="bg-[#111827] text-white">
                  Insert Affiliate
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        {/* Store Product Importer Dialog */}
        <Dialog open={productPickerOpen} onOpenChange={setProductPickerOpen}>
          <DialogContent className="flex max-h-[85dvh] w-[calc(100vw-1.5rem)] max-w-lg flex-col overflow-hidden rounded-xl border-[#E5E7EB] bg-white p-5">
            <DialogHeader>
              <DialogTitle className="text-base font-semibold text-[#111827]">
                Embed Store Product in Article
              </DialogTitle>
            </DialogHeader>
            <div className="relative mt-2">
              <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-[#6B7280]" />
              <Input
                placeholder="Search your store products..."
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
              {filteredProducts.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#6B7280]">No products found.</p>
              ) : (
                filteredProducts.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => handleEmbedStoreProduct(product)}
                    className="flex w-full items-center gap-3 rounded-lg border border-[#E5E7EB] bg-white p-3 text-left transition-colors hover:border-[#111827] hover:bg-[#FAFAFA]"
                  >
                    <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded-md border border-[#E5E7EB] bg-[#F9FAFB]">
                      <Image src={product.image} alt={product.title} fill className="object-cover" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[#111827]">{product.title}</p>
                      <p className="text-xs text-[#6B7280]">
                        {formatIDR(product.salePriceIDR ?? product.priceIDR)} · /{product.slug}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-[#111827]">Insert</span>
                  </button>
                ))
              )}
            </div>
          </DialogContent>
        </Dialog>

        {/* Image + SEO Alt Text Dialog */}
        <Dialog open={imageDialogOpen} onOpenChange={setImageDialogOpen}>
          <DialogContent className="flex max-h-[88dvh] w-[calc(100vw-1.5rem)] max-w-2xl flex-col overflow-hidden rounded-xl border-[#E5E7EB] bg-white p-5">
            <DialogHeader>
              <DialogTitle className="text-base font-semibold text-[#111827]">
                {imageTarget === "cover" ? "Select Cover Image" : "Insert SEO Image with Alt Text"}
              </DialogTitle>
            </DialogHeader>

            <form onSubmit={handleConfirmInsertImage} className="mt-2 space-y-3 border-b border-[#EAEAEA] pb-4">
              <div className="flex flex-wrap gap-2">
                <Input
                  placeholder="Selected or pasted image URL"
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                  className="min-w-0 flex-1"
                />
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-medium text-[#111827] hover:bg-[#F9FAFB]">
                  <ImagePlus className="h-4 w-4" />
                  <span>{isUploadingImage ? "Uploading..." : "Upload New"}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    disabled={isUploadingImage}
                    onChange={handleUploadImageFile}
                    className="hidden"
                  />
                </label>
              </div>

              {imageTarget === "content" && (
                <div className="space-y-1">
                  <Label htmlFor="img-alt-seo">Image Alt Text &amp; Caption (Important for Google Images SEO)</Label>
                  <Input
                    id="img-alt-seo"
                    placeholder="e.g. Finished handmade plush sea turtle crochet amigurumi toy"
                    value={imageAltInput}
                    onChange={(e) => setImageAltInput(e.target.value)}
                  />
                </div>
              )}

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setImageDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" className="bg-[#111827] text-white">
                  {imageTarget === "cover" ? "Set Cover Image" : "Insert Image"}
                </Button>
              </div>
            </form>

            <div className="mt-3 flex-1 overflow-y-auto">
              <p className="mb-2 text-xs font-medium text-[#6B7280]">
                Or pick an image from your store library:
              </p>
              {loadingMedia ? (
                <p className="py-8 text-center text-xs text-[#6B7280]">Loading images...</p>
              ) : mediaItems.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#6B7280]">No library images yet.</p>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {mediaItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setImageUrlInput(item.url);
                        if (!imageAltInput.trim()) setImageAltInput(item.label);
                      }}
                      className={`overflow-hidden rounded-lg border text-left transition-colors ${
                        imageUrlInput === item.url
                          ? "border-[#111827] ring-1 ring-[#111827]"
                          : "border-[#E5E7EB] hover:border-[#9CA3AF]"
                      }`}
                    >
                      <div className="relative aspect-[4/3] w-full bg-[#F9FAFB]">
                        <Image src={item.url} alt={item.label} fill className="object-cover" />
                      </div>
                      <p className="truncate p-2 text-[11px] font-medium text-[#111827]">
                        {item.label}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>
        <CategoryManagerDialog
          open={categoryManagerOpen}
          onOpenChange={setCategoryManagerOpen}
          categories={categories}
          onCategoriesChange={(next) => {
            setCategories(next);
            router.refresh();
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#111827] sm:text-2xl">
            Blog Studio
          </h1>
          <p className="mt-1 text-sm text-[#6B7280]">
            Write SEO articles, organize categories &amp; sub-categories, import PDF/MD files, and embed store products.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setCategoryManagerOpen(true)}
            className="inline-flex flex-1 items-center justify-center gap-2 border-[#E5E7EB] bg-white text-xs text-[#111827] hover:bg-[#F9FAFB] sm:flex-initial"
          >
            <FolderTree className="h-4 w-4 text-[#D44D7A]" />
            <span>Manage Categories</span>
          </Button>
          <label className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-medium text-[#111827] transition-colors hover:bg-[#F9FAFB] sm:flex-initial">
            <FileUp className="h-4 w-4 text-[#4B5563]" />
            <span>{isImportingFile ? "Importing..." : "Import PDF / MD"}</span>
            <input
              type="file"
              accept=".pdf,.md,.markdown,.txt,application/pdf,text/markdown,text/plain"
              disabled={isImportingFile}
              onChange={handleImportFile}
              className="hidden"
            />
          </label>
          <Button
            onClick={openCreate}
            className="inline-flex flex-1 items-center justify-center gap-2 bg-[#111827] text-xs text-white hover:bg-[#1F2937] sm:flex-initial"
          >
            <Plus className="h-4 w-4" />
            <span>New Article</span>
          </Button>
        </div>
      </div>

      {/* Category Filter Strip */}
      {topCategories.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFilterCategoryId("all")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              filterCategoryId === "all"
                ? "bg-[#D44D7A] text-white"
                : "border border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#FFF5F8]"
            }`}
          >
            All ({posts.length})
          </button>
          {topCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setFilterCategoryId(cat.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                filterCategoryId === cat.id
                  ? "bg-[#D44D7A] text-white"
                  : "border border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#FFF5F8]"
              }`}
            >
              {cat.name} ({posts.filter((p) => p.categoryId === cat.id).length})
            </button>
          ))}
          <button
            type="button"
            onClick={() => setFilterCategoryId("uncategorized")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              filterCategoryId === "uncategorized"
                ? "bg-[#111827] text-white"
                : "border border-[#E5E7EB] bg-white text-[#6B7280] hover:bg-[#F9FAFB]"
            }`}
          >
            Uncategorized ({posts.filter((p) => !p.categoryId).length})
          </button>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
        {filteredPosts.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="text-sm font-medium text-[#111827]">No blog articles in this view</p>
            <p className="mt-1 text-xs text-[#6B7280]">
              Write a new article or import a PDF / Markdown file to get started.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button onClick={openCreate} className="bg-[#111827] text-white hover:bg-[#1F2937]">
                Write First Article
              </Button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[#F3F4F6]">
            {filteredPosts.map((post) => (
              <div
                key={post.id}
                className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  {post.coverImage && (
                    <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-md border border-[#E5E7EB] bg-[#F9FAFB]">
                      <Image src={post.coverImage} alt={post.title} fill className="object-cover" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-[#111827]">{post.title}</p>
                      <span className="inline-flex items-center gap-1.5 text-xs text-[#6B7280]">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            post.isPublished ? "bg-[#15803D]" : "bg-[#9CA3AF]"
                          }`}
                        />
                        {post.isPublished ? "Published" : "Draft"}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[#6B7280]">
                      {post.category && (
                        <span className="rounded-full bg-[#FCE8EF] px-2 py-0.5 text-[10px] font-semibold text-[#8C2449]">
                          {post.category.name}
                          {post.subCategory ? ` › ${post.subCategory.name}` : ""}
                        </span>
                      )}
                      <span className="truncate">
                        /blog/{post.slug}
                        {post.product ? ` · Featured: ${post.product.title}` : ""}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {post.isPublished && (
                    <Link
                      href={`/blog/${post.slug}`}
                      className="inline-flex h-8 items-center rounded-md border border-[#E5E7EB] bg-white px-3 text-xs font-medium text-[#374151] hover:bg-[#F9FAFB]"
                    >
                      View
                    </Link>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 border-[#E5E7EB] text-xs"
                    onClick={() => openEdit(post)}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 text-xs text-[#6B7280] hover:text-red-600"
                    onClick={() => handleDelete(post)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <CategoryManagerDialog
        open={categoryManagerOpen}
        onOpenChange={setCategoryManagerOpen}
        categories={categories}
        onCategoriesChange={(next) => {
          setCategories(next);
          router.refresh();
        }}
      />
    </div>
  );
}
