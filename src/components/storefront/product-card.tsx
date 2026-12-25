"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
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

  const [imgSrc, setImgSrc] = useState(cardImageSrc);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setImgSrc(cardImageSrc);
    setLoaded(false);
  }, [cardImageSrc]);

  return (
    <article className="group flex flex-col">
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-[#F2DCE4] bg-[#FCE8EF]/60">
        {!loaded && (
          <div
            aria-hidden="true"
            className="absolute inset-0 animate-pulse bg-gradient-to-r from-[#FCE8EF]/60 via-[#FFF5F8] to-[#FCE8EF]/60"
          />
        )}
        <Link href={`/products/${product.slug}`} className="block h-full w-full">
          <Image
            src={imgSrc}
            alt={product.title}
            fill
            priority={priority}
            loading="eager"
            decoding="async"
            fetchPriority={priority ? "high" : "auto"}
            sizes="(max-width: 640px) 48vw, (max-width: 1024px) 32vw, 24vw"
            onLoad={() => setLoaded(true)}
            onError={() => {
              if (imgSrc !== "/placeholder.svg") {
                setImgSrc("/placeholder.svg");
              }
              setLoaded(true);
            }}
            className={`object-cover transition-all duration-300 group-hover:scale-[1.03] ${
              loaded ? "opacity-100" : "opacity-0"
            }`}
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
          className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-[#241A1E] shadow-sm transition-colors hover:bg-[#FFF5F8]"
        >
          <Heart className={`h-3.5 w-3.5 ${isFavorite ? "fill-[#D44D7A] text-[#D44D7A]" : ""}`} />
        </button>
      </div>

      <div className="mt-2.5 flex flex-1 flex-col space-y-1 px-0.5">
        <Link
          href={`/products/${product.slug}`}
          className="line-clamp-2 text-[13px] font-medium leading-snug text-[#241A1E] transition-colors group-hover:text-[#D44D7A] sm:text-sm"
        >
          {product.title}
        </Link>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#595959]">
          <span className="truncate">{storeName}</span>
          {ratingSummary && ratingSummary.count > 0 && (
            <span className="inline-flex items-center gap-0.5 font-medium text-[#241A1E]">
              <Star className="h-3 w-3 fill-[#D44D7A] text-[#D44D7A]" />
              {ratingSummary.avg.toFixed(1)}
              <span className="font-normal text-[#595959]">({ratingSummary.count})</span>
            </span>
          )}
          {product.viewCount > 0 && (
            <span className="font-medium text-[#8C2449]">
              {product.viewCount.toLocaleString("en-US")}{" "}
              {product.viewCount === 1 ? "view" : "views"}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-baseline gap-1.5 pt-0.5">
          <span className="text-sm font-bold text-[#241A1E] sm:text-base">
            {formatIDR(effectivePriceIDR)}
          </span>
          {discountPercent && (
            <>
              <span className="text-[11px] text-[#757575] line-through">
                {formatIDR(originalPriceIDR)}
              </span>
              <span className="rounded-full bg-[#FCE8EF] px-1.5 py-0.5 text-[10px] font-semibold text-[#8C2449]">
                {discountPercent}% off
              </span>
            </>
          )}
        </div>

        {(onQuickView || onAddToCart) && (
          <div className="mt-auto flex items-center gap-1.5 pt-2.5">
            {onAddToCart && (
              <button
                type="button"
                onClick={() => onAddToCart(product)}
                aria-label={`Add ${product.title} to cart`}
                className="inline-flex h-8 w-full flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#D44D7A] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#B53762] active:scale-[0.98]"
              >
                <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">Add to cart</span>
              </button>
            )}
            {onQuickView && (
              <button
                type="button"
                onClick={() => onQuickView(product)}
                className="hidden h-8 shrink-0 items-center justify-center whitespace-nowrap rounded-full border border-[#F2DCE4] bg-white px-3 text-xs font-medium text-[#8C2449] transition-colors hover:border-[#D44D7A] hover:bg-[#FFF5F8] sm:inline-flex"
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
