import type { Metadata } from "next";
import { preload } from "react-dom";
import { prisma } from "@/lib/prisma";
import type { PublicProduct } from "@/lib/serializers";
import { getCachedPublicSettings } from "@/lib/settings-cache";
import { isShopSaleActive } from "@/lib/pricing";
import { Storefront } from "@/components/storefront/storefront";
import { siteConfig } from "@/config/site";
import type { ProductRatingSummary } from "@/components/storefront/product-card";

export const revalidate = 60;

function parseStringArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const [settings, productCount] = await Promise.all([
    getCachedPublicSettings().catch(() => null),
    prisma.product.count({ where: { isActive: true, deletedAt: null } }).catch(() => 0),
  ]);

  const storeName = settings?.storeName || siteConfig.name;
  const saleActive = isShopSaleActive(settings?.shopSale);

  const saleSuffix =
    saleActive && settings?.shopSale?.percent
      ? ` — ${settings.shopSale.percent}% Off Storewide Sale`
      : "";
  const description = `Shop ${productCount > 0 ? `${productCount}+ ` : ""}curated digital downloads, crochet patterns, amigurumi PDFs, and creative kits at ${storeName}${saleSuffix}. Instant access right after checkout.`;

  return {
    title: `Shop — Digital Crochet Patterns${saleSuffix}`,
    description,
    alternates: { canonical: "/shop" },
    openGraph: {
      title: `Shop | ${storeName}${saleSuffix}`,
      description,
      url: `${siteConfig.url}/shop`,
      siteName: storeName,
      type: "website",
      images: [{ url: siteConfig.ogImage, width: 1200, height: 630, alt: storeName }],
    },
    twitter: {
      card: "summary_large_image",
      title: `Shop | ${storeName}${saleSuffix}`,
      description,
      images: [siteConfig.ogImage],
    },
  };
}

export default async function ShopPage() {
  const [productRecords, settings, reviewGroups] = await Promise.all([
    prisma.product
      .findMany({
        where: { isActive: true, deletedAt: null },
        orderBy: { createdAt: "desc" },
        take: 200,
        select: {
          id: true,
          slug: true,
          title: true,
          shortDescription: true,
          priceIDR: true,
          salePriceIDR: true,
          images: true,
          isActive: true,
          viewCount: true,
          tags: true,
          createdAt: true,
          updatedAt: true,
        },
      })
      .catch(() => []),
    getCachedPublicSettings().catch(() => null),
    prisma.review
      .groupBy({
        by: ["productId"],
        where: { isApproved: true },
        _avg: { rating: true },
        _count: { _all: true },
      })
      .catch(() => []),
  ]);

  const products: PublicProduct[] = productRecords.map((record) => {
    const allImages = parseStringArray(record.images);
    return {
      id: record.id,
      slug: record.slug,
      title: record.title,
      shortDescription: record.shortDescription,
      description: "",
      priceIDR: record.priceIDR,
      salePriceIDR: record.salePriceIDR,
      images: allImages.slice(0, 1),
      seoTitle: null,
      seoDescription: null,
      isActive: record.isActive,
      viewCount: record.viewCount,
      tags: parseStringArray(record.tags),
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  });

  // Emit <link rel="preload" as="image"> for the first 8 shop product covers
  for (const product of products.slice(0, 8)) {
    const raw = product.images[0];
    if (!raw) continue;
    const href =
      raw.startsWith("/api/media/") && !raw.includes("?") ? `${raw}?w=480` : raw;
    preload(href, { as: "image", fetchPriority: "high" });
  }

  const ratingsByProductId: Record<string, ProductRatingSummary> = {};
  for (const group of reviewGroups) {
    if (group._count._all > 0 && group._avg.rating !== null) {
      ratingsByProductId[group.productId] = {
        avg: group._avg.rating,
        count: group._count._all,
      };
    }
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "OnlineStore",
        "@id": `${siteConfig.url}/shop#store`,
        name: `${settings?.storeName ?? siteConfig.name} Shop`,
        url: `${siteConfig.url}/shop`,
        description: siteConfig.description,
        logo: {
          "@type": "ImageObject",
          url: `${siteConfig.url}/apple-icon`,
          width: 180,
          height: 180,
        },
        ...(settings?.contactEmail ? { email: settings.contactEmail } : {}),
      },
      {
        "@type": "ItemList",
        name: `${settings?.storeName ?? siteConfig.name} Digital Pattern Catalog`,
        numberOfItems: products.length,
        itemListElement: products.slice(0, 50).map((product, index) => {
          const img = product.images[0];
          const absImg = img
            ? img.startsWith("http")
              ? img
              : `${siteConfig.url}${img.startsWith("/") ? "" : "/"}${img}`
            : undefined;
          return {
            "@type": "ListItem",
            position: index + 1,
            url: `${siteConfig.url}/products/${product.slug}`,
            name: product.title,
            ...(absImg ? { image: absImg } : {}),
          };
        }),
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Storefront
        products={products}
        settings={settings}
        ratingsByProductId={ratingsByProductId}
      />
    </>
  );
}
