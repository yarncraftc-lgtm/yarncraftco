import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { subHours } from "date-fns";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";
import { prisma } from "@/lib/prisma";
import { toPublicProduct } from "@/lib/serializers";
import { getCachedPublicSettings } from "@/lib/settings-cache";
import { getEffectivePrice } from "@/lib/pricing";
import { siteConfig } from "@/config/site";
import {
  EtsyProductDetail,
  type PublicReview,
} from "@/components/storefront/product-detail-client";
import type { ProductRatingSummary } from "@/components/storefront/product-card";

export const revalidate = 60;

const getProductBySlug = cache(async (slug: string) => {
  return prisma.product.findUnique({ where: { slug } });
});

export async function generateStaticParams() {
  try {
    const products = await prisma.product.findMany({
      where: { isActive: true, deletedAt: null },
      select: { slug: true },
      take: 60,
    });
    return products.map((p) => ({ slug: p.slug }));
  } catch {
    return [];
  }
}

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);

  if (!product || !product.isActive || product.deletedAt) {
    return {
      title: "Product not found",
      robots: { index: false, follow: false },
    };
  }

  const normalized = toPublicProduct(product);
  const rawTitle = (normalized.seoTitle || normalized.title).trim();
  const title = rawTitle.replace(/\s*[|—–-]\s*(sewvelvet|yarncraftco)\s*$/i, "").trim();
  const description = normalized.seoDescription || normalized.shortDescription;
  const rawImage = normalized.images[0] || siteConfig.ogImage;
  const image = rawImage.startsWith("http")
    ? rawImage
    : `${siteConfig.url}${rawImage.startsWith("/") ? "" : "/"}${rawImage}`;
  const canonicalPath = `/products/${normalized.slug}`;
  const effectivePrice = normalized.salePriceIDR ?? normalized.priceIDR;

  return {
    title,
    description,
    keywords: [
      normalized.title,
      ...normalized.tags,
      "PDF pattern",
      "crochet pattern",
      "sewing pattern",
      "instant digital download",
      siteConfig.name,
    ],
    alternates: {
      canonical: canonicalPath,
    },
    other: {
      "product:price:amount": String(effectivePrice),
      "product:price:currency": "USD",
      "og:price:amount": String(effectivePrice),
      "og:price:currency": "USD",
      "product:availability": "in stock",
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
    openGraph: {
      title,
      description,
      url: `${siteConfig.url}${canonicalPath}`,
      siteName: siteConfig.name,
      locale: siteConfig.locale,
      type: "website",
      images: [
        {
          url: image,
          width: 1200,
          height: 900,
          alt: normalized.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const since22h = subHours(new Date(), 22);

  const [productRecord, settings, relatedRecords] = await Promise.all([
    getProductBySlug(slug),
    getCachedPublicSettings(),
    prisma.product.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        slug: { not: slug },
      },
      orderBy: { createdAt: "desc" },
      take: 4,
    }),
  ]);

  if (!productRecord || !productRecord.isActive || productRecord.deletedAt) {
    notFound();
  }

  const relatedIds = relatedRecords.map((r) => r.id);

  const [reviewRows, recent22hSales, relatedReviewGroups] = await Promise.all([
    prisma.review.findMany({
      where: { productId: productRecord.id, isApproved: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.orderItem.count({
      where: {
        productId: productRecord.id,
        order: {
          status: "paid",
          createdAt: { gte: since22h },
        },
      },
    }),
    relatedIds.length > 0
      ? prisma.review.groupBy({
          by: ["productId"],
          where: { productId: { in: relatedIds }, isApproved: true },
          _avg: { rating: true },
          _count: { _all: true },
        })
      : Promise.resolve([]),
  ]);

  const isSignedIn = false;
  const canReview = false;
  const hasReviewed = false;

  const relatedRatings: Record<string, ProductRatingSummary> = {};
  for (const group of relatedReviewGroups) {
    if (group._count._all > 0 && group._avg.rating !== null) {
      relatedRatings[group.productId] = {
        avg: group._avg.rating,
        count: group._count._all,
      };
    }
  }

  const product = toPublicProduct(productRecord);
  const relatedProducts = relatedRecords.map((record) => {
    const pub = toPublicProduct(record);
    return { ...pub, description: "", images: pub.images.slice(0, 1) };
  });
  const storeName = settings?.storeName ?? siteConfig.name;
  const { effectivePriceIDR } = getEffectivePrice(product, settings?.shopSale);

  const initialReviews: PublicReview[] = reviewRows.map((r) => ({
    id: r.id,
    authorName: r.authorName,
    rating: r.rating,
    comment: r.comment,
    isVerified: r.isVerified,
    createdAt: r.createdAt.toISOString(),
  }));

  const reviewCount = initialReviews.length;
  const ratingAverage =
    reviewCount > 0
      ? Number(
          (initialReviews.reduce((acc, r) => acc + r.rating, 0) / reviewCount).toFixed(2),
        )
      : null;

  const productUrl = `${siteConfig.url}/products/${product.slug}`;
  const absoluteImages = (product.images.length > 0 ? product.images : [siteConfig.ogImage]).map(
    (img) => (img.startsWith("http") ? img : `${siteConfig.url}${img.startsWith("/") ? "" : "/"}${img}`),
  );
  const priceValidUntil = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const productJsonLd: Record<string, unknown> = {
    "@type": "Product",
    "@id": `${productUrl}#product`,
    name: product.title,
    description: product.seoDescription || product.shortDescription,
    sku: product.id,
    mpn: product.slug,
    category: product.tags.join(", ") || "Digital Patterns",
    image: absoluteImages,
    url: productUrl,
    brand: {
      "@type": "Brand",
      name: storeName,
    },
    offers: {
      "@type": "Offer",
      priceCurrency: "USD",
      price: effectivePriceIDR,
      priceValidUntil,
      availability: "https://schema.org/InStock",
      itemCondition: "https://schema.org/NewCondition",
      url: productUrl,
      seller: {
        "@type": "Organization",
        name: storeName,
        url: siteConfig.url,
      },
      shippingDetails: {
        "@type": "OfferShippingDetails",
        shippingRate: {
          "@type": "MonetaryAmount",
          value: 0,
          currency: "USD",
        },
        shippingDestination: {
          "@type": "DefinedRegion",
          addressCountry: "US",
        },
        deliveryTime: {
          "@type": "ShippingDeliveryTime",
          handlingTime: {
            "@type": "QuantitativeValue",
            minValue: 0,
            maxValue: 0,
            unitCode: "DAY",
          },
          transitTime: {
            "@type": "QuantitativeValue",
            minValue: 0,
            maxValue: 0,
            unitCode: "DAY",
          },
        },
      },
      hasMerchantReturnPolicy: {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "US",
        returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted",
        merchantReturnLink: `${siteConfig.url}/refund-policy`,
      },
    },
  };

  if (reviewCount > 0 && ratingAverage !== null) {
    productJsonLd.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: ratingAverage,
      reviewCount,
      bestRating: 5,
      worstRating: 1,
    };
    productJsonLd.review = initialReviews.slice(0, 10).map((r) => ({
      "@type": "Review",
      author: {
        "@type": "Person",
        name: r.authorName,
      },
      reviewRating: {
        "@type": "Rating",
        ratingValue: r.rating,
        bestRating: 5,
        worstRating: 1,
      },
      reviewBody: r.comment,
      datePublished: r.createdAt.slice(0, 10),
    }));
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: siteConfig.url },
          ...(product.tags[0]
            ? [
                {
                  "@type": "ListItem",
                  position: 2,
                  name: product.tags[0],
                  item: `${siteConfig.url}/?tag=${encodeURIComponent(product.tags[0])}`,
                },
                {
                  "@type": "ListItem",
                  position: 3,
                  name: product.title,
                  item: productUrl,
                },
              ]
            : [
                {
                  "@type": "ListItem",
                  position: 2,
                  name: product.title,
                  item: productUrl,
                },
              ]),
        ],
      },
      productJsonLd,
      {
        "@type": "FAQPage",
        mainEntity: [
          {
            "@type": "Question",
            name: `How do I receive ${product.title} after purchase?`,
            acceptedAnswer: {
              "@type": "Answer",
              text: "Your digital PDF pattern is delivered immediately after checkout via your order confirmation page and email with a secure download link.",
            },
          },
          {
            "@type": "Question",
            name: "Is this a physical item or a digital PDF download?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "This is an instant digital download (PDF pattern). No physical item is shipped, so there are zero shipping fees and immediate worldwide access.",
            },
          },
          {
            "@type": "Question",
            name: "How many times can I download my pattern files?",
            acceptedAnswer: {
              "@type": "Answer",
              text: `Each order includes up to ${settings?.policy?.maxDownloads ?? 3} secure downloads valid for ${settings?.policy?.downloadExpiryHours ?? 72} hours, and you can also access your purchases anytime from your account page.`,
            },
          },
        ],
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <EtsyProductDetail
        product={product}
        renderedDescription={
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            rehypePlugins={[rehypeRaw, rehypeSanitize]}
          >
            {product.description}
          </ReactMarkdown>
        }
        initialReviews={initialReviews}
        recent22hSales={recent22hSales}
        isSignedIn={isSignedIn}
        canReview={canReview}
        hasReviewed={hasReviewed}
        relatedProducts={relatedProducts}
        relatedRatings={relatedRatings}
        settings={settings}
      />
    </>
  );
}
