import { cache } from "react";
import { unstable_cache, revalidatePath, revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";

export const BLOG_CATEGORIES_CACHE_TAG = "blog-categories";

export interface PublicBlogSubCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
  postCount: number;
}

export interface PublicBlogCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
  postCount: number;
  children: PublicBlogSubCategory[];
}

const fetchCategoryTree = unstable_cache(
  async (): Promise<PublicBlogCategory[]> => {
    try {
      const [categories, publishedPosts] = await Promise.all([
        prisma.blogCategory.findMany({
          where: { isActive: true },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          select: {
            id: true,
            name: true,
            slug: true,
            description: true,
            parentId: true,
            sortOrder: true,
          },
        }),
        prisma.blogPost.findMany({
          where: { isPublished: true },
          select: { categoryId: true, subCategoryId: true },
        }),
      ]);

      // Application-layer post counting (zero DB-side aggregation quirks)
      const parentCounts = new Map<string, number>();
      const subCounts = new Map<string, number>();

      for (const post of publishedPosts) {
        if (post.categoryId) {
          parentCounts.set(post.categoryId, (parentCounts.get(post.categoryId) ?? 0) + 1);
        }
        if (post.subCategoryId) {
          subCounts.set(post.subCategoryId, (subCounts.get(post.subCategoryId) ?? 0) + 1);
        }
      }

      const parents = categories.filter((c) => !c.parentId);
      const childrenByParent = new Map<string, PublicBlogSubCategory[]>();

      for (const c of categories) {
        if (!c.parentId) continue;
        const list = childrenByParent.get(c.parentId) ?? [];
        list.push({
          id: c.id,
          name: c.name,
          slug: c.slug,
          description: c.description,
          sortOrder: c.sortOrder,
          postCount: subCounts.get(c.id) ?? 0,
        });
        childrenByParent.set(c.parentId, list);
      }

      return parents.map((p) => {
        const children = (childrenByParent.get(p.id) ?? []).sort(
          (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
        );
        return {
          id: p.id,
          name: p.name,
          slug: p.slug,
          description: p.description,
          sortOrder: p.sortOrder,
          postCount: parentCounts.get(p.id) ?? 0,
          children,
        };
      });
    } catch {
      return [];
    }
  },
  ["public-blog-category-tree"],
  { revalidate: 60, tags: [BLOG_CATEGORIES_CACHE_TAG] },
);

export const getCachedBlogCategoryTree = cache(async () => {
  return fetchCategoryTree();
});

export function revalidateBlogCategoryPaths() {
  revalidateTag(BLOG_CATEGORIES_CACHE_TAG);
  revalidatePath("/");
  revalidatePath("/blog");
  revalidatePath("/sitemap.xml");
  revalidatePath("/llms.txt");
  revalidatePath("/llms-full.txt");
  revalidatePath("/feed.xml");
  revalidatePath("/admin/blog");
}
