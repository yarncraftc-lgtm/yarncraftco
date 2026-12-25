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

interface CategoryPageProps {
  params: Promise<{ category: string }>;
}

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { category: categorySlug } = await params;
  const cat = await prisma.blogCategory
    .findUnique({
      where: { slug: categorySlug },
      select: { name: true, description: true, parentId: true, isActive: true },
    })
    .catch(() => null);

  if (!cat || !cat.isActive || cat.parentId) {
    return { title: "Category Not Found", robots: { index: false, follow: false } };
  }

  const description =
    cat.description ||
    `Explore ${cat.name.toLowerCase()} tutorials, free guides, and creative articles on ${siteConfig.name}.`;

  return {
    title: `${cat.name} — Free Guides & Tutorials`,
    description,
    alternates: { canonical: `/blog/category/${categorySlug}` },
    openGraph: {
      title: `${cat.name} | ${siteConfig.name}`,
      description,
      url: `${siteConfig.url}/blog/category/${categorySlug}`,
      siteName: siteConfig.name,
      type: "website",
      images: [{ url: siteConfig.ogImage, width: 1200, height: 630, alt: cat.name }],
    },
  };
}

export default async function BlogCategoryPage({ params }: CategoryPageProps) {
  const { category: categorySlug } = await params;

  const [categoryTree, settings] = await Promise.all([
    getCachedBlogCategoryTree(),
    getCachedPublicSettings().catch(() => null),
  ]);

  const category = categoryTree.find((c) => c.slug === categorySlug);
  if (!category) {
    notFound();
  }

  const subIds = category.children.map((c) => c.id);
  const posts = await prisma.blogPost
    .findMany({
      where: {
        isPublished: true,
        OR: [
          { categoryId: category.id },
          ...(subIds.length > 0 ? [{ subCategoryId: { in: subIds } }] : []),
        ],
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
        subCategory: { select: { name: true, slug: true } },
      },
    })
    .catch(() => []);

  const storeName = settings?.storeName ?? siteConfig.name;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        name: `${category.name} — ${storeName}`,
        description: category.description || `${category.name} articles by ${storeName}.`,
        url: `${siteConfig.url}/blog/category/${category.slug}`,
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
          <span className="font-medium text-[#241A1E]">{category.name}</span>
        </nav>

        <header className="mb-8 rounded-2xl border border-[#EFE0E5] bg-white p-6 shadow-2xs sm:p-8">
          <p className="inline-flex items-center gap-2 text-xs font-semibold text-[#B53762]">
            <span className="h-[2px] w-5 rounded-full bg-[#D44D7A]" />
            <span>Blog Category</span>
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-bold tracking-tight text-[#241A1E] sm:text-4xl">
            {category.name}
          </h1>
          {category.description && (
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#52464A] sm:text-base">
              {category.description}
            </p>
          )}

          {/* Sub-Category Navigation Pills */}
          {category.children.length > 0 && (
            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#F4E4EA] pt-5">
              <span className="mr-1 text-xs font-semibold text-[#8A7B81]">Sub-categories:</span>
              <Link
                href={`/blog/category/${category.slug}`}
                className="rounded-full bg-[#D44D7A] px-3.5 py-1.5 text-xs font-semibold text-white"
              >
                All ({posts.length})
              </Link>
              {category.children.map((sub) => (
                <Link
                  key={sub.id}
                  href={`/blog/category/${category.slug}/${sub.slug}`}
                  className="rounded-full border border-[#EED6DF] bg-[#FFF8FA] px-3.5 py-1.5 text-xs font-medium text-[#4A3F43] transition-colors hover:border-[#D44D7A] hover:bg-[#FCE8EF] hover:text-[#8C2449]"
                >
                  {sub.name} ({sub.postCount})
                </Link>
              ))}
            </div>
          )}
        </header>

        {posts.length === 0 ? (
          <div className="rounded-2xl border border-[#EFE0E5] bg-white px-6 py-16 text-center">
            <p className="font-serif text-lg font-semibold text-[#241A1E]">
              No articles in {category.name} yet
            </p>
            <p className="mt-1 text-sm text-[#64575C]">
              New tutorials and guides are coming soon. Explore our other categories or visit the shop!
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link
                href="/"
                className="rounded-full bg-[#D44D7A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#B53762]"
              >
                Browse All Blogs
              </Link>
              <Link
                href="/shop"
                className="rounded-full border border-[#E7C2D0] bg-white px-5 py-2 text-xs font-semibold text-[#8C2449] hover:bg-[#FFF5F8]"
              >
                Visit Pattern Shop
              </Link>
            </div>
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
                  <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-[#6E6166]">
                    {post.subCategory && (
                      <Link
                        href={`/blog/category/${category.slug}/${post.subCategory.slug}`}
                        className="rounded-full bg-[#FCE8EF] px-2 py-0.5 text-[10px] font-semibold text-[#8C2449] hover:bg-[#F7D7E3]"
                      >
                        {post.subCategory.name}
                      </Link>
                    )}
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-[#B53762]/75" strokeWidth={1.7} />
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
