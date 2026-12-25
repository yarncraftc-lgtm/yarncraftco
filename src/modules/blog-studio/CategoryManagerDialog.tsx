"use client";

import { useMemo, useState } from "react";
import { FolderTree, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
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
import { slugifyTitle } from "./markdown-utils";
import type { StudioBlogCategory } from "./types";

interface CategoryManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: StudioBlogCategory[];
  onCategoriesChange: (next: StudioBlogCategory[]) => void;
}

export function CategoryManagerDialog({
  open,
  onOpenChange,
  categories,
  onCategoriesChange,
}: CategoryManagerDialogProps) {
  const [editing, setEditing] = useState<StudioBlogCategory | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [parentId, setParentId] = useState<string>("");
  const [sortOrder, setSortOrder] = useState("0");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const topCategories = useMemo(
    () =>
      categories
        .filter((c) => !c.parentId)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [categories],
  );

  const childrenByParent = useMemo(() => {
    const map = new Map<string, StudioBlogCategory[]>();
    for (const c of categories) {
      if (!c.parentId) continue;
      const list = map.get(c.parentId) ?? [];
      list.push(c);
      map.set(c.parentId, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    }
    return map;
  }, [categories]);

  const resetForm = (defaultParent = "") => {
    setEditing(null);
    setName("");
    setSlug("");
    setDescription("");
    setParentId(defaultParent);
    setSortOrder("0");
    setIsActive(true);
  };

  const startEdit = (cat: StudioBlogCategory) => {
    setEditing(cat);
    setName(cat.name);
    setSlug(cat.slug);
    setDescription(cat.description);
    setParentId(cat.parentId ?? "");
    setSortOrder(String(cat.sortOrder));
    setIsActive(cat.isActive);
  };

  const refreshFromServer = async () => {
    const res = await fetch("/api/admin/blog/categories");
    if (res.ok) {
      const data = (await res.json()) as StudioBlogCategory[];
      onCategoriesChange(data);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !slug.trim()) {
      toast.error("Name and URL slug are required.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        slug: slug.trim().toLowerCase(),
        description: description.trim(),
        parentId: parentId || null,
        sortOrder: Number.isFinite(Number(sortOrder)) ? Math.max(0, Math.trunc(Number(sortOrder))) : 0,
        isActive,
      };
      const endpoint = editing
        ? `/api/admin/blog/categories/${editing.id}`
        : "/api/admin/blog/categories";
      const method = editing ? "PUT" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error ?? "Could not save category");
      }

      toast.success(editing ? "Category updated" : "Category created");
      await refreshFromServer();
      resetForm();
    } catch (err) {
      toast.error("Save failed", {
        description: err instanceof Error ? err.message : "Something went wrong",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (cat: StudioBlogCategory) => {
    const ok = window.confirm(`Delete "${cat.name}"? Posts in this category will become uncategorized.`);
    if (!ok) return;

    try {
      const res = await fetch(`/api/admin/blog/categories/${cat.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error ?? "Delete failed");
      }
      toast.success("Category deleted");
      await refreshFromServer();
      if (editing?.id === cat.id) resetForm();
    } catch (err) {
      toast.error("Delete failed", {
        description: err instanceof Error ? err.message : "Something went wrong",
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[88dvh] w-[calc(100vw-1.5rem)] max-w-4xl flex-col overflow-hidden rounded-xl border-[#E5E7EB] bg-white p-0">
        <DialogHeader className="border-b border-[#E5E7EB] px-6 py-4">
          <DialogTitle className="flex items-center gap-2 text-base font-semibold text-[#111827]">
            <FolderTree className="h-4 w-4 text-[#D44D7A]" />
            <span>Manage Blog Categories &amp; Sub-Categories</span>
          </DialogTitle>
        </DialogHeader>

        <div className="grid flex-1 gap-6 overflow-y-auto p-6 md:grid-cols-12">
          {/* Category Tree List */}
          <div className="space-y-3 md:col-span-7">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold tracking-wider text-[#6B7280] uppercase">
                Header Category Tree ({topCategories.length})
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 border-[#E5E7EB] text-xs"
                onClick={() => resetForm("")}
              >
                <Plus className="mr-1 h-3.5 w-3.5" />
                New Top Category
              </Button>
            </div>

            {topCategories.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#D1D5DB] p-8 text-center text-xs text-[#6B7280]">
                No categories created yet.
              </div>
            ) : (
              <div className="space-y-3">
                {topCategories.map((cat) => {
                  const children = childrenByParent.get(cat.id) ?? [];
                  return (
                    <div
                      key={cat.id}
                      className="overflow-hidden rounded-lg border border-[#E5E7EB] bg-[#FAFAFA]"
                    >
                      <div className="flex items-center justify-between gap-2 bg-white px-3.5 py-2.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-semibold text-[#111827]">
                              {cat.name}
                            </span>
                            {!cat.isActive && (
                              <span className="rounded bg-[#F3F4F6] px-1.5 py-0.5 text-[10px] font-medium text-[#6B7280]">
                                Hidden
                              </span>
                            )}
                            <span className="rounded-full bg-[#FCE8EF] px-2 py-0.5 text-[10px] font-semibold text-[#8C2449]">
                              {cat.postCount ?? 0} posts
                            </span>
                          </div>
                          <p className="truncate text-[11px] text-[#6B7280]">
                            /blog/category/{cat.slug}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-[11px] text-[#8C2449] hover:bg-[#FCE8EF]"
                            onClick={() => resetForm(cat.id)}
                          >
                            + Sub
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-[#4B5563]"
                            onClick={() => startEdit(cat)}
                            aria-label={`Edit ${cat.name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-[#6B7280] hover:text-red-600"
                            onClick={() => handleDelete(cat)}
                            aria-label={`Delete ${cat.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>

                      {children.length > 0 && (
                        <div className="divide-y divide-[#F0F1F3] border-t border-[#E5E7EB]">
                          {children.map((sub) => (
                            <div
                              key={sub.id}
                              className="flex items-center justify-between gap-2 py-2 pl-6 pr-3.5"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="truncate text-xs font-medium text-[#1F2937]">
                                    {sub.name}
                                  </span>
                                  {!sub.isActive && (
                                    <span className="rounded bg-[#E5E7EB] px-1 py-0.5 text-[9px] text-[#6B7280]">
                                      Hidden
                                    </span>
                                  )}
                                  <span className="text-[10px] text-[#6B7280]">
                                    ({sub.postCount ?? 0})
                                  </span>
                                </div>
                                <p className="truncate text-[10px] text-[#6B7280]">
                                  /{cat.slug}/{sub.slug}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-1">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6 text-[#4B5563]"
                                  onClick={() => startEdit(sub)}
                                  aria-label={`Edit ${sub.name}`}
                                >
                                  <Pencil className="h-3 w-3" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6 text-[#6B7280] hover:text-red-600"
                                  onClick={() => handleDelete(sub)}
                                  aria-label={`Delete ${sub.name}`}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Add / Edit Form */}
          <form
            onSubmit={handleSubmit}
            className="h-fit space-y-4 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4 md:col-span-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#111827]">
                {editing ? `Edit "${editing.name}"` : parentId ? "Add Sub-Category" : "Add Category"}
              </h3>
              {editing && (
                <button
                  type="button"
                  onClick={() => resetForm("")}
                  className="text-xs font-medium text-[#D44D7A] hover:underline"
                >
                  Cancel edit
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cat-parent">Parent Category (optional)</Label>
              <select
                id="cat-parent"
                value={parentId}
                onChange={(e) => setParentId(e.target.value)}
                className="h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-3 text-sm text-[#111827]"
              >
                <option value="">None (Top-Level Header Category)</option>
                {topCategories
                  .filter((c) => c.id !== editing?.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cat-name">Name</Label>
              <Input
                id="cat-name"
                required
                placeholder="e.g. Blankets & Throws"
                value={name}
                onChange={(e) => {
                  const v = e.target.value;
                  setName(v);
                  if (!editing) setSlug(slugifyTitle(v));
                }}
                className="bg-white"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cat-slug">URL Slug</Label>
              <Input
                id="cat-slug"
                required
                placeholder="blankets-throws"
                value={slug}
                onChange={(e) => setSlug(slugifyTitle(e.target.value))}
                className="bg-white"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cat-desc">Description (SEO)</Label>
              <Textarea
                id="cat-desc"
                rows={2}
                placeholder="Shown on the category page header and search snippets."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="bg-white"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="w-24 space-y-1">
                <Label htmlFor="cat-order">Order</Label>
                <Input
                  id="cat-order"
                  type="number"
                  min={0}
                  max={999}
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                  className="bg-white"
                />
              </div>
              <div className="flex items-center gap-2 pt-5">
                <Label htmlFor="cat-active" className="text-xs text-[#4B5563]">
                  Visible in header
                </Label>
                <Switch id="cat-active" checked={isActive} onCheckedChange={setIsActive} />
              </div>
            </div>

            <Button
              type="submit"
              disabled={saving}
              className="w-full bg-[#D44D7A] text-white hover:bg-[#B53762]"
            >
              {saving ? "Saving..." : editing ? "Save Changes" : "Create Category"}
            </Button>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
