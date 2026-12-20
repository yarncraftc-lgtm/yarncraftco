"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ShoppingBag } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { formatIDR } from "@/lib/currency";
import type { PublicProduct, PublicSettings } from "@/lib/serializers";
import {
  EtsyFooter,
  EtsyHeader,
  MobileIosBottomNav,
} from "@/components/storefront/storefront-chrome";
import {
  EtsyProductCard,
  type ProductRatingSummary,
} from "@/components/storefront/product-card";
import { useFavorites } from "@/components/storefront/use-favorites";
import { useCart } from "@/components/storefront/cart-provider";

type SortMode = "newest" | "price-asc" | "price-desc" | "on-sale";

interface StorefrontProps {
  products: PublicProduct[];
  settings: PublicSettings | null;
  ratingsByProductId?: Record<string, ProductRatingSummary>;
  initialQuery?: string;
  initialTag?: string | null;
  initialFavoritesOnly?: boolean;
  focusSearch?: boolean;
}

export function Storefront({
  products,
  settings,
  ratingsByProductId = {},
  initialQuery = "",
  initialTag = null,
  initialFavoritesOnly = false,
  focusSearch = false,
}: StorefrontProps) {
  const [search, setSearch] = useState(initialQuery);
  const [activeTag, setActiveTag] = useState<string | null>(initialTag);
  const [sortBy, setSortBy] = useState<SortMode>("newest");
  const [onlyFavorites, setOnlyFavorites] = useState(initialFavoritesOnly);
  const [detailProduct, setDetailProduct] = useState<PublicProduct | null>(null);

  const { favoriteIds, toggleFavorite, isFavorite } = useFavorites();
  const {
    addItem,
    openCheckoutForProduct,
    setActiveGateway,
    setShopSale,
  } = useCart();

  const activeGateway = settings?.activeGateway ?? "manual-qris";
  const storeName = settings?.storeName ?? "YarnCraftCo";

  useEffect(() => {
    setActiveGateway(activeGateway);
    setShopSale(settings?.shopSale ?? null);
  }, [activeGateway, setActiveGateway, setShopSale, settings?.shopSale]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const q = params.get("q");
    const tag = params.get("tag");
    const fav = params.get("favorites");
    const focus = params.get("focus");
    if (q) setSearch(q);
    if (tag) setActiveTag(tag);
    if (fav === "1") setOnlyFavorites(true);
    if (focus === "search" || focusSearch) {
      const input = document.getElementById("store-search-input") as HTMLInputElement | null;
      input?.focus();
    }
  }, [focusSearch]);

  const tagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    products.forEach((product) => {
      product.tags.forEach((tag) => {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      });
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 8);
  }, [products]);

  const categories = useMemo(() => tagCounts.map(([tag]) => tag), [tagCounts]);

  const filteredProducts = useMemo(() => {
    const matched = products.filter((product) => {
      const matchesSearch = [
        product.title,
        product.shortDescription,
        product.tags.join(" "),
      ]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase());

      const matchesTag = activeTag ? product.tags.includes(activeTag) : true;
      const matchesFav = onlyFavorites ? isFavorite(product.id) : true;

      return matchesSearch && matchesTag && matchesFav;
    });

    const copy = [...matched];
    if (sortBy === "price-asc") {
      copy.sort((a, b) => (a.salePriceIDR ?? a.priceIDR) - (b.salePriceIDR ?? b.priceIDR));
    } else if (sortBy === "price-desc") {
      copy.sort((a, b) => (b.salePriceIDR ?? b.priceIDR) - (a.salePriceIDR ?? a.priceIDR));
    } else if (sortBy === "on-sale") {
      copy.sort((a, b) => Number(Boolean(b.salePriceIDR)) - Number(Boolean(a.salePriceIDR)));
    }
    return copy;
  }, [products, search, activeTag, onlyFavorites, isFavorite, sortBy]);

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#FDF9FA] text-[#241A1E]">
      <EtsyHeader
        settings={settings}
        search={search}
        onSearchChange={setSearch}
        favoriteCount={favoriteIds.length}
        onlyFavorites={onlyFavorites}
        onToggleFavoritesFilter={() => setOnlyFavorites((prev) => !prev)}
      />

      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-3 py-3 sm:gap-6 sm:px-6 sm:py-6">
        {/* Boutique shop intro */}
        <section className="rounded-2xl border border-[#F4CAD9] bg-gradient-to-br from-[#FFF5F8] via-white to-[#FCE8EF]/70 px-5 py-5 sm:px-8 sm:py-7">
          <span className="inline-flex items-center rounded-full bg-[#FCE8EF] px-3 py-1 text-[11px] font-semibold text-[#8C2449]">
            {storeName} Pattern Shop
          </span>
          <h1 className="mt-2 font-serif text-2xl font-bold tracking-tight text-[#241A1E] sm:text-3xl">
            Digital Crochet Patterns &amp; Creative Downloads
          </h1>
          <p className="mt-1 text-xs text-[#595959] sm:text-sm">
            Instant PDF &amp; digital file delivery immediately after checkout.
          </p>
        </section>

        {/* Category filters + sort bar */}
        <section id="catalog" className="space-y-4">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-baseline justify-between gap-2 sm:block">
              <h2 className="text-base font-semibold text-[#241A1E] sm:font-serif sm:text-xl">
                {onlyFavorites
                  ? "Saved Favorites"
                  : activeTag
                    ? `Category: ${activeTag}`
                    : "All Digital Patterns"}
              </h2>
              <p className="text-xs text-[#595959]">
                {filteredProducts.length} of {products.length} items
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="sort-select" className="text-xs font-medium text-[#595959]">
                Sort:
              </label>
              <select
                id="sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortMode)}
                className="rounded-full border border-[#F2DCE4] bg-white px-3 py-1.5 text-xs font-medium text-[#241A1E] focus:border-[#D44D7A] focus:outline-none sm:text-sm"
              >
                <option value="newest">Newest</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="on-sale">On Sale</option>
              </select>
            </div>
          </div>

          <div className="flex flex-nowrap items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setActiveTag(null)}
              className={`shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
                activeTag === null
                  ? "border-[#D44D7A] bg-[#D44D7A] text-white shadow-2xs"
                  : "border-[#F2DCE4] bg-white text-[#241A1E] hover:border-[#D44D7A] hover:bg-[#FFF5F8]"
              }`}
            >
              All ({products.length})
            </button>
            {tagCounts.map(([tag, count]) => (
              <button
                key={tag}
                type="button"
                onClick={() => setActiveTag(activeTag === tag ? null : tag)}
                className={`shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium capitalize transition-colors ${
                  activeTag === tag
                    ? "border-[#D44D7A] bg-[#D44D7A] text-white shadow-2xs"
                    : "border-[#F2DCE4] bg-white text-[#241A1E] hover:border-[#D44D7A] hover:bg-[#FFF5F8]"
                }`}
              >
                {tag} ({count})
              </button>
            ))}
          </div>

          {/* 2-to-4 column minimal marketplace grid */}
          <div className="grid grid-cols-2 gap-x-2.5 gap-y-5 sm:gap-x-4 sm:gap-y-6 md:grid-cols-3 lg:grid-cols-4">
            {filteredProducts.map((product, index) => (
              <EtsyProductCard
                key={product.id}
                product={product}
                storeName={storeName}
                shopSale={settings?.shopSale}
                ratingSummary={ratingsByProductId[product.id]}
                isFavorite={isFavorite(product.id)}
                onToggleFavorite={toggleFavorite}
                onQuickView={setDetailProduct}
                onAddToCart={(item) => addItem(item, { openDrawer: true })}
                priority={index < 4}
              />
            ))}
          </div>

          {filteredProducts.length === 0 && (
            <div className="rounded-2xl border border-dashed border-[#F4CAD9] bg-[#FFF5F8] p-10 text-center">
              <p className="font-medium text-[#241A1E]">
                {onlyFavorites
                  ? "You have not saved any favorites yet."
                  : "No products match your search."}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setActiveTag(null);
                  setOnlyFavorites(false);
                }}
                className="mt-3 rounded-full bg-[#D44D7A] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#B53762]"
              >
                Reset Filters
              </button>
            </div>
          )}
        </section>

      </main>

      <ProductQuickViewDialog
        product={detailProduct}
        storeName={storeName}
        onClose={() => setDetailProduct(null)}
        onAddToCart={() => {
          if (detailProduct) {
            setDetailProduct(null);
            addItem(detailProduct, { openDrawer: true });
          }
        }}
        onBuyNow={() => {
          if (detailProduct) {
            setDetailProduct(null);
            openCheckoutForProduct(detailProduct, activeGateway);
          }
        }}
      />

      <EtsyFooter settings={settings} />

      <MobileIosBottomNav
        favoriteCount={favoriteIds.length}
        onlyFavorites={onlyFavorites}
        onToggleFavorites={() => setOnlyFavorites((prev) => !prev)}
        categories={categories}
        activeCategory={activeTag}
        onSelectCategory={setActiveTag}
      />
    </div>
  );
}

