import { cache } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { toPublicProduct } from "@/lib/serializers";
import { getCachedPublicSettings } from "@/lib/settings-cache";
import { getEffectivePrice } from "@/lib/pricing";
import { formatIDR } from "@/lib/currency";
import { siteConfig } from "@/config/site";
import {
  EtsyFooter,
  EtsyHeader,
  MobileIosBottomNav,
} from "@/components/storefront/storefront-chrome";
import { BlogArticleRenderer } from "@/modules/blog-studio/BlogArticleRenderer";
import { parseStudioContentBlocks } from "@/modules/blog-studio/markdown-utils";
import type { StudioProductItem } from "@/modules/blog-studio/types";

export const revalidate = 60;

const getBlogPostBySlug = cache(async (slug: string) => {
  return prisma.blogPost.findFirst({
    where: { slug, isPublished: true },
    include: {
      product: true,
      category: { select: { id: true, name: true, slug: true } },
      subCategory: { select: { id: true, name: true, slug: true } },
    },
  });
});

export async function generateStaticParams() {
  try {
    const posts = await prisma.blogPost.findMany({
      where: { isPublished: true },
      select: { slug: true },
      take: 60,
    });
    return posts.map((p) => ({ slug: p.slug }));
  } catch {
    return [];
  }
}

