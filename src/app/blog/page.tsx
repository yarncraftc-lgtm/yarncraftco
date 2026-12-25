import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCachedPublicSettings } from "@/lib/settings-cache";
import { getCachedBlogCategoryTree } from "@/lib/blog-categories";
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
  const title = `Free Patterns & Crochet Guides`;
  const description = `Explore free crochet patterns, amigurumi tutorials, step-by-step guides, and creative inspiration from ${storeName}.`;

  return {
    title,
    description,
    keywords: [
      "free crochet patterns",
      "free amigurumi patterns",
      "crochet tutorials",
      "digital pattern guides",
      storeName,
    ],
    alternates: { canonical: "/blog" },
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
      title: `${title} | ${storeName}`,
      description,
      url: `${siteConfig.url}/blog`,
      siteName: storeName,
      type: "website",
      images: [{ url: siteConfig.ogImage, width: 1200, height: 630, alt: `${title} — ${storeName}` }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | ${storeName}`,
      description,
      images: [siteConfig.ogImage],
    },
  };
}

export default async function BlogIndexPage() {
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
      .catch(() => []),
    getCachedPublicSettings().catch(() => null),
    getCachedBlogCategoryTree(),
  ]);

  const storeName = settings?.storeName ?? siteConfig.name;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        name: `Free Patterns & Guides — ${storeName}`,
        description: `Free crochet patterns, tutorials, and creative guides by ${storeName}.`,
        url: `${siteConfig.url}/blog`,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: siteConfig.url },
          { "@type": "ListItem", position: 2, name: "Free Patterns", item: `${siteConfig.url}/blog` },
        ],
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
    <div className="min-h-screen overflow-x-hidden bg-white text-[#222222]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <EtsyHeader settings={settings} categories={categoryTree} />

      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <nav aria-label="Breadcrumb" className="mb-5 flex items-center gap-2 text-xs text-[#6B7280]">
          <Link href="/" className="hover:text-[#222222] hover:underline">
            Home
          </Link>
          <span>/</span>
          <span className="text-[#222222]">Free Patterns</span>
        </nav>

        <header className="mb-8 border-b border-[#EAEAEA] pb-6">
          <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#111827] sm:text-4xl">
            Free Patterns &amp; Guides
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#595959] sm:text-base">
            Free crochet patterns, step-by-step amigurumi tutorials, and creative guides by{" "}
            {storeName}.
          </p>
          {categoryTree.length > 0 && (
            <div className="mt-5 flex flex-wrap items-center gap-2">
              {categoryTree.map((cat) => (
                <Link
                  key={cat.id}
                  href={`/blog/category/${cat.slug}`}
                  className="rounded-full border border-[#EED6DF] bg-[#FFF8FA] px-3.5 py-1.5 text-xs font-semibold text-[#8C2449] transition-colors hover:border-[#D44D7A] hover:bg-[#FCE8EF]"
                >
                  {cat.name} ({cat.postCount})
                </Link>
              ))}
            </div>
          )}
        </header>

        {posts.length === 0 ? (
          <div className="rounded-lg border border-[#EAEAEA] bg-[#F7F5F2] px-6 py-14 text-center">
            <p className="text-base font-medium text-[#222222]">No free patterns published yet.</p>
            <p className="mt-1 text-sm text-[#595959]">
              Check back soon for new free patterns, guides, and step-by-step tutorials.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((post, index) => (
              <article key={post.id} className="group flex flex-col">
                {post.coverImage && (
                  <Link
                    href={`/blog/${post.slug}`}
                    className="relative mb-3 aspect-[16/10] w-full overflow-hidden rounded-md border border-[#E5E7EB] bg-[#F7F5F2]"
                  >
                    <Image
                      src={post.coverImage}
                      alt={`${post.title} — Free Pattern by ${storeName}`}
                      title={post.title}
                      fill
                      priority={index < 3}
                      fetchPriority={index < 3 ? "high" : "auto"}
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      className="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  </Link>
                )}
                <div className="flex flex-1 flex-col">
                  <div className="flex items-center gap-1.5 text-xs text-[#6B7280]">
                    <span className="font-medium text-[#374151]">By Muhammad Qadeer</span>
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
                    className="mt-1 font-serif text-lg font-semibold leading-snug text-[#111827] group-hover:underline"
                  >
                    {post.title}
                  </Link>
                  {post.excerpt && (
                    <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-[#595959]">
                      {post.excerpt}
                    </p>
                  )}
                  {post.product && (
                    <Link
                      href={`/products/${post.product.slug}`}
                      className="mt-2.5 text-xs font-medium text-[#D44D7A] hover:underline"
                    >
                      Related pattern: {post.product.title}
                    </Link>
                  )}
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
