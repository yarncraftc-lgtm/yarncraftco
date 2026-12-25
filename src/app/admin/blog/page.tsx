import { prisma } from "@/lib/prisma";
import { getCachedPublicSettings } from "@/lib/settings-cache";
import {
  BlogStudioEditor,
  type StudioBlogCategory,
  type StudioProductItem,
} from "@/modules/blog-studio";

export const dynamic = "force-dynamic";

export default async function AdminBlogPage({
  searchParams,
}: {
  searchParams: Promise<{ productId?: string }>;
}) {
  const params = await searchParams;

  const [posts, categories, productRecords, settings] = await Promise.all([
    prisma.blogPost.findMany({
      take: 150,
      include: {
        product: { select: { id: true, title: true, slug: true } },
        category: { select: { id: true, name: true, slug: true } },
        subCategory: { select: { id: true, name: true, slug: true } },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.blogCategory.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.product.findMany({
      where: { deletedAt: null },
      orderBy: { title: "asc" },
      select: {
        id: true,
        title: true,
        slug: true,
        shortDescription: true,
        priceIDR: true,
        salePriceIDR: true,
        images: true,
      },
    }),
    getCachedPublicSettings().catch(() => null),
  ]);

  const catPostCounts = new Map<string, number>();
  for (const post of posts) {
    if (post.categoryId) {
      catPostCounts.set(post.categoryId, (catPostCounts.get(post.categoryId) ?? 0) + 1);
    }
    if (post.subCategoryId) {
      catPostCounts.set(post.subCategoryId, (catPostCounts.get(post.subCategoryId) ?? 0) + 1);
    }
  }

  const serializedCategories: StudioBlogCategory[] = categories.map((cat) => ({
    id: cat.id,
    name: cat.name,
    slug: cat.slug,
    description: cat.description,
    parentId: cat.parentId,
    sortOrder: cat.sortOrder,
    isActive: cat.isActive,
    postCount: catPostCounts.get(cat.id) ?? 0,
  }));

  const serializedPosts = posts.map((post) => ({
    id: post.id,
    slug: post.slug,
    title: post.title,
    excerpt: post.excerpt,
    content: post.content,
    coverImage: post.coverImage,
    productId: post.productId,
    product: post.product,
    categoryId: post.categoryId,
    subCategoryId: post.subCategoryId,
    category: post.category,
    subCategory: post.subCategory,
    seoTitle: post.seoTitle,
    seoDescription: post.seoDescription,
    isPublished: post.isPublished,
    publishedAt: post.publishedAt ? post.publishedAt.toISOString() : null,
    updatedAt: post.updatedAt.toISOString(),
  }));

  const studioProducts: StudioProductItem[] = productRecords.map((rec) => {
    let firstImage = "/placeholder.svg";
    try {
      const parsed = JSON.parse(rec.images);
      if (Array.isArray(parsed) && typeof parsed[0] === "string") {
        firstImage = parsed[0];
      }
    } catch {
      // ignore invalid JSON
    }
    return {
      id: rec.id,
      title: rec.title,
      slug: rec.slug,
      shortDescription: rec.shortDescription,
      priceIDR: rec.priceIDR,
      salePriceIDR: rec.salePriceIDR,
      image: firstImage,
    };
  });

  return (
    <BlogStudioEditor
      posts={serializedPosts}
      categories={serializedCategories}
      products={studioProducts}
      initialProductId={params.productId ?? null}
      storeName={settings?.storeName || "YarnCraftCo"}
    />
  );
}
