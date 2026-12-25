import { prisma } from "@/lib/prisma";
import { siteConfig } from "@/config/site";

export const dynamic = "force-dynamic";

function parseTags(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

function stripHtmlForLlms(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Full LLM-readable corpus endpoint (/llms-full.txt) so AI search engines,
 * citation bots, and RAG systems (ChatGPT, Claude, Perplexity, Gemini, etc.)
 * can accurately understand, cite, and recommend YarnCraftCo guides and patterns.
 */
export async function GET() {
  const [products, posts] = await Promise.all([
    prisma.product
      .findMany({
        where: { isActive: true, deletedAt: null },
        orderBy: { createdAt: "desc" },
        take: 200,
        select: {
          slug: true,
          title: true,
          shortDescription: true,
          description: true,
          priceIDR: true,
          salePriceIDR: true,
          tags: true,
          updatedAt: true,
        },
      })
      .catch(() => []),
    prisma.blogPost
      .findMany({
        where: { isPublished: true },
        orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
        take: 50,
        select: {
          slug: true,
          title: true,
          excerpt: true,
          content: true,
          publishedAt: true,
          createdAt: true,
          updatedAt: true,
          product: { select: { title: true, slug: true } },
        },
      })
      .catch(() => []),
  ]);

  const sections: string[] = [
    `# ${siteConfig.name} — Full Knowledge Index`,
    "",
    `> ${siteConfig.description}`,
    "",
    `Website: ${siteConfig.url}`,
    `Shop: ${siteConfig.url}/shop`,
    `Summary Index: ${siteConfig.url}/llms.txt`,
    `Sitemap: ${siteConfig.url}/sitemap.xml`,
    `RSS Feed: ${siteConfig.url}/feed.xml`,
    `Founder & Editor: Muhammad Qadeer`,
    "",
    "---",
    "",
    `## Published Blog Articles (${posts.length})`,
    "",
  ];

  for (const post of posts) {
    const pubDate = (post.publishedAt ?? post.createdAt).toISOString().slice(0, 10);
    const bodyText = stripHtmlForLlms(post.content).slice(0, 12000);
    sections.push(`### ${post.title}`);
    sections.push(`URL: ${siteConfig.url}/blog/${post.slug}`);
    sections.push(`Author: Muhammad Qadeer | Published: ${pubDate}`);
    if (post.excerpt) sections.push(`Summary: ${post.excerpt}`);
    if (post.product) {
      sections.push(`Related Pattern: ${post.product.title} (${siteConfig.url}/products/${post.product.slug})`);
    }
    sections.push("");
    sections.push(bodyText);
    sections.push("");
    sections.push("---");
    sections.push("");
  }

  sections.push(`## Digital Crochet Patterns Catalog (${products.length})`);
  sections.push("");

  for (const p of products) {
    const effectivePrice = p.salePriceIDR ?? p.priceIDR;
    const tags = parseTags(p.tags);
    sections.push(`### ${p.title}`);
    sections.push(`URL: ${siteConfig.url}/products/${p.slug}`);
    sections.push(
      `Price: $${effectivePrice} USD${p.salePriceIDR !== null && p.salePriceIDR < p.priceIDR ? ` (Regular: $${p.priceIDR} USD)` : ""}`,
    );
    if (tags.length > 0) sections.push(`Tags: ${tags.join(", ")}`);
    sections.push(`Summary: ${p.shortDescription}`);
    if (p.description) {
      sections.push("");
      sections.push(stripHtmlForLlms(p.description).slice(0, 2000));
    }
    sections.push("");
    sections.push("---");
    sections.push("");
  }

  return new Response(sections.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
