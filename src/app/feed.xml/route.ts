import { prisma } from "@/lib/prisma";
import { siteConfig } from "@/config/site";

export const dynamic = "force-dynamic";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toAbsoluteUrl(src: string | null | undefined): string | null {
  if (!src) return null;
  if (src.startsWith("http://") || src.startsWith("https://")) return src;
  return `${siteConfig.url}${src.startsWith("/") ? "" : "/"}${src}`;
}

export async function GET() {
  const [posts, products] = await Promise.all([
    prisma.blogPost
      .findMany({
        where: { isPublished: true },
        orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
        take: 30,
        select: {
          slug: true,
          title: true,
          excerpt: true,
          coverImage: true,
          publishedAt: true,
          createdAt: true,
        },
      })
      .catch(() => []),
    prisma.product
      .findMany({
        where: { isActive: true, deletedAt: null },
        orderBy: { createdAt: "desc" },
        take: 30,
        select: {
          slug: true,
          title: true,
          shortDescription: true,
          images: true,
          createdAt: true,
        },
      })
      .catch(() => []),
  ]);

  type FeedEntry = {
    title: string;
    link: string;
    description: string;
    pubDate: Date;
    imageUrl: string | null;
    category: string;
  };

  const entries: FeedEntry[] = [
    ...posts.map((post) => ({
      title: post.title,
      link: `${siteConfig.url}/blog/${post.slug}`,
      description: post.excerpt || `Free crochet & craft guide on ${siteConfig.name}.`,
      pubDate: post.publishedAt ?? post.createdAt,
      imageUrl: toAbsoluteUrl(post.coverImage),
      category: "Free Patterns & Guides",
    })),
    ...products.map((product) => {
      let firstImg: string | null = null;
      try {
        const parsed = JSON.parse(product.images);
        if (Array.isArray(parsed) && typeof parsed[0] === "string") {
          firstImg = toAbsoluteUrl(parsed[0]);
        }
      } catch {
        firstImg = null;
      }
      return {
        title: product.title,
        link: `${siteConfig.url}/products/${product.slug}`,
        description: product.shortDescription,
        pubDate: product.createdAt,
        imageUrl: firstImg,
        category: "Digital PDF Patterns",
      };
    }),
  ]
    .sort((a, b) => b.pubDate.getTime() - a.pubDate.getTime())
    .slice(0, 50);

  const xmlItems = entries
    .map(
      (entry) => `    <item>
      <title>${escapeXml(entry.title)}</title>
      <link>${escapeXml(entry.link)}</link>
      <guid isPermaLink="true">${escapeXml(entry.link)}</guid>
      <description>${escapeXml(entry.description)}</description>
      <category>${escapeXml(entry.category)}</category>
      <pubDate>${entry.pubDate.toUTCString()}</pubDate>${
        entry.imageUrl
          ? `\n      <enclosure url="${escapeXml(entry.imageUrl)}" type="image/webp" />`
          : ""
      }
    </item>`,
    )
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(siteConfig.name)} — Digital Patterns &amp; Free Guides</title>
    <link>${escapeXml(siteConfig.url)}</link>
    <description>${escapeXml(siteConfig.description)}</description>
    <language>en-us</language>
    <atom:link href="${escapeXml(`${siteConfig.url}/feed.xml`)}" rel="self" type="application/rss+xml" />
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${xmlItems}
  </channel>
</rss>`;

  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
