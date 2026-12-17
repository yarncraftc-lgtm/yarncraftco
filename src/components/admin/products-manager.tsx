"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, ImagePlus, Plus, Trash2, Upload, X } from "lucide-react";
import type { StorefrontProduct } from "@/lib/serializers";
import { formatIDR } from "@/lib/currency";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";

const productFormSchema = z.object({
  title: z.string().trim().min(1, "Product title is required"),
  slug: z.string().trim().min(3, "URL slug must be at least 3 characters"),
  shortDescription: z.string().trim().min(1, "Short summary is required"),
  description: z.string().trim().min(1, "Full description is required"),
  priceIDR: z.string().trim().min(1, "Price is required"),
  salePriceIDR: z.string().optional(),
  fileKey: z.string().trim().min(1, "Please upload a digital file or enter a file key"),
  fileName: z.string().optional(),
  fileSize: z.number().optional(),
  fileMime: z.string().optional(),
  seoTitle: z.string().optional(),
  seoDescription: z.string().optional(),
  tags: z.string().optional(),
  isActive: z.boolean(),
});

type ProductFormValues = z.infer<typeof productFormSchema>;

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function ProductsManager({ products }: { products: StorefrontProduct[] }) {
  const router = useRouter();
  const [editorMode, setEditorMode] = useState(false);
  const [editingProduct, setEditingProduct] = useState<StorefrontProduct | null>(null);
  const [imageList, setImageList] = useState<string[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [isSubmitting, setSubmitting] = useState(false);
  const [isUploadingFile, setUploadingFile] = useState(false);
  const [isUploadingImage, setUploadingImage] = useState(false);

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: {
      title: "",
      slug: "",
      shortDescription: "",
      description: "",
      priceIDR: "",
      salePriceIDR: "",
      fileKey: "",
      fileName: "",
      seoTitle: "",
      seoDescription: "",
      tags: "",
      isActive: true,
    },
  });

  const openCreate = () => {
    setEditingProduct(null);
    setImageList([]);
    setImageUrlInput("");
    form.reset({
      title: "",
      slug: "",
      shortDescription: "",
      description: "",
      priceIDR: "",
      salePriceIDR: "",
      fileKey: "",
      fileName: "",
      fileSize: undefined,
      fileMime: "",
      seoTitle: "",
      seoDescription: "",
      tags: "",
      isActive: true,
    });
    setEditorMode(true);
  };

  const openEdit = (product: StorefrontProduct) => {
    setEditingProduct(product);
    setImageList(product.images);
    setImageUrlInput("");
    form.reset({
      title: product.title,
      slug: product.slug,
      shortDescription: product.shortDescription,
      description: product.description,
      priceIDR: product.priceIDR.toString(),
      salePriceIDR: product.salePriceIDR ? product.salePriceIDR.toString() : "",
      fileKey: product.fileKey,
      fileName: product.fileName ?? "",
      fileSize: product.fileSize ?? undefined,
      fileMime: product.fileMime ?? "",
      seoTitle: product.seoTitle ?? "",
      seoDescription: product.seoDescription ?? "",
      tags: product.tags.join(", "),
      isActive: product.isActive,
    });
    setEditorMode(true);
  };

  const handleProductImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    setUploadingImage(true);
    try {
      const uploadedUrls = await Promise.all(
        Array.from(files).map(async (file) => {
          const formData = new FormData();
          formData.append("file", file);

          const response = await fetch("/api/admin/media", {
            method: "POST",
            body: formData,
          });
          const data = await response.json().catch(() => ({}));
          if (!response.ok) {
            throw new Error(data.error ?? "Image upload failed");
          }
          return data.url as string;
        }),
      );
      setImageList((prev) => [...prev, ...uploadedUrls]);
      toast.success(uploadedUrls.length > 1 ? `${uploadedUrls.length} images uploaded` : "Image uploaded");
    } catch (error) {
      toast.error("Image upload failed", {
        description: error instanceof Error ? error.message : "Something went wrong",
      });
    } finally {
      setUploadingImage(false);
      event.target.value = "";
    }
  };

  const addImageUrl = () => {
    const trimmed = imageUrlInput.trim();
    if (!trimmed) return;
    setImageList((prev) => (prev.includes(trimmed) ? prev : [...prev, trimmed]));
    setImageUrlInput("");
  };

  const removeImage = (index: number) => {
    setImageList((prev) => prev.filter((_, i) => i !== index));
  };

  const handleDigitalFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploadingFile(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/admin/upload", {
        method: "POST",
        body: formData,
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error ?? "File upload failed");
      }

      form.setValue("fileKey", data.fileKey, { shouldValidate: true });
      form.setValue("fileName", data.fileName);
      form.setValue("fileSize", data.fileSize);
      form.setValue("fileMime", data.fileMime);

      toast.success("Digital file uploaded", {
        description: `${data.fileName} (${Math.max(1, Math.round(data.fileSize / 1024))} KB)`,
      });
    } catch (error) {
      toast.error("File upload failed", {
        description: error instanceof Error ? error.message : "Something went wrong",
      });
    } finally {
      setUploadingFile(false);
      event.target.value = "";
    }
  };

  const onSubmit = form.handleSubmit(async (values) => {
    if (imageList.length === 0) {
      toast.error("Add at least one product image");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: values.title,
        slug: values.slug,
        shortDescription: values.shortDescription,
        description: values.description,
        priceIDR: Number(values.priceIDR),
        salePriceIDR: values.salePriceIDR ? Number(values.salePriceIDR) : null,
        fileKey: values.fileKey,
        fileName: values.fileName || null,
        fileSize: values.fileSize ?? null,
        fileMime: values.fileMime || null,
        seoTitle: values.seoTitle || null,
        seoDescription: values.seoDescription || null,
        tags: values.tags
          ? values.tags
              .split(",")
              .map((tag) => tag.trim())
              .filter(Boolean)
          : [],
        images: imageList,
        isActive: values.isActive,
      };

      const endpoint = editingProduct
        ? `/api/admin/products/${editingProduct.id}`
        : "/api/admin/products";
      const method = editingProduct ? "PUT" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error ?? "Unable to save product");
      }

      toast.success(editingProduct ? "Product updated" : "Product created");
      setEditorMode(false);
      router.refresh();
    } catch (error) {
      toast.error("Could not save product", {
        description: error instanceof Error ? error.message : "Something went wrong",
      });
    } finally {
      setSubmitting(false);
    }
  });

  const handleDelete = async (product: StorefrontProduct) => {
    const confirmed = window.confirm(`Delete "${product.title}"?`);
    if (!confirmed) return;

    try {
      const response = await fetch(`/api/admin/products/${product.id}`, { method: "DELETE" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error ?? "Unable to delete product");
      }
      toast.success("Product deleted");
      router.refresh();
    } catch (error) {
      toast.error("Delete failed", {
        description: error instanceof Error ? error.message : "Something went wrong",
      });
    }
  };

  if (editorMode) {
    return (
      <div className="space-y-8">
        <div className="flex flex-col gap-4 border-b border-[#E5E7EB] pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold tracking-tight text-[#111827] sm:text-2xl">
              {editingProduct ? `Edit: ${editingProduct.title}` : "Create Digital Product"}
            </h1>
            <p className="mt-1 text-sm text-[#6B7280]">
              Add product details, images, USD pricing, and the private downloadable file.
            </p>
          </div>
          <div className="flex w-full items-center gap-3 sm:w-auto">
            <Button
              type="button"
              variant="outline"
              className="flex-1 border-[#E5E7EB] bg-white sm:flex-initial"
              onClick={() => setEditorMode(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="flex-1 bg-[#111827] text-white hover:bg-[#1F2937] sm:flex-initial"
              disabled={isSubmitting}
              onClick={onSubmit}
            >
              {isSubmitting ? "Saving..." : editingProduct ? "Save Changes" : "Publish Product"}
            </Button>
          </div>
        </div>

        <form className="grid gap-8 lg:grid-cols-12" onSubmit={onSubmit} noValidate>
          {/* Main Left Column */}
          <div className="space-y-8 lg:col-span-8">
            <section className="space-y-5 rounded-xl border border-[#E5E7EB] bg-white p-6">
              <h2 className="text-sm font-semibold text-[#111827]">Product Information</h2>

              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="prod-title">Title</Label>
                  <Input
                    id="prod-title"
                    placeholder="e.g. Modern Notion Finance Tracker"
                    {...form.register("title", {
                      onChange: (e) => {
                        if (!editingProduct && !form.getValues("slug")) {
                          form.setValue("slug", slugify(e.target.value));
                        }
                      },
                    })}
                  />
                  {form.formState.errors.title && (
                    <p className="text-xs text-red-600">{form.formState.errors.title.message}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="prod-slug">URL Slug</Label>
                  <Input
                    id="prod-slug"
                    placeholder="modern-notion-finance-tracker"
                    {...form.register("slug")}
                  />
                  {form.formState.errors.slug && (
                    <p className="text-xs text-red-600">{form.formState.errors.slug.message}</p>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="prod-short">Short Summary</Label>
                <Input
                  id="prod-short"
                  placeholder="One-line pitch shown in listings and previews"
                  {...form.register("shortDescription")}
                />
                {form.formState.errors.shortDescription && (
                  <p className="text-xs text-red-600">
                    {form.formState.errors.shortDescription.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="prod-desc">Full Description (Markdown supported)</Label>
                <Textarea
                  id="prod-desc"
                  rows={8}
                  placeholder="Explain what is included, file formats, and how buyers use this digital product."
                  {...form.register("description")}
                />
                {form.formState.errors.description && (
                  <p className="text-xs text-red-600">
                    {form.formState.errors.description.message}
                  </p>
                )}
              </div>
            </section>

            {/* Product Images */}
            <section className="space-y-5 rounded-xl border border-[#E5E7EB] bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-[#111827]">Product Images</h2>
                  <p className="text-xs text-[#6B7280]">
                    Upload images directly or add an image URL. The first image is the primary cover.
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-medium text-[#111827] transition-colors hover:bg-[#F9FAFB]">
                  <ImagePlus className="h-4 w-4 text-[#4B5563]" />
                  <span>{isUploadingImage ? "Uploading..." : "Upload Image"}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    multiple
                    disabled={isUploadingImage}
                    onChange={handleProductImageUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex gap-2">
                <Input
                  placeholder="Or paste image URL (https://...)"
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addImageUrl();
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  className="shrink-0 border-[#E5E7EB]"
                  onClick={addImageUrl}
                >
                  Add URL
                </Button>
              </div>

              {imageList.length > 0 ? (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  {imageList.map((url, idx) => (
                    <div
                      key={`${url}-${idx}`}
                      className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-[#E5E7EB] bg-[#F9FAFB]"
                    >
                      <Image src={url} alt={`Product image ${idx + 1}`} fill className="object-cover" />
                      <button
                        type="button"
                        onClick={() => removeImage(idx)}
                        aria-label="Remove image"
                        className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#111827] shadow-sm hover:bg-[#F3F4F6]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-[#D1D5DB] bg-[#FAFAFA] py-8 text-center text-xs text-[#6B7280]">
                  No images added yet. Upload an image above or paste an image URL.
                </div>
              )}
            </section>

            {/* Digital Download File */}
            <section className="space-y-5 rounded-xl border border-[#E5E7EB] bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-[#111827]">Digital Download File</h2>
                  <p className="text-xs text-[#6B7280]">
                    Stored privately in your cloud database and delivered to buyers immediately after payment.
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#111827] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1F2937]">
                  <Upload className="h-4 w-4" />
                  <span>
                    {isUploadingFile
                      ? "Uploading..."
                      : form.watch("fileKey")
                        ? "Replace File"
                        : "Upload Digital File"}
                  </span>
                  <input
                    type="file"
                    disabled={isUploadingFile}
                    onChange={handleDigitalFileUpload}
                    className="hidden"
                  />
                </label>
              </div>

              {form.watch("fileKey") ? (
                <div className="rounded-lg border border-[#D1FAE5] bg-[#F0FDF4] p-4">
                  <p className="text-xs font-semibold text-[#166534]">
                    Digital file attached and ready for delivery
                  </p>
                  <p className="mt-1 break-all font-mono text-xs text-[#15803D]">
                    {form.watch("fileName") || form.watch("fileKey")}
                    {form.watch("fileSize")
                      ? ` (${Math.max(1, Math.round((form.watch("fileSize") ?? 0) / 1024))} KB)`
                      : ""}
                  </p>
                </div>
              ) : (
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-[#D1D5DB] bg-[#FAFAFA] px-4 py-8 text-center transition-colors hover:border-[#111827]">
                  <Upload className="h-5 w-5 text-[#6B7280]" />
                  <p className="mt-2 text-sm font-medium text-[#111827]">
                    {isUploadingFile ? "Uploading digital file..." : "Click to upload PDF, ZIP, or digital file"}
                  </p>
                  <p className="mt-1 text-xs text-[#6B7280]">
                    PDF, ZIP, EPUB, PNG, SVG, DOCX, and more
                  </p>
                  <input
                    type="file"
                    disabled={isUploadingFile}
                    onChange={handleDigitalFileUpload}
                    className="hidden"
                  />
                </label>
              )}

              <div className="space-y-2">
                <Label htmlFor="prod-fileKey">Stored File Key (auto-filled on upload)</Label>
                <Input
                  id="prod-fileKey"
                  placeholder="products/my-digital-kit.pdf"
                  {...form.register("fileKey")}
                />
                {form.formState.errors.fileKey && (
                  <p className="text-xs text-red-600">{form.formState.errors.fileKey.message}</p>
                )}
              </div>
            </section>
          </div>

          {/* Right Column: Pricing, Organization, SEO */}
          <div className="space-y-8 lg:col-span-4">
            <section className="space-y-5 rounded-xl border border-[#E5E7EB] bg-white p-6">
              <h2 className="text-sm font-semibold text-[#111827]">Pricing & Visibility</h2>

              <div className="space-y-2">
                <Label htmlFor="prod-price">Regular Price (USD $)</Label>
                <Input id="prod-price" type="number" min={1} placeholder="29" {...form.register("priceIDR")} />
                {form.formState.errors.priceIDR && (
                  <p className="text-xs text-red-600">{form.formState.errors.priceIDR.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="prod-sale">Sale Price (USD $, optional)</Label>
                <Input id="prod-sale" type="number" min={1} placeholder="19" {...form.register("salePriceIDR")} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="prod-tags">Category Tags (comma separated)</Label>
                <Input id="prod-tags" placeholder="template, notion, productivity" {...form.register("tags")} />
              </div>

              <div className="flex items-center justify-between border-t border-[#F3F4F6] pt-4">
                <div>
                  <p className="text-sm font-medium text-[#111827]">Published</p>
                  <p className="text-xs text-[#6B7280]">Visible in your public catalog</p>
                </div>
                <Switch
                  checked={form.watch("isActive")}
                  onCheckedChange={(checked) => form.setValue("isActive", checked)}
                />
              </div>
            </section>

            <section className="space-y-5 rounded-xl border border-[#E5E7EB] bg-white p-6">
              <h2 className="text-sm font-semibold text-[#111827]">Search Engine Optimization</h2>

              <div className="space-y-2">
                <Label htmlFor="prod-seo-title">SEO Title</Label>
                <Input
                  id="prod-seo-title"
                  placeholder="Optional custom page title"
                  {...form.register("seoTitle")}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="prod-seo-desc">Meta Description</Label>
                <Textarea
                  id="prod-seo-desc"
                  rows={3}
                  placeholder="Concise search snippet (120–160 characters)"
                  {...form.register("seoDescription")}
                />
              </div>
            </section>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#111827]">Products</h1>
          <p className="mt-1 text-sm text-[#6B7280]">
            Manage your digital catalog, pricing, files, and product articles.
          </p>
        </div>
        <Button
          onClick={openCreate}
          className="inline-flex items-center gap-2 bg-[#111827] text-white hover:bg-[#1F2937]"
        >
          <Plus className="h-4 w-4" />
          <span>New Product</span>
        </Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
        {products.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="text-sm font-medium text-[#111827]">No products yet</p>
            <p className="mt-1 text-xs text-[#6B7280]">
              Create your first digital product to start selling.
            </p>
            <Button
              onClick={openCreate}
              className="mt-4 bg-[#111827] text-white hover:bg-[#1F2937]"
            >
              Create Product
            </Button>
          </div>
        ) : (
          <div className="divide-y divide-[#F3F4F6]">
            {products.map((product) => (
              <div
                key={product.id}
                className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-4">
                  <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-lg border border-[#E5E7EB] bg-[#F9FAFB]">
                    <Image
                      src={product.images[0] ?? "/placeholder.svg"}
                      alt={product.title}
                      fill
                      className="object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      <p className="truncate text-sm font-semibold text-[#111827]">
                        {product.title}
                      </p>
                      <span className="inline-flex items-center gap-1.5 text-xs text-[#6B7280]">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            product.isActive ? "bg-[#15803D]" : "bg-[#9CA3AF]"
                          }`}
                        />
                        {product.isActive ? "Active" : "Draft"}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[#6B7280]">
                      /{product.slug} · {product.viewCount.toLocaleString("en-US")} views
                    </p>
                    <div className="mt-1 flex items-center gap-2 text-xs">
                      <span className="font-semibold text-[#111827]">
                        {formatIDR(product.salePriceIDR ?? product.priceIDR)}
                      </span>
                      {product.salePriceIDR && (
                        <span className="text-[#9CA3AF] line-through">
                          {formatIDR(product.priceIDR)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/admin/blog?productId=${encodeURIComponent(product.id)}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-medium text-[#374151] transition-colors hover:bg-[#F9FAFB]"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Write Blog</span>
                  </Link>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 border-[#E5E7EB] text-xs"
                    onClick={() => openEdit(product)}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 text-xs text-[#6B7280] hover:text-red-600"
                    onClick={() => handleDelete(product)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
