import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ShoppingBag, Sparkles } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getCachedPublicSettings } from "@/lib/settings-cache";
import { siteConfig } from "@/config/site";
import {
  EtsyFooter,
  EtsyHeader,
  MobileIosBottomNav,
} from "@/components/storefront/storefront-chrome";

export const revalidate = 60;

function toAbsoluteUrl(src: string): string {
  if (src.startsWith("http://") || src.startsWith("https://")) return src;
  return `${siteConfig.url}${src.startsWith("/") ? "" : "/"}${src}`;
}

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getCachedPublicSettings().catch(() => null);
  const storeName = settings?.storeName || siteConfig.name;
  const description = `Explore free crochet patterns, amigurumi tutorials, step-by-step craft guides, and digital patterns at ${storeName}.`;

  return {
    title: {
      absolute: `${storeName} — Crochet Blog, Free Patterns & Pattern Shop`,
    },
    description,
    alternates: { canonical: "/" },
    openGraph: {
      title: `${storeName} — Crochet Blog, Free Patterns & Pattern Shop`,
      description,
      url: siteConfig.url,
      siteName: storeName,
      type: "website",
      images: [{ url: siteConfig.ogImage, width: 1200, height: 630, alt: storeName }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${storeName} — Crochet Blog, Free Patterns & Pattern Shop`,
      description,
      images: [siteConfig.ogImage],
    },
  };
}

export default async function HomePage() {
  const [posts, settings, productCount] = await Promise.all([
    prisma.blogPost
      .findMany({
        where: { isPublished: true },
        take: 100,
        select: {
          id: true,
          slug: true,
          title: true,
          excerpt: true,
          coverImage: true,
          publishedAt: true,
          createdAt: true,
          product: { select: { title: true, slug: true } },
        },
        orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      })
      .catch(() => []),
    getCachedPublicSettings().catch(() => null),
    prisma.product.count({ where: { isActive: true, deletedAt: null } }).catch(() => 0),
  ]);

  const storeName = settings?.storeName ?? siteConfig.name;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${siteConfig.url}/#website`,
        name: storeName,
        url: siteConfig.url,
        description: siteConfig.description,
        potentialAction: {
          "@type": "SearchAction",
          target: `${siteConfig.url}/shop?q={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "CollectionPage",
        name: `${storeName} — Crochet Blog & Free Patterns`,
        description: `Free crochet patterns, tutorials, and creative guides by ${storeName}.`,
        url: siteConfig.url,
      },
      {
        "@type": "ItemList",
        itemListElement: posts.map((post, idx) => ({
          "@type": "ListItem",
          position: idx + 1,
          url: `${siteConfig.url}/blog/${post.slug}`,
          name: post.title,
          ...(post.coverImage ? { image: toAbsoluteUrl(post.coverImage) } : {}),
        })),
      },
    ],
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#FDF9FA] text-[#241A1E]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <EtsyHeader settings={settings} />

      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        {/* Editorial Hero + Shop CTA */}
        <section className="mb-10 rounded-2xl border border-[#F4CAD9] bg-gradient-to-br from-[#FFF5F8] via-white to-[#FCE8EF]/70 p-6 shadow-xs sm:p-10">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FCE8EF] px-3 py-1 text-xs font-semibold text-[#8C2449]">
                <Sparkles className="h-3.5 w-3.5 text-[#D44D7A]" />
                <span>{storeName} Journal &amp; Free Patterns</span>
              </span>
              <h1 className="mt-3 font-serif text-3xl font-bold tracking-tight text-[#241A1E] sm:text-4xl">
                Crochet Stories, Tutorials &amp; Free Guides
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-[#595959] sm:text-base">
                Browse all our step-by-step amigurumi guides, yarn tips, and crochet inspiration —
                or jump straight into the pattern shop for instant-download PDFs.
              </p>
            </div>
            <Link
              href="/shop"
              className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#D44D7A] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:bg-[#B53762] hover:shadow"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>Visit Pattern Shop{productCount > 0 ? ` (${productCount})` : ""}</span>
            </Link>
          </div>
        </section>

        <div className="mb-6 flex items-center justify-between border-b border-[#F2DCE4] pb-3">
          <h2 className="font-serif text-xl font-semibold text-[#241A1E] sm:text-2xl">
            All Blog Posts
          </h2>
          <span className="text-xs font-medium text-[#6B7280]">
            {posts.length} {posts.length === 1 ? "article" : "articles"}
          </span>
        </div>

        {posts.length === 0 ? (
          <div className="rounded-xl border border-[#F2DCE4] bg-white px-6 py-14 text-center">
            <p className="text-base font-medium text-[#241A1E]">No blog posts published yet.</p>
            <p className="mt-1 text-sm text-[#595959]">
              Check back soon for new crochet guides, or explore our digital patterns in the shop.
            </p>
            <Link
              href="/shop"
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#D44D7A] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#B53762]"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>Browse Shop</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((post, index) => (
              <article
                key={post.id}
                className="group flex flex-col overflow-hidden rounded-xl border border-[#F2DCE4] bg-white shadow-2xs transition-shadow hover:shadow-md"
              >
                {post.coverImage && (
                  <Link
                    href={`/blog/${post.slug}`}
                    className="relative aspect-[16/10] w-full overflow-hidden bg-[#FCE8EF]/40"
                  >
                    <Image
                      src={post.coverImage}
                      alt={`${post.title} — ${storeName}`}
                      title={post.title}
                      fill
                      priority={index < 3}
                      fetchPriority={index < 3 ? "high" : "auto"}
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </Link>
                )}
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center gap-1.5 text-xs text-[#6B7280]">
                    <span className="font-medium text-[#374151]">By Muhammad Tanveer Yaseen</span>
                    <span>·</span>
                    <time dateTime={(post.publishedAt ?? post.createdAt).toISOString()}>
                      {(post.publishedAt ?? post.createdAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </time>
                  </div>
                  <Link
                    href={`/blog/${post.slug}`}
                    className="mt-1.5 font-serif text-lg font-semibold leading-snug text-[#241A1E] transition-colors group-hover:text-[#D44D7A]"
                  >
                    {post.title}
                  </Link>
                  {post.excerpt && (
                    <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[#595959]">
                      {post.excerpt}
                    </p>
                  )}
                  <div className="mt-auto flex flex-col gap-2 pt-4">
                    {post.product && (
                      <Link
                        href={`/products/${post.product.slug}`}
                        className="text-xs font-medium text-[#D44D7A] hover:underline"
                      >
                        Related pattern: {post.product.title}
                      </Link>
                    )}
                    <Link
                      href={`/blog/${post.slug}`}
                      className="inline-flex items-center text-xs font-semibold text-[#8C2449] hover:text-[#D44D7A] hover:underline"
                    >
                      Read article
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      <EtsyFooter settings={settings} />
      <MobileIosBottomNav />
    </div>
  );
}
