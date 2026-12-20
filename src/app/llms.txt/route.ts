import { prisma } from "@/lib/prisma";
import { siteConfig } from "@/config/site";

export const dynamic = "force-dynamic";

export async function GET() {
  const [products, posts] = await Promise.all([
    prisma.product
      .findMany({
        where: { isActive: true, deletedAt: null },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: { slug: true, title: true, shortDescription: true, priceIDR: true, salePriceIDR: true },
      })
      .catch(() => []),
    prisma.blogPost
      .findMany({
        where: { isPublished: true },
        orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
        take: 50,
        select: { slug: true, title: true, excerpt: true },
      })
      .catch(() => []),
  ]);

  const lines: string[] = [
    `# ${siteConfig.name}`,
    "",
    `> ${siteConfig.description}`,
    "",
    `- Website: ${siteConfig.url}`,
    `- Shop: ${siteConfig.url}/shop`,
    `- Sitemap: ${siteConfig.url}/sitemap.xml`,
    `- RSS Feed: ${siteConfig.url}/feed.xml`,
    "",
    "## Store Pages",
    `- [Blog & Free Patterns](${siteConfig.url}/): Free crochet guides, tutorials, and pattern inspiration`,
    `- [Pattern Shop](${siteConfig.url}/shop): Browse all instant-download digital patterns and templates`,
    `- [About](${siteConfig.url}/about): About ${siteConfig.name}`,
    `- [Contact](${siteConfig.url}/contact): Order support and inquiries`,
    `- [Refund Policy](${siteConfig.url}/refund-policy): Instant digital download delivery and refund policy`,
    `- [Terms of Service](${siteConfig.url}/terms): Digital pattern licensing terms`,
    `- [DMCA & Copyright Policy](${siteConfig.url}/dmca): Intellectual property and DMCA takedown procedure`,
    `- [Cookie Policy](${siteConfig.url}/cookie-policy): Cookie and advertising preferences`,
    "",
    `## Digital Patterns (${products.length})`,
    ...products.map((p) => {
      const price = p.salePriceIDR ?? p.priceIDR;
      return `- [${p.title}](${siteConfig.url}/products/${p.slug}) ($${price} USD): ${p.shortDescription}`;
    }),
    "",
    `## Free Guides & Tutorials (${posts.length})`,
    ...posts.map(
      (post) =>
        `- [${post.title}](${siteConfig.url}/blog/${post.slug})${post.excerpt ? `: ${post.excerpt}` : ""}`,
    ),
    "",
  ];

  return new Response(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
