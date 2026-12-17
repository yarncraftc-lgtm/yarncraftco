"use client";

import Image from "next/image";
import Link from "next/link";
import { Heart, ShoppingBag, Star } from "lucide-react";
import { formatIDR } from "@/lib/currency";
import { getEffectivePrice, type ShopSaleConfig } from "@/lib/pricing";
import type { PublicProduct } from "@/lib/serializers";

export type ProductRatingSummary = {
  avg: number;
  count: number;
};

interface EtsyProductCardProps {
  product: PublicProduct;
  storeName: string;
  shopSale?: ShopSaleConfig | null;
  ratingSummary?: ProductRatingSummary;
  isFavorite: boolean;
  onToggleFavorite: (productId: string) => void;
  onQuickView?: (product: PublicProduct) => void;
  onAddToCart?: (product: PublicProduct) => void;
  priority?: boolean;
}

export function EtsyProductCard({
  product,
  storeName,
  shopSale,
  ratingSummary,
  isFavorite,
  onToggleFavorite,
  onQuickView,
  onAddToCart,
  priority = false,
}: EtsyProductCardProps) {
  const { effectivePriceIDR, originalPriceIDR, discountPercent } = getEffectivePrice(
    product,
    shopSale,
  );

  const rawImage = product.images[0] ?? "/placeholder.svg";
  const cardImageSrc =
    rawImage.startsWith("/api/media/") && !rawImage.includes("?")
      ? `${rawImage}?w=480`
      : rawImage;

  return (
    <article
      className={`group flex flex-col ${
        priority ? "" : "[content-visibility:auto] [contain-intrinsic-size:auto_280px]"
      }`}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-md border border-[#E5E7EB] bg-[#F7F5F2]">
        <Link href={`/products/${product.slug}`} className="block h-full w-full">
          <Image
            src={cardImageSrc}
            alt={product.title}
            fill
            priority={priority}
            fetchPriority={priority ? "high" : "auto"}
            sizes="(max-width: 640px) 48vw, (max-width: 1024px) 32vw, 24vw"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        </Link>

        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onToggleFavorite(product.id);
          }}
          aria-label={
            isFavorite
              ? `Remove ${product.title} from favorites`
              : `Save ${product.title} to favorites`
          }
          aria-pressed={isFavorite}
          className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-md bg-white/95 text-[#222222] shadow-sm transition-colors hover:bg-white"
        >
          <Heart className={`h-3.5 w-3.5 ${isFavorite ? "fill-[#C2593F] text-[#C2593F]" : ""}`} />
        </button>
      </div>

      <div className="mt-2 flex flex-1 flex-col space-y-1">
        <Link
          href={`/products/${product.slug}`}
          className="line-clamp-2 text-[13px] font-medium leading-snug text-[#222222] hover:underline sm:text-sm"
        >
          {product.title}
        </Link>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#595959]">
          <span className="truncate">{storeName}</span>
          {ratingSummary && ratingSummary.count > 0 && (
            <span className="inline-flex items-center gap-0.5 font-medium text-[#222222]">
              <Star className="h-3 w-3 fill-[#222222] text-[#222222]" />
              {ratingSummary.avg.toFixed(1)}
              <span className="font-normal text-[#595959]">({ratingSummary.count})</span>
            </span>
          )}
          {product.viewCount > 0 && (
            <span className="font-medium text-[#15803D]">
              {product.viewCount.toLocaleString("en-US")}{" "}
              {product.viewCount === 1 ? "view" : "views"}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-baseline gap-1.5 pt-0.5">
          <span className="text-sm font-bold text-[#222222] sm:text-base">
            {formatIDR(effectivePriceIDR)}
          </span>
          {discountPercent && (
            <>
              <span className="text-[11px] text-[#757575] line-through">
                {formatIDR(originalPriceIDR)}
              </span>
              <span className="text-[11px] font-semibold text-[#15803D]">
                {discountPercent}% off
              </span>
            </>
          )}
        </div>

        {(onQuickView || onAddToCart) && (
          <div className="mt-auto flex items-center gap-1.5 pt-2">
            {onAddToCart && (
              <button
                type="button"
                onClick={() => onAddToCart(product)}
                aria-label={`Add ${product.title} to cart`}
                className="inline-flex h-8 w-full flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-[#222222] px-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#3a3a3a] active:scale-[0.98]"
              >
                <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">Add to cart</span>
              </button>
            )}
            {onQuickView && (
              <button
                type="button"
                onClick={() => onQuickView(product)}
                className="hidden h-8 shrink-0 items-center justify-center whitespace-nowrap rounded-md border border-[#D4D4D4] bg-white px-2.5 text-xs font-medium text-[#222222] transition-colors hover:border-[#222222] sm:inline-flex"
              >
                Quick view
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