function ProductQuickViewDialog({
  product,
  storeName,
  onClose,
  onAddToCart,
  onBuyNow,
}: {
  product: PublicProduct | null;
  storeName: string;
  onClose: () => void;
  onAddToCart: () => void;
  onBuyNow: () => void;
}) {
  return (
    <Dialog open={Boolean(product)} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        {product && (
          <div className="space-y-5">
            <DialogHeader className="text-left">
              <div className="flex flex-wrap gap-1.5 pb-1">
                {product.tags.map((tag) => (
                  <Badge key={tag} variant="secondary" className="capitalize">
                    {tag}
                  </Badge>
                ))}
              </div>
              <DialogTitle className="pr-6 font-serif text-xl sm:text-2xl">
                {product.title}
              </DialogTitle>
              <p className="text-xs text-muted-foreground">By {storeName} - Instant download</p>
            </DialogHeader>

            <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border bg-[#F7F5F2]">
              <Image
                src={product.images[0] ?? "/placeholder.svg"}
                alt={product.title}
                fill
                sizes="(max-width: 768px) 100vw, 640px"
                className="object-cover"
              />
            </div>

            <p className="text-sm leading-relaxed text-[#4B5563]">
              {product.shortDescription}
            </p>
            <Separator />
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-2xl font-bold text-[#222222]">
                  {formatIDR(product.salePriceIDR ?? product.priceIDR)}
                </p>
                {product.salePriceIDR && (
                  <p className="text-sm text-muted-foreground line-through">
                    {formatIDR(product.priceIDR)}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button variant="outline" className="rounded-full" asChild>
                  <Link href={`/products/${product.slug}`}>View Full Listing</Link>
                </Button>
                <Button variant="outline" className="rounded-full" onClick={onBuyNow}>
                  Buy it now
                </Button>
                <Button
                  size="lg"
                  className="gap-1.5 rounded-full bg-[#222222] text-white hover:bg-[#3a3a3a]"
                  onClick={onAddToCart}
                >
                  <ShoppingBag className="h-4 w-4" />
                  <span>Add to cart</span>
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
