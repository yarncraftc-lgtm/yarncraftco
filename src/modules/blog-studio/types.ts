export interface StudioBlogCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  parentId: string | null;
  sortOrder: number;
  isActive: boolean;
  postCount?: number;
}

export interface StudioBlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  coverImage: string | null;
  productId: string | null;
  product: { id: string; title: string; slug: string } | null;
  categoryId: string | null;
  subCategoryId: string | null;
  category: { id: string; name: string; slug: string } | null;
  subCategory: { id: string; name: string; slug: string } | null;
  seoTitle: string | null;
  seoDescription: string | null;
  isPublished: boolean;
  publishedAt: string | null;
  updatedAt: string;
}

export interface StudioProductItem {
  id: string;
  title: string;
  slug: string;
  shortDescription: string;
  priceIDR: number;
  salePriceIDR: number | null;
  image: string;
}

export interface StudioMediaItem {
  id: string;
  url: string;
  label: string;
  source: "upload" | "store";
}

export interface ImportedBlogDraft {
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  seoTitle?: string;
  seoDescription?: string;
  sourceType: "pdf" | "markdown";
  fileName: string;
}
