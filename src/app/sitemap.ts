import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";
import { siteConfig } from "@/config/site";

export const revalidate = 3600;

function parseJsonArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

function extractMarkdownImageUrls(content: string): string[] {
  const urls: string[] = [];
  const mdRegex = /!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let match: RegExpExecArray | null;
  while ((match = mdRegex.exec(content)) !== null) {
    if (match[1]) urls.push(match[1].trim());
  }
  const htmlRegex = /<img[^>]+src=["']([^"']+)["'][^>]*>/gi;
  while ((match = htmlRegex.exec(content)) !== null) {
    if (match[1]) urls.push(match[1].trim());
  }
  return urls;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  try {
    const [products, blogPosts, blogCategories] = await Promise.all([
      prisma.product.findMany({
        where: { isActive: true, deletedAt: null },
        select: { slug: true, updatedAt: true, images: true },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.blogPost.findMany({
        where: { isPublished: true },
        select: { slug: true, updatedAt: true, coverImage: true, content: true },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.blogCategory
        .findMany({
          where: { isActive: true },
          select: { id: true, slug: true, parentId: true, updatedAt: true },
        })
        .catch(() => []),
    ]);

    const catById = new Map(blogCategories.map((c) => [c.id, c]));
    const categoryEntries: MetadataRoute.Sitemap = blogCategories.map((c) => {
      const parent = c.parentId ? catById.get(c.parentId) : null;
      const url = parent
        ? `${siteConfig.url}/blog/category/${parent.slug}/${c.slug}`
        : `${siteConfig.url}/blog/category/${c.slug}`;
      return {
        url,
        lastModified: c.updatedAt,
        changeFrequency: "weekly" as const,
        priority: parent ? 0.8 : 0.85,
      };
    });

    const latestModified = products[0]?.updatedAt ?? new Date();

    const baseEntries: MetadataRoute.Sitemap = [
      {
        url: siteConfig.url,
        lastModified: latestModified,
        changeFrequency: "daily",
        priority: 1,
      },
      {
        url: `${siteConfig.url}/shop`,
        lastModified: latestModified,
        changeFrequency: "daily",
        priority: 0.95,
      },
      {
        url: `${siteConfig.url}/blog`,
        lastModified: blogPosts[0]?.updatedAt ?? latestModified,
        changeFrequency: "weekly",
        priority: 0.8,
      },
      {
        url: `${siteConfig.url}/about`,
        lastModified: latestModified,
        changeFrequency: "monthly",
        priority: 0.6,
      },
      {
        url: `${siteConfig.url}/contact`,
        lastModified: latestModified,
        changeFrequency: "monthly",
        priority: 0.6,
      },
      {
        url: `${siteConfig.url}/privacy-policy`,
        lastModified: latestModified,
        changeFrequency: "monthly",
        priority: 0.5,
      },
      {
        url: `${siteConfig.url}/cookie-policy`,
        lastModified: latestModified,
        changeFrequency: "monthly",
        priority: 0.5,
      },
      {
        url: `${siteConfig.url}/dmca`,
        lastModified: latestModified,
        changeFrequency: "monthly",
        priority: 0.5,
      },
      {
        url: `${siteConfig.url}/terms`,
        lastModified: latestModified,
        changeFrequency: "monthly",
        priority: 0.5,
      },
      {
        url: `${siteConfig.url}/refund-policy`,
        lastModified: latestModified,
        changeFrequency: "monthly",
        priority: 0.5,
      },
      {
        url: `${siteConfig.url}/disclaimer`,
        lastModified: latestModified,
        changeFrequency: "monthly",
        priority: 0.5,
      },
    ];

    const blogEntries: MetadataRoute.Sitemap = blogPosts.map((post) => {
      const rawImages = [
        ...(post.coverImage ? [post.coverImage] : []),
        ...extractMarkdownImageUrls(post.content),
      ];
      const uniqueImages = Array.from(
        new Set(
          rawImages.map((img) => {
            const abs = img.startsWith("http")
              ? img
              : `${siteConfig.url}${img.startsWith("/") ? "" : "/"}${img}`;
            return abs.replace(/^https?:\/\/(?:sewvelvet|yarncraftco)\.com\//i, `${siteConfig.url}/`);
          }),
        ),
      ).slice(0, 10);

      return {
        url: `${siteConfig.url}/blog/${post.slug}`,
        lastModified: post.updatedAt,
        changeFrequency: "weekly",
        priority: 0.85,
        ...(uniqueImages.length > 0 ? { images: uniqueImages } : {}),
      };
    });

    const productEntries: MetadataRoute.Sitemap = products.map((product) => {
      const images = parseJsonArray(product.images)
        .map((img) => (img.startsWith("http") ? img : `${siteConfig.url}${img.startsWith("/") ? "" : "/"}${img}`))
        .slice(0, 5);

      return {
        url: `${siteConfig.url}/products/${product.slug}`,
        lastModified: product.updatedAt,
        changeFrequency: "weekly",
        priority: 0.9,
        ...(images.length > 0 ? { images } : {}),
      };
    });

    // Exclude parameterized /?tag=... query URLs from sitemap so Google only indexes canonical pages
    return [...baseEntries, ...categoryEntries, ...productEntries, ...blogEntries];
  } catch {
    return [
      {
        url: siteConfig.url,
        lastModified: new Date(),
        changeFrequency: "daily",
        priority: 1,
      },
    ];
  }
}