function toAbsoluteUrl(src: string): string {
  const abs =
    src.startsWith("http://") || src.startsWith("https://")
      ? src
      : `${siteConfig.url}${src.startsWith("/") ? "" : "/"}${src}`;
  return abs.replace(/^https?:\/\/(?:sewvelvet|yarncraftco)\.com\//i, "https://www.yarncraftco.com/");
}

function extractMarkdownImages(content: string): Array<{ alt: string; url: string }> {
  const results: Array<{ alt: string; url: string }> = [];
  const mdRegex = /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let match: RegExpExecArray | null;
  while ((match = mdRegex.exec(content)) !== null) {
    const alt = match[1]?.trim() || "";
    const url = match[2]?.trim() || "";
    if (url) results.push({ alt, url });
  }
  const htmlRegex = /<img[^>]+src=["']([^"']+)["'][^>]*>/gi;
  while ((match = htmlRegex.exec(content)) !== null) {
    const tag = match[0];
    const url = match[1]?.trim() || "";
    const altMatch = tag.match(/alt=["']([^"']*)["']/i);
    const alt = altMatch?.[1]?.trim() || "";
    if (url) results.push({ alt, url });
  }
  return results;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [post, settings] = await Promise.all([
    getBlogPostBySlug(slug),
    getCachedPublicSettings().catch(() => null),
  ]);

  if (!post) {
    return { title: "Pattern Not Found", robots: { index: false, follow: false } };
  }

  const storeName = settings?.storeName || siteConfig.name;
  const title = (post.seoTitle || post.title)
    .trim()
    .replace(/\s*[|—–-]\s*(sewvelvet|yarncraftco)\s*$/i, "")
    .trim();
  const description = (
    post.seoDescription ||
    post.excerpt ||
    post.content
      .replace(/<[^>]+>/g, " ")
      .replace(/\[\[(?:product|affiliate):[^\]]+\]\]/g, " ")
      .replace(/[#*_`>\[\]()!]/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);
  const url = `${siteConfig.url}/blog/${post.slug}`;

  const embeddedImages = extractMarkdownImages(post.content);
  const ogImages: Array<{ url: string; width?: number; height?: number; alt: string }> = [];

  if (post.coverImage) {
    ogImages.push({
      url: toAbsoluteUrl(post.coverImage),
      width: 1200,
      height: 630,
      alt: `${post.title} — ${storeName}`,
    });
  }
  for (const img of embeddedImages.slice(0, 3)) {
    const abs = toAbsoluteUrl(img.url);
    if (!ogImages.some((i) => i.url === abs)) {
      ogImages.push({
        url: abs,
        alt: img.alt || `${post.title} — ${storeName}`,
      });
    }
  }
  if (ogImages.length === 0) {
    ogImages.push({ url: siteConfig.ogImage, width: 1200, height: 630, alt: title });
  }

  let productTags: string[] = [];
  if (post.product?.tags) {
    try {
      const parsed = JSON.parse(post.product.tags);
      if (Array.isArray(parsed)) {
        productTags = parsed.filter((t): t is string => typeof t === "string");
      }
    } catch {
      productTags = [];
    }
  }

  return {
    title,
    description,
    keywords: [
      post.title,
      "free crochet pattern",
      "free pattern guide",
      ...productTags,
      storeName,
    ],
    alternates: { canonical: `/blog/${post.slug}` },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
    openGraph: {
      title,
      description,
      url,
      siteName: storeName,
      type: "article",
      publishedTime: (post.publishedAt ?? post.createdAt).toISOString(),
      modifiedTime: post.updatedAt.toISOString(),
      authors: [storeName],
      images: ogImages,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ogImages.map((i) => i.url),
    },
  };
}

export default async function BlogArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const [post, settings, relatedPosts] = await Promise.all([
    getBlogPostBySlug(slug),
    getCachedPublicSettings(),
    prisma.blogPost.findMany({
      where: { isPublished: true, NOT: { slug } },
      select: { id: true, slug: true, title: true, coverImage: true, excerpt: true },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      take: 3,
    }),
  ]);

  if (!post) {
    notFound();
  }

  const storeName = settings?.storeName ?? siteConfig.name;
  const linkedProduct =
    post.product && post.product.isActive && !post.product.deletedAt
      ? toPublicProduct(post.product)
      : null;

  const pricing = linkedProduct ? getEffectivePrice(linkedProduct, settings?.shopSale) : null;

  // Resolve any embedded [[product:slug]] store cards inside the article body
  const embeddedSlugs = Array.from(
    new Set(
      parseStudioContentBlocks(post.content)
        .filter((b): b is { type: "product"; slug: string } => b.type === "product")
        .map((b) => b.slug),
    ),
  );
  const embeddedRecords =
    embeddedSlugs.length > 0
      ? await prisma.product.findMany({
          where: { slug: { in: embeddedSlugs }, isActive: true, deletedAt: null },
        })
      : [];

  const productsBySlug: Record<string, StudioProductItem> = {};
  for (const rec of embeddedRecords) {
    const pub = toPublicProduct(rec);
    const eff = getEffectivePrice(pub, settings?.shopSale);
    productsBySlug[pub.slug] = {
      id: pub.id,
      title: pub.title,
      slug: pub.slug,
      shortDescription: pub.shortDescription,
      priceIDR: eff.originalPriceIDR,
      salePriceIDR: eff.discountPercent ? eff.effectivePriceIDR : null,
      image: pub.images[0] ?? "/placeholder.svg",
    };
  }

  const embeddedImages = extractMarkdownImages(post.content);
  const imageObjects: Array<Record<string, unknown>> = [];
  const seenImageUrls = new Set<string>();

  if (post.coverImage) {
    const abs = toAbsoluteUrl(post.coverImage);
    seenImageUrls.add(abs);
    imageObjects.push({
      "@type": "ImageObject",
      url: abs,
      contentUrl: abs,
      caption: `${post.title} — ${storeName}`,
      creditText: storeName,
      acquireLicensePage: `${siteConfig.url}/terms`,
    });
  }
  for (const img of embeddedImages) {
    const abs = toAbsoluteUrl(img.url);
    if (!seenImageUrls.has(abs)) {
      seenImageUrls.add(abs);
      imageObjects.push({
        "@type": "ImageObject",
        url: abs,
        contentUrl: abs,
        caption: img.alt || `${post.title} — ${storeName}`,
        creditText: storeName,
        acquireLicensePage: `${siteConfig.url}/terms`,
      });
    }
  }

  const wordCount = post.content.trim().split(/\s+/).filter(Boolean).length;

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BlogPosting",
        headline: post.title,
        description: post.seoDescription || post.excerpt || undefined,
        image: imageObjects.length > 0 ? imageObjects : undefined,
        datePublished: (post.publishedAt ?? post.createdAt).toISOString(),
        dateModified: post.updatedAt.toISOString(),
        wordCount,
        inLanguage: "en-US",
        author: {
          "@type": "Person",
          name: "Muhammad Qadeer",
          jobTitle: "Founder & Pattern Curator",
          url: `${siteConfig.url}/about`,
        },
        publisher: {
          "@type": "Organization",
          name: storeName,
          url: siteConfig.url,
          logo: {
            "@type": "ImageObject",
            url: `${siteConfig.url}/apple-icon`,
          },
        },
        mainEntityOfPage: {
          "@type": "WebPage",
          "@id": `${siteConfig.url}/blog/${post.slug}`,
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: siteConfig.url },
          { "@type": "ListItem", position: 2, name: "Free Patterns", item: `${siteConfig.url}/blog` },
          {
            "@type": "ListItem",
            position: 3,
            name: post.title,
            item: `${siteConfig.url}/blog/${post.slug}`,
          },
        ],
      },
    ],
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-white text-[#222222]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />

      <EtsyHeader settings={settings} />

      <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <nav aria-label="Breadcrumb" className="mb-6 flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-[#6B7280]">
          <Link href="/" className="shrink-0 hover:text-[#222222] hover:underline">
            Home
          </Link>
          <span className="shrink-0">/</span>
          {post.category ? (
            <>
              <Link
                href={`/blog/category/${post.category.slug}`}
                className="shrink-0 hover:text-[#D44D7A] hover:underline"
              >
                {post.category.name}
              </Link>
              <span className="shrink-0">/</span>
              {post.subCategory && (
                <>
                  <Link
                    href={`/blog/category/${post.category.slug}/${post.subCategory.slug}`}
                    className="shrink-0 hover:text-[#D44D7A] hover:underline"
                  >
                    {post.subCategory.name}
                  </Link>
                  <span className="shrink-0">/</span>
                </>
              )}
            </>
          ) : (
            <>
              <Link href="/blog" className="shrink-0 hover:text-[#222222] hover:underline">
                Free Patterns
              </Link>
              <span className="shrink-0">/</span>
            </>
          )}
          <span className="min-w-0 max-w-full truncate text-[#222222]">{post.title}</span>
        </nav>

        <article itemScope itemType="https://schema.org/BlogPosting">
          <header className="space-y-4">
            <h1
              itemProp="headline"
              className="font-serif text-2xl font-semibold leading-tight tracking-tight text-[#111827] sm:text-4xl"
            >
              {post.title}
            </h1>
            {post.excerpt && (
              <p itemProp="description" className="text-base leading-relaxed text-[#595959]">
                {post.excerpt}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3 border-y border-[#EAEAEA] py-3 text-xs text-[#595959]">
              <Link href="/about" className="flex items-center gap-2.5 group">
                <Image
                  src="/founder-avatar.svg"
                  alt="Muhammad Qadeer"
                  width={36}
                  height={36}
                  className="h-9 w-9 rounded-full border border-[#E5E3DD]"
                />
                <div>
                  <span
                    itemProp="author"
                    itemScope
                    itemType="https://schema.org/Person"
                    className="block font-semibold text-[#1F1D1B] group-hover:text-[#D44D7A]"
                  >
                    <span itemProp="name">Muhammad Qadeer</span>
                  </span>
                  <span className="block text-[11px] text-[#6B7280]">
                    Founder &amp; Pattern Curator, {storeName}
                  </span>
                </div>
              </Link>
              <span className="hidden text-[#D4CFC9] sm:inline">·</span>
              <time
                dateTime={(post.publishedAt ?? post.createdAt).toISOString()}
                itemProp="datePublished"
                className="font-medium text-[#595959]"
              >
                Published{" "}
                {(post.publishedAt ?? post.createdAt).toLocaleDateString("en-US", {
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                })}
              </time>
              <span className="text-[#D4CFC9]">·</span>
              <span>{Math.max(2, Math.round(wordCount / 200))} min read</span>
            </div>
          </header>

          {post.coverImage && (
            <figure className="my-7" itemProp="image" itemScope itemType="https://schema.org/ImageObject">
              <div className="relative aspect-[16/9] w-full overflow-hidden rounded-lg border border-[#E5E7EB] bg-[#F7F5F2]">
                <Image
                  src={post.coverImage}
                  alt={`${post.title} — ${storeName}`}
                  title={post.title}
                  fill
                  priority
                  fetchPriority="high"
                  sizes="(max-width: 768px) 100vw, 768px"
                  className="object-cover"
                />
              </div>
              <meta itemProp="url" content={toAbsoluteUrl(post.coverImage)} />
              <figcaption className="mt-2 text-center text-xs text-[#6B7280]">
                {post.title} — {storeName}
              </figcaption>
            </figure>
          )}

          <div itemProp="articleBody" className="mt-7">
            <BlogArticleRenderer
              content={post.content}
              articleTitle={post.title}
              storeName={storeName}
              productsBySlug={productsBySlug}
            />
          </div>

          <aside
            aria-label="About the author"
            className="mt-10 flex flex-col items-start gap-4 rounded-2xl border border-[#EAEAEA] bg-[#F7F5F2] p-5 sm:flex-row sm:items-center"
          >
            <Image
              src="/founder-avatar.svg"
              alt="Muhammad Qadeer"
              width={64}
              height={64}
              className="h-16 w-16 shrink-0 rounded-full border border-[#E5E3DD]"
            />
            <div className="space-y-1">
              <p className="text-[11px] font-semibold tracking-wider text-[#D44D7A] uppercase">
                About the Author
              </p>
              <p className="font-serif text-base font-semibold text-[#1F1D1B]">
                Muhammad Qadeer
              </p>
              <p className="text-xs leading-relaxed text-[#595959]">
                Founder &amp; Pattern Curator at {storeName}. Focused on beginner-friendly amigurumi
                crochet tutorials, yarn &amp; hook sizing guides, and instant-download PDF patterns.{" "}
                <Link href="/about" className="font-medium text-[#D44D7A] underline underline-offset-2">
                  Read more about YarnCraftCo
                </Link>{" "}
                or{" "}
                <Link href="/contact" className="font-medium text-[#D44D7A] underline underline-offset-2">
                  ask a question
                </Link>
                .
              </p>
            </div>
          </aside>
        </article>

        {linkedProduct && pricing && (
          <section className="mt-10 rounded-lg border border-[#E5E7EB] bg-[#F7F5F2] p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">
              Featured Digital Pattern
            </p>
            <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center">
              <Link
                href={`/products/${linkedProduct.slug}`}
                className="relative aspect-[4/3] w-full shrink-0 overflow-hidden rounded-md border border-[#E5E7EB] bg-white sm:w-40"
              >
                <Image
                  src={linkedProduct.images[0] ?? "/placeholder.svg"}
                  alt={linkedProduct.title}
                  fill
                  sizes="160px"
                  className="object-cover"
                />
              </Link>
              <div className="min-w-0 flex-1 space-y-1.5">
                <Link
                  href={`/products/${linkedProduct.slug}`}
                  className="font-serif text-lg font-semibold text-[#111827] hover:underline"
                >
                  {linkedProduct.title}
                </Link>
                <p className="text-sm text-[#595959]">{linkedProduct.shortDescription}</p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <span className="text-base font-bold text-[#111827]">
                    {formatIDR(pricing.effectivePriceIDR)}
                  </span>
                  {pricing.discountPercent && (
                    <span className="text-xs text-[#6B7280] line-through">
                      {formatIDR(pricing.originalPriceIDR)}
                    </span>
                  )}
                  <Link
                    href={`/products/${linkedProduct.slug}`}
                    className="ml-auto inline-flex items-center justify-center rounded-md bg-[#222222] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#3a3a3a]"
                  >
                    View Pattern
                  </Link>
                </div>
              </div>
            </div>
          </section>
        )}

        {relatedPosts.length > 0 && (
          <section className="mt-12 border-t border-[#EAEAEA] pt-8">
            <h2 className="font-serif text-xl font-semibold text-[#111827]">
              More Free Patterns &amp; Guides
            </h2>
            <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-3">
              {relatedPosts.map((item) => (
                <Link key={item.id} href={`/blog/${item.slug}`} className="group flex flex-col">
                  {item.coverImage && (
                    <div className="relative mb-2.5 aspect-[16/10] w-full overflow-hidden rounded-md border border-[#E5E7EB] bg-[#F7F5F2]">
                      <Image
                        src={item.coverImage}
                        alt={`${item.title} — ${storeName}`}
                        fill
                        sizes="(max-width: 640px) 100vw, 240px"
                        className="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                    </div>
                  )}
                  <p className="text-sm font-semibold text-[#111827] group-hover:underline">
                    {item.title}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>

      <EtsyFooter settings={settings} />
      <MobileIosBottomNav />
    </div>
  );
}
