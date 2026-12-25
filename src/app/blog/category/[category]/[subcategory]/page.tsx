import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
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

export const revalidate = 60;

interface SubCategoryPageProps {
  params: Promise<{ category: string; subcategory: string }>;
}

export async function generateMetadata({ params }: SubCategoryPageProps): Promise<Metadata> {
  const { category: categorySlug, subcategory: subSlug } = await params;
  const sub = await prisma.blogCategory
    .findUnique({
      where: { slug: subSlug },
      include: { parent: { select: { name: true, slug: true } } },
    })
    .catch(() => null);

  if (!sub || !sub.isActive || !sub.parent || sub.parent.slug !== categorySlug) {
    return { title: "Sub-Category Not Found", robots: { index: false, follow: false } };
  }

  const description =
    sub.description ||
    `Read ${sub.name.toLowerCase()} guides and tutorials inside ${sub.parent.name} on ${siteConfig.name}.`;

  return {
    title: `${sub.name} — ${sub.parent.name}`,
    description,
    alternates: { canonical: `/blog/category/${categorySlug}/${subSlug}` },
    openGraph: {
      title: `${sub.name} | ${sub.parent.name} | ${siteConfig.name}`,
      description,
      url: `${siteConfig.url}/blog/category/${categorySlug}/${subSlug}`,
      siteName: siteConfig.name,
      type: "website",
      images: [{ url: siteConfig.ogImage, width: 1200, height: 630, alt: sub.name }],
    },
  };
}

export default async function BlogSubCategoryPage({ params }: SubCategoryPageProps) {
  const { category: categorySlug, subcategory: subSlug } = await params;

  const [categoryTree, settings] = await Promise.all([
    getCachedBlogCategoryTree(),
    getCachedPublicSettings().catch(() => null),
  ]);

  const category = categoryTree.find((c) => c.slug === categorySlug);
  const subCategory = category?.children.find((s) => s.slug === subSlug);
  if (!category || !subCategory) {
    notFound();
  }

  const posts = await prisma.blogPost
    .findMany({
      where: {
        isPublished: true,
        subCategoryId: subCategory.id,
      },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      take: 100,
      select: {
        id: true,
        slug: true,
        title: true,
        excerpt: true,
        coverImage: true,
        publishedAt: true,
        createdAt: true,
      },
    })
    .catch(() => []);

  const storeName = settings?.storeName ?? siteConfig.name;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        name: `${subCategory.name} — ${category.name} — ${storeName}`,
        description:
          subCategory.description || `${subCategory.name} guides in ${category.name} by ${storeName}.`,
        url: `${siteConfig.url}/blog/category/${category.slug}/${subCategory.slug}`,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: siteConfig.url },
          { "@type": "ListItem", position: 2, name: "Blog", item: `${siteConfig.url}/blog` },
          {
            "@type": "ListItem",
            position: 3,
            name: category.name,
            item: `${siteConfig.url}/blog/category/${category.slug}`,
          },
          {
            "@type": "ListItem",
            position: 4,
            name: subCategory.name,
            item: `${siteConfig.url}/blog/category/${category.slug}/${subCategory.slug}`,
          },
        ],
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

      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-2 text-xs text-[#6E6166]">
          <Link href="/" className="hover:text-[#D44D7A] hover:underline">
            Home
          </Link>
          <span>/</span>
          <Link href="/blog" className="hover:text-[#D44D7A] hover:underline">
            Blog
          </Link>
          <span>/</span>
          <Link
            href={`/blog/category/${category.slug}`}
            className="hover:text-[#D44D7A] hover:underline"
          >
            {category.name}
          </Link>
          <span>/</span>
          <span className="font-medium text-[#241A1E]">{subCategory.name}</span>
        </nav>

        <header className="mb-8 rounded-2xl border border-[#EFE0E5] bg-white p-6 shadow-2xs sm:p-8">
          <p className="inline-flex items-center gap-2 text-xs font-semibold text-[#B53762]">
            <span className="h-[2px] w-5 rounded-full bg-[#D44D7A]" />
            <span>{category.name}</span>
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-bold tracking-tight text-[#241A1E] sm:text-4xl">
            {subCategory.name}
          </h1>
          {subCategory.description && (
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#52464A] sm:text-base">
              {subCategory.description}
            </p>
          )}

          {/* Sibling Sub-Categories Switcher */}
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#F4E4EA] pt-5">
            <Link
              href={`/blog/category/${category.slug}`}
              className="rounded-full border border-[#EED6DF] bg-[#FFF8FA] px-3.5 py-1.5 text-xs font-medium text-[#4A3F43] transition-colors hover:border-[#D44D7A] hover:bg-[#FCE8EF] hover:text-[#8C2449]"
            >
              All {category.name} ({category.postCount})
            </Link>
            {category.children.map((sibling) => {
              const active = sibling.id === subCategory.id;
              return (
                <Link
                  key={sibling.id}
                  href={`/blog/category/${category.slug}/${sibling.slug}`}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[#D44D7A] font-semibold text-white"
                      : "border border-[#EED6DF] bg-[#FFF8FA] text-[#4A3F43] hover:border-[#D44D7A] hover:bg-[#FCE8EF] hover:text-[#8C2449]"
                  }`}
                >
                  {sibling.name} ({sibling.postCount})
                </Link>
              );
            })}
          </div>
        </header>

        {posts.length === 0 ? (
          <div className="rounded-2xl border border-[#EFE0E5] bg-white px-6 py-16 text-center">
            <p className="font-serif text-lg font-semibold text-[#241A1E]">
              No articles in {subCategory.name} yet
            </p>
            <p className="mt-1 text-sm text-[#64575C]">
              Check back soon for new tutorials — or browse other sub-categories in {category.name}.
            </p>
            <Link
              href={`/blog/category/${category.slug}`}
              className="mt-5 inline-flex rounded-full bg-[#D44D7A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#B53762]"
            >
              Back to {category.name}
            </Link>
          </div>
        ) : (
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
                      fill
                      priority={index < 3}
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                    />
                  </Link>
                )}
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center gap-1.5 text-[11.5px] text-[#6E6166]">
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-[#B53762]/75" strokeWidth={1.7} />
                    <span className="font-medium text-[#52464A]">By Muhammad Qadeer</span>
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
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#C23E6B] hover:text-[#9E2F57]"
                    >
                      <span>Read article</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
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
