import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Calendar } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getCachedPublicSettings } from "@/lib/settings-cache";
import { getCachedBlogCategoryTree } from "@/lib/blog-categories";
import { siteConfig } from "@/config/site";
import {
  EtsyFooter,
  EtsyHeader,
  MobileIosBottomNav,
} from "@/components/storefront/storefront-chrome";
import { NewsletterCard } from "@/components/storefront/newsletter-card";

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
  const [posts, settings, categoryTree] = await Promise.all([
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
          category: { select: { name: true, slug: true } },
          subCategory: { select: { name: true, slug: true } },
        },
        orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      })
      .catch((err) => {
        console.error("[HomePage] Failed to load blog posts:", err);
        return [];
      }),
    getCachedPublicSettings().catch(() => null),
    getCachedBlogCategoryTree(),
  ]);

  const storeName = settings?.storeName ?? siteConfig.name;
  const remainder = posts.length % 3;
  const newsletterColSpan =
    posts.length === 0
      ? "lg:col-span-3"
      : remainder === 1
        ? "sm:col-span-2 lg:col-span-2"
        : remainder === 2
          ? "sm:col-span-2 lg:col-span-1"
          : "sm:col-span-2 lg:col-span-3";

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${siteConfig.url}/#organization`,
        name: storeName,
        url: siteConfig.url,
        description: siteConfig.description,
        logo: {
          "@type": "ImageObject",
          url: `${siteConfig.url}/apple-icon`,
          width: 180,
          height: 180,
        },
        founder: {
          "@type": "Person",
          name: "Muhammad Qadeer",
          url: `${siteConfig.url}/about`,
        },
        email: settings?.contactEmail || "contact@yarncraftco.com",
        knowsAbout: [
          "Crochet patterns",
          "Amigurumi PDF patterns",
          "Temperature blankets",
          "Baby crochet blankets",
          "Granny square blankets",
          "Beginner crochet tutorials",
        ],
      },
      {
        "@type": "WebSite",
        "@id": `${siteConfig.url}/#website`,
        name: storeName,
        url: siteConfig.url,
        description: siteConfig.description,
        publisher: { "@id": `${siteConfig.url}/#organization` },
        inLanguage: "en-US",
        potentialAction: {
          "@type": "SearchAction",
          target: `${siteConfig.url}/shop?q={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "Blog",
        "@id": `${siteConfig.url}/#blog`,
        name: `${storeName} — Crochet Blog & Free Guides`,
        description: `Free crochet patterns, tutorials, blanket guides, and amigurumi inspiration by ${storeName}.`,
        url: siteConfig.url,
        publisher: { "@id": `${siteConfig.url}/#organization` },
        inLanguage: "en-US",
        blogPost: posts.slice(0, 25).map((post) => ({
          "@type": "BlogPosting",
          headline: post.title,
          url: `${siteConfig.url}/blog/${post.slug}`,
          mainEntityOfPage: `${siteConfig.url}/blog/${post.slug}`,
          ...(post.excerpt ? { description: post.excerpt } : {}),
          ...(post.coverImage ? { image: toAbsoluteUrl(post.coverImage) } : {}),
          datePublished: (post.publishedAt ?? post.createdAt).toISOString(),
          author: {
            "@type": "Person",
            name: "Muhammad Qadeer",
          },
          publisher: { "@id": `${siteConfig.url}/#organization` },
        })),
      },
      {
        "@type": "ItemList",
        name: `${storeName} Latest Crochet Posts`,
        numberOfItems: posts.length,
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
    <div className="min-h-screen overflow-x-hidden bg-[#FBF6F7] text-[#241A1E]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <EtsyHeader settings={settings} categories={categoryTree} />

      {/* Full-Width Editorial Hero Banner */}
      <section className="relative overflow-hidden border-b border-[#EFE0E5] bg-[#FAF1F3]">
        <Image
          src="/hero-crochet-banner.jpg"
          alt="Yarn basket with pastel pink, cream, and sage green yarn balls beside a crochet daisy blanket"
          fill
          priority
          sizes="100vw"
          className="pointer-events-none select-none object-cover object-right"
        />
        {/* Soft blush-ivory fade on the left for crisp headline legibility */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#FCF2F5]/95 via-[#FCF2F5]/82 to-transparent lg:via-[#FCF2F5]/55"
        />

        <div className="relative z-10 mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:py-24">
          <div className="max-w-xl">
            <p className="inline-flex items-center gap-2.5 text-[11px] font-semibold tracking-[0.16em] text-[#B53762] uppercase sm:text-xs">
              <span className="h-px w-6 bg-[#D44D7A]" />
              <span>Blog &amp; Free Guides</span>
              <span className="h-px w-6 bg-[#D44D7A]" />
            </p>
            <h1 className="mt-4 font-serif text-4xl font-bold leading-[1.08] tracking-tight text-[#241A1E] sm:text-5xl lg:text-[3.4rem]">
              Crochet Stories,
              <br />
              Tutorials &amp; Free Guides
            </h1>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-[#52464A] sm:text-[15.5px]">
              Browse all our step-by-step amigurumi guides, yarn tips, and crochet inspiration — or
              jump straight into the pattern shop for instant-download PDFs.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <a
                href="#latest-posts"
                className="inline-flex items-center gap-2 rounded-full bg-[#D44D7A] px-6 py-3 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(212,77,122,0.28)] transition-all hover:bg-[#B53762] hover:shadow-[0_8px_22px_rgba(181,55,98,0.32)]"
              >
                <span>Explore Blog</span>
                <ArrowRight className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>
      </section>

      <main id="latest-posts" className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        {/* Section Header */}
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-2 text-xs font-semibold text-[#B53762]">
              <span className="h-[2px] w-5 rounded-full bg-[#D44D7A]" />
              <span>Our Blog</span>
            </p>
            <h2 className="mt-1 font-serif text-2xl font-bold tracking-tight text-[#241A1E] sm:text-3xl">
              Latest Crochet Posts
            </h2>
          </div>
          <Link
            href="/blog"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E7C2D0] bg-white px-4 py-2 text-xs font-semibold text-[#B53762] shadow-2xs transition-colors hover:border-[#D44D7A] hover:bg-[#FFF5F8] sm:text-sm"
          >
            <span>View All Posts</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* 3-Column Editorial Blog Grid + Integrated Newsletter Card */}
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {posts.map((post, index) => (
            <article
              key={post.id}
              className="group flex flex-col overflow-hidden rounded-2xl border border-[#EFE0E5] bg-white shadow-[0_4px_16px_rgba(36,26,30,0.03)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#E5C0CE] hover:shadow-[0_10px_26px_rgba(212,77,122,0.08)]"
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
                    className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                  />
                </Link>
              )}
              <div className="flex flex-1 flex-col p-5">
                <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-[#6E6166]">
                  {post.category && (
                    <Link
                      href={
                        post.subCategory
                          ? `/blog/category/${post.category.slug}/${post.subCategory.slug}`
                          : `/blog/category/${post.category.slug}`
                      }
                      className="rounded-full bg-[#FCE8EF] px-2 py-0.5 text-[10px] font-semibold text-[#8C2449] hover:bg-[#F7D7E3]"
                    >
                      {post.subCategory ? post.subCategory.name : post.category.name}
                    </Link>
                  )}
                  <Calendar className="h-3.5 w-3.5 shrink-0 text-[#B53762]/75" strokeWidth={1.7} />
                  <span className="truncate font-medium text-[#52464A]">By Muhammad Qadeer</span>
                  <span>·</span>
                  <time
                    className="shrink-0"
                    dateTime={(post.publishedAt ?? post.createdAt).toISOString()}
                  >
                    {(post.publishedAt ?? post.createdAt).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </time>
                </div>

                <Link
                  href={`/blog/${post.slug}`}
                  className="mt-2 font-serif text-[1.12rem] font-bold leading-snug text-[#241A1E] transition-colors group-hover:text-[#D44D7A]"
                >
                  {post.title}
                </Link>

                {post.excerpt && (
                  <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-[#64575C]">
                    {post.excerpt}
                  </p>
                )}

                <div className="mt-auto pt-4">
                  <Link
                    href={`/blog/${post.slug}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#C23E6B] transition-colors hover:text-[#9E2F57]"
                  >
                    <span>Read article</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </div>
              </div>
            </article>
          ))}

          {/* Newsletter banner fits right into the remaining grid slot */}
          <NewsletterCard className={`min-h-[260px] ${newsletterColSpan}`} />
        </div>
      </main>

      <EtsyFooter settings={settings} />
      <MobileIosBottomNav />
    </div>
  );
}
