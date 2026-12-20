import Image from "next/image";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import { ExternalLink } from "lucide-react";
import { formatIDR } from "@/lib/currency";
import { parseStudioContentBlocks } from "./markdown-utils";
import type { StudioProductItem } from "./types";

const richSanitizeSchema = {
  ...defaultSchema,
  tagNames: [
    ...(defaultSchema.tagNames ?? []),
    "u",
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
    "figure",
    "figcaption",
  ],
  attributes: {
    ...defaultSchema.attributes,
    "*": [...(defaultSchema.attributes?.["*"] ?? []), "style", "className"],
    a: [...(defaultSchema.attributes?.a ?? []), "rel", "target", "title"],
    img: [...(defaultSchema.attributes?.img ?? []), "alt", "title", "loading", "decoding"],
    th: [...(defaultSchema.attributes?.th ?? []), "colSpan", "rowSpan", "style"],
    td: [...(defaultSchema.attributes?.td ?? []), "colSpan", "rowSpan", "style"],
  },
};

interface BlogArticleRendererProps {
  content: string;
  articleTitle: string;
  storeName: string;
  productsBySlug?: Record<string, StudioProductItem>;
}

/**
 * Isolated renderer for Blog Studio articles.
 * Supports:
 * - Tiptap WYSIWYG HTML (headings, tables, text alignment, underline, links, images)
 * - Legacy Markdown articles
 * - Inline affiliate links (rel="sponsored noopener noreferrer")
 * - [[affiliate:Title|URL|Button|Note]] affiliate recommendation blocks
 * - [[product:slug]] embedded YarnCraftCo store product cards
 */
export function BlogArticleRenderer({
  content,
  articleTitle,
  storeName,
  productsBySlug = {},
}: BlogArticleRendererProps) {
  const blocks = parseStudioContentBlocks(content);

  if (blocks.length === 0) {
    return <p className="text-sm text-[#6B7280]">No content yet.</p>;
  }

  return (
    <div className="space-y-6">
      {blocks.map((block, index) => {
        if (block.type === "product") {
          const product = productsBySlug[block.slug];
          if (!product) {
            return (
              <div
                key={`prod-missing-${index}`}
                className="rounded-lg border border-dashed border-[#D1D5DB] bg-[#FAFAFA] px-4 py-3 text-xs text-[#6B7280]"
              >
                Embedded Store Product: <span className="font-mono">{block.slug}</span>
              </div>
            );
          }

          const finalPrice = product.salePriceIDR ?? product.priceIDR;
          return (
            <aside
              key={`prod-${product.id}-${index}`}
              className="not-prose my-6 overflow-hidden rounded-lg border border-[#E5E7EB] bg-[#F7F5F2] p-4"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                From Our Store
              </p>
              <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center">
                <Link
                  href={`/products/${product.slug}`}
                  className="relative aspect-[4/3] w-full shrink-0 overflow-hidden rounded-md border border-[#E5E7EB] bg-white sm:w-36"
                >
                  <Image
                    src={product.image}
                    alt={`${product.title} — ${storeName}`}
                    title={product.title}
                    fill
                    sizes="(max-width: 640px) 100vw, 144px"
                    className="object-cover"
                  />
                </Link>
                <div className="min-w-0 flex-1 space-y-1">
                  <Link
                    href={`/products/${product.slug}`}
                    className="block font-serif text-base font-semibold text-[#111827] hover:underline"
                  >
                    {product.title}
                  </Link>
                  <p className="line-clamp-2 text-xs text-[#595959]">{product.shortDescription}</p>
                  <div className="flex flex-wrap items-center gap-3 pt-1.5">
                    <span className="text-sm font-bold text-[#111827]">
                      {formatIDR(finalPrice)}
                    </span>
                    {product.salePriceIDR && (
                      <span className="text-xs text-[#6B7280] line-through">
                        {formatIDR(product.priceIDR)}
                      </span>
                    )}
                    <Link
                      href={`/products/${product.slug}`}
                      className="ml-auto inline-flex items-center justify-center rounded-md bg-[#111827] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1F2937]"
                    >
                      View Product
                    </Link>
                  </div>
                </div>
              </div>
            </aside>
          );
        }

        if (block.type === "affiliate") {
          return (
            <aside
              key={`aff-${index}`}
              className="not-prose my-6 flex flex-col justify-between gap-4 rounded-lg border border-[#E5E7EB] bg-white p-4 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 space-y-1">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">
                  Recommended Link (Affiliate)
                </p>
                <p className="text-sm font-semibold text-[#111827]">{block.title}</p>
                {block.note && <p className="text-xs text-[#595959]">{block.note}</p>}
              </div>
              <a
                href={block.url}
                target="_blank"
                rel="sponsored noopener noreferrer"
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md bg-[#111827] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1F2937]"
              >
                <span>{block.buttonLabel}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </aside>
          );
        }

        return (
          <div
            key={`md-${index}`}
            className="prose prose-base max-w-none break-words text-[#222222] prose-headings:font-serif prose-headings:text-[#111827] prose-a:font-medium prose-a:text-[#D44D7A] prose-a:underline [&_table]:my-6 [&_table]:w-full [&_table]:border-collapse [&_table]:overflow-x-auto [&_table]:border [&_table]:border-[#D1D5DB] [&_td]:border [&_td]:border-[#D1D5DB] [&_td]:px-3 [&_td]:py-2 [&_th]:border [&_th]:border-[#D1D5DB] [&_th]:bg-[#F9FAFB] [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-semibold"
          >
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              rehypePlugins={[rehypeRaw, [rehypeSanitize, richSanitizeSchema]]}
              components={{
                a: ({ href, title, rel, children }) => {
                  const linkHref = typeof href === "string" ? href : "#";
                  const isExternal =
                    linkHref.startsWith("http://") || linkHref.startsWith("https://");
                  const isAffiliate =
                    title?.toLowerCase() === "sponsored" ||
                    (typeof rel === "string" && rel.includes("sponsored"));
                  return (
                    <a
                      href={linkHref}
                      title={isAffiliate ? "Affiliate link" : title}
                      target={isExternal ? "_blank" : undefined}
                      rel={
                        isAffiliate
                          ? "sponsored noopener noreferrer"
                          : isExternal
                            ? "noopener noreferrer"
                            : undefined
                      }
                    >
                      {children}
                    </a>
                  );
                },
                img: ({ src, alt, title }) => {
                  const imgSrc = typeof src === "string" ? src : "";
                  if (!imgSrc) return null;
                  const cleanAlt = alt?.trim() || `${articleTitle} — ${storeName}`;
                  return (
                    <figure className="my-6">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imgSrc}
                        alt={cleanAlt}
                        title={title || cleanAlt}
                        loading="lazy"
                        decoding="async"
                        className="w-full rounded-lg border border-[#E5E7EB] object-cover"
                      />
                      {alt?.trim() && (
                        <figcaption className="mt-2 text-center text-xs text-[#6B7280]">
                          {alt.trim()}
                        </figcaption>
                      )}
                    </figure>
                  );
                },
              }}
            >
              {block.value}
            </ReactMarkdown>
          </div>
        );
      })}
    </div>
  );
}
