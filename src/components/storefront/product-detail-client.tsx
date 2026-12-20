"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useSession } from "next-auth/react";
import {
  CheckCircle2,
  ChevronDown,
  Download,
  Heart,
  Lock,
  Mail,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store,
} from "lucide-react";
import { toast } from "sonner";
import { formatIDR } from "@/lib/currency";
import { getEffectivePrice } from "@/lib/pricing";
import { trackViewItem } from "@/lib/analytics";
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

const AuthModal = dynamic(
  () => import("@/components/auth/auth-modal").then((m) => m.AuthModal),
  { ssr: false },
);

export interface PublicReview {
  id: string;
  authorName: string;
  rating: number;
  comment: string;
  isVerified: boolean;
  createdAt: string;
}

interface EtsyProductDetailProps {
  product: PublicProduct;
  renderedDescription?: ReactNode;
  initialReviews: PublicReview[];
  recent22hSales: number;
  isSignedIn: boolean;
  canReview: boolean;
  hasReviewed: boolean;
  relatedProducts: PublicProduct[];
  relatedRatings?: Record<string, ProductRatingSummary>;
  allCategories?: string[];
  settings: PublicSettings | null;
}

export function EtsyProductDetail({
  product,
  renderedDescription,
  initialReviews,
  recent22hSales,
  isSignedIn: initialIsSignedIn,
  canReview: initialCanReview,
  hasReviewed: initialHasReviewed,
  relatedProducts,
  relatedRatings = {},
  allCategories = [],
  settings,
}: EtsyProductDetailProps) {
  const { data: session } = useSession();
  const images = product.images.length > 0 ? product.images : ["/placeholder.svg"];
  const [activeIndex, setActiveIndex] = useState(0);
  const [openSection, setOpenSection] = useState<"details" | "delivery" | "seller" | null>("details");
  const [descExpanded, setDescExpanded] = useState(false);
  const [viewCount, setViewCount] = useState(product.viewCount);

  const [reviews, setReviews] = useState<PublicReview[]>(initialReviews);
  const [isSignedIn, setIsSignedIn] = useState(initialIsSignedIn);
  const [canReview, setCanReview] = useState(initialCanReview);
  const [hasReviewed, setHasReviewed] = useState(initialHasReviewed);
  const [reviewFormOpen, setReviewFormOpen] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [isSubmittingReview, setSubmittingReview] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<"signin" | "signup">("signin");

  const { favoriteIds, toggleFavorite, isFavorite } = useFavorites();
  const {
    addItem,
    openCheckoutForProduct,
    setActiveGateway,
    setShopSale,
  } = useCart();

  const activeGateway = settings?.activeGateway ?? "manual-qris";
  const storeName = settings?.storeName ?? "YarnCraftCo";
  const expiryHours = settings?.policy?.downloadExpiryHours ?? 72;
  const maxDownloads = settings?.policy?.maxDownloads ?? 3;
  const { effectivePriceIDR, originalPriceIDR, discountPercent, isShopSaleApplied } =
    getEffectivePrice(product, settings?.shopSale);

  useEffect(() => {
    setActiveGateway(activeGateway);
    setShopSale(settings?.shopSale ?? null);
  }, [activeGateway, setActiveGateway, setShopSale, settings?.shopSale]);

  // Resolve user review eligibility client-side so /products/[slug] stays 100% Edge-cached ISR
  useEffect(() => {
    if (!session?.user) {
      setIsSignedIn(false);
      setCanReview(false);
      return;
    }
    setIsSignedIn(true);
    let cancelled = false;
    fetch(`/api/products/${encodeURIComponent(product.slug)}/reviews?eligibility=1`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { isSignedIn?: boolean; canReview?: boolean; hasReviewed?: boolean } | null) => {
        if (cancelled || !data) return;
        setIsSignedIn(Boolean(data.isSignedIn));
        setCanReview(Boolean(data.canReview));
        setHasReviewed(Boolean(data.hasReviewed));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [product.slug, session?.user]);

  // Record product view once per visit (rate-limited per IP on server) + GA4 view_item
  useEffect(() => {
    const { effectivePriceIDR } = getEffectivePrice(product, settings?.shopSale);
    trackViewItem({
      item_id: product.id,
      item_name: product.title,
      price: effectivePriceIDR,
      item_category: product.tags[0] || "Crochet Pattern",
    });

    let active = true;
    fetch(`/api/products/${encodeURIComponent(product.slug)}/view`, { method: "POST" })
      .then((res) => res.json())
      .then((data: { counted?: boolean }) => {
        if (active && data.counted) {
          setViewCount((prev) => prev + 1);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [product, settings?.shopSale]);

  const reviewStats = useMemo(() => {
    const count = reviews.length;
    if (count === 0) {
      return { avg: 0, count: 0, breakdown: [0, 0, 0, 0, 0] };
    }
    const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
    const breakdown = [5, 4, 3, 2, 1].map(
      (star) => reviews.filter((r) => r.rating === star).length,
    );
    return { avg: sum / count, count, breakdown };
  }, [reviews]);

  const handleReviewSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmittingReview(true);
    try {
      const response = await fetch(`/api/products/${encodeURIComponent(product.slug)}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rating: reviewRating,
          comment: reviewComment,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to submit review");
      }

      const created = data as PublicReview;
      setReviews((prev) => [created, ...prev]);
      setHasReviewed(true);
      setReviewComment("");
      setReviewRating(5);
      setReviewFormOpen(false);
      toast.success("Thank you! Your verified review has been published.");
    } catch (error) {
      toast.error("Could not submit review", {
        description: error instanceof Error ? error.message : "Something went wrong",
      });
    } finally {
      setSubmittingReview(false);
    }
  };

  const fav = isFavorite(product.id);

  return (
    <div className="min-h-screen overflow-x-hidden bg-white text-[#222222]">
      <EtsyHeader settings={settings} favoriteCount={favoriteIds.length} />

      <main className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6 sm:py-8">
        <nav
          aria-label="Breadcrumb"
          className="mb-5 flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-[#595959] sm:text-sm"
        >
          <Link href="/" className="shrink-0 hover:text-[#222222] hover:underline">
            Home
          </Link>
          <span className="shrink-0">/</span>
          {product.tags[0] && (
            <>
              <Link
                href={`/?tag=${encodeURIComponent(product.tags[0])}`}
                className="shrink-0 capitalize hover:text-[#222222] hover:underline"
              >
                {product.tags[0]}
              </Link>
              <span className="shrink-0">/</span>
            </>
          )}
          <span className="min-w-0 max-w-full truncate font-medium text-[#222222]">
            {product.title}
          </span>
        </nav>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start lg:gap-x-12 lg:gap-y-10">
          {/* 1. Image Gallery (Mobile: 1st, Desktop: Left Column Row 1) */}
          <div className="order-1 min-w-0 lg:col-span-7 lg:col-start-1 lg:row-start-1">
            <div className="flex min-w-0 flex-col-reverse gap-3 sm:flex-row">
              {images.length > 1 && (
                <div className="flex max-w-full gap-2 overflow-x-auto pb-1 sm:w-[72px] sm:shrink-0 sm:flex-col sm:pb-0">
                  {images.map((src, idx) => (
                    <button
                      key={`${src}-${idx}`}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      aria-label={`View image ${idx + 1}`}
                      className={`relative h-[68px] w-[68px] shrink-0 overflow-hidden rounded-lg border-2 bg-[#F7F5F2] transition-all ${
                        idx === activeIndex
                          ? "border-[#222222]"
                          : "border-transparent opacity-65 hover:opacity-100"
                      }`}
                    >
                      <Image
                        src={src}
                        alt={`${product.title} thumbnail ${idx + 1}`}
                        fill
                        sizes="72px"
                        className="object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}

              <div className="relative aspect-[4/3] w-full flex-1 overflow-hidden rounded-lg border border-[#E5E7EB] bg-[#F7F5F2]">
                <Image
                  src={images[activeIndex] ?? "/placeholder.svg"}
                  alt={product.title}
                  fill
                  priority
                  fetchPriority="high"
                  quality={80}
                  sizes="(max-width: 1024px) 100vw, 58vw"
                  className="object-cover"
                />

                <button
                  type="button"
                  onClick={() => toggleFavorite(product.id)}
                  aria-label={fav ? "Remove from favorites" : "Save to favorites"}
                  aria-pressed={fav}
                  className="absolute top-3.5 right-3.5 flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-[#222222] shadow-md transition-transform hover:scale-105"
                >
                  <Heart className={`h-5 w-5 ${fav ? "fill-[#D44D7A] text-[#D44D7A]" : ""}`} />
                </button>
              </div>
            </div>
          </div>

          {/* 3. Verified Post-Purchase Customer Reviews (Mobile: 3rd after Buy Box, Desktop: Left Column Row 2) */}
          <section
            id="reviews"
            className="order-3 min-w-0 space-y-6 border-t border-[#EAEAEA] pt-8 lg:col-span-7 lg:col-start-1 lg:row-start-2"
          >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <h2 className="font-serif text-xl font-semibold text-[#222222] sm:text-2xl">
                      {reviewStats.count > 0
                        ? `${reviewStats.count} verified reviews`
                        : "Verified customer reviews"}
                    </h2>
                    {reviewStats.count > 0 && (
                      <span className="inline-flex items-center gap-1 text-base font-semibold text-[#222222]">
                        <Star className="h-4 w-4 fill-[#222222] text-[#222222]" />
                        {reviewStats.avg.toFixed(1)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#595959]">
                    Only verified buyers who purchased this digital item can submit a review.
                  </p>
                </div>

                {canReview && !hasReviewed && (
                  <button
                    type="button"
                    onClick={() => setReviewFormOpen((prev) => !prev)}
                    className="w-full rounded-full border border-[#222222] bg-white px-5 py-2 text-xs font-semibold text-[#222222] transition-colors hover:bg-[#F7F5F2] sm:w-auto"
                  >
                    {reviewFormOpen ? "Close form" : "Write a review"}
                  </button>
                )}
              </div>

              {/* Purchase-Gated Review Notice */}
              {!isSignedIn && (
                <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#EAEAEA] bg-[#F7F5F2] p-4 sm:flex-row sm:items-center">
                  <div className="flex items-start gap-2.5 text-xs text-[#595959]">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#222222]" />
                    <p>
                      Bought this digital product? Sign in or create an account with your purchase
                      email to write a verified review.
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthModalTab("signin");
                        setAuthModalOpen(true);
                      }}
                      className="rounded-full border border-[#222222] px-4 py-1.5 text-xs font-semibold text-[#222222] hover:bg-white"
                    >
                      Sign in
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthModalTab("signup");
                        setAuthModalOpen(true);
                      }}
                      className="rounded-full bg-[#222222] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#3a3a3a]"
                    >
                      Sign up
                    </button>
                  </div>
                </div>
              )}

              {isSignedIn && !canReview && (
                <div className="flex items-center gap-2 rounded-xl border border-[#EAEAEA] bg-[#F7F5F2] px-4 py-3 text-xs text-[#595959]">
                  <Lock className="h-4 w-4 shrink-0 text-[#222222]" />
                  <span>Reviews unlock automatically after you complete a purchase of this item.</span>
                </div>
              )}

              {hasReviewed && (
                <div className="flex items-center gap-2 rounded-xl border border-[#D4E9D7] bg-[#F3FAF4] px-4 py-3 text-xs font-medium text-[#1D6F42]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Thank you! You have already submitted a verified review for this item.</span>
                </div>
              )}

              {reviewStats.count > 0 && (
                <div className="grid gap-3 rounded-xl bg-[#F7F5F2] p-4 sm:grid-cols-2 sm:items-center">
                  <div className="flex items-center gap-3">
                    <span className="text-4xl font-bold text-[#222222]">
                      {reviewStats.avg.toFixed(1)}
                    </span>
                    <div>
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={`h-4 w-4 ${
                              star <= Math.round(reviewStats.avg)
                                ? "fill-[#222222] text-[#222222]"
                                : "text-[#D4D4D4]"
                            }`}
                          />
                        ))}
                      </div>
                      <p className="mt-0.5 text-xs text-[#595959]">
                        Based on {reviewStats.count} verified reviews
                      </p>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    {[5, 4, 3, 2, 1].map((star, idx) => {
                      const countForStar = reviewStats.breakdown[idx];
                      const pct = reviewStats.count
                        ? Math.round((countForStar / reviewStats.count) * 100)
                        : 0;
                      return (
                        <div key={star} className="flex items-center gap-2 text-xs">
                          <span className="inline-flex w-8 items-center justify-end gap-0.5 text-[#595959]">
                            <span>{star}</span>
                            <Star className="h-3 w-3 fill-[#595959] text-[#595959]" />
                          </span>
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#E5E3DD]">
                            <div
                              className="h-full rounded-full bg-[#222222]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="w-7 text-[#595959]">{countForStar}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {canReview && !hasReviewed && reviewFormOpen && (
                <form
                  onSubmit={handleReviewSubmit}
                  className="space-y-4 rounded-2xl border border-[#EAEAEA] bg-[#F7F5F2] p-5"
                >
                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold uppercase tracking-wide text-[#595959]">
                      Your Rating
                    </span>
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setReviewRating(star)}
                          aria-label={`Rate ${star} out of 5 stars`}
                          className="p-0.5"
                        >
                          <Star
                            className={`h-6 w-6 transition-colors ${
                              star <= reviewRating
                                ? "fill-[#D44D7A] text-[#D44D7A]"
                                : "text-[#CCCCCC]"
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="review-comment" className="text-xs font-medium text-[#222222]">
                      Your Review
                    </label>
                    <textarea
                      id="review-comment"
                      required
                      minLength={5}
                      maxLength={1000}
                      rows={3}
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Share how this digital product helped your project..."
                      className="w-full rounded-lg border border-[#D4D4D4] bg-white px-3 py-2 text-sm focus:border-[#222222] focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmittingReview}
                    className="rounded-full bg-[#222222] px-6 py-2.5 text-xs font-semibold text-white hover:bg-[#3a3a3a] disabled:opacity-60"
                  >
                    {isSubmittingReview ? "Publishing..." : "Publish Verified Review"}
                  </button>
                </form>
              )}

              {reviews.length === 0 ? (
                <p className="text-sm text-[#595959]">No verified reviews yet.</p>
              ) : (
                <div className="divide-y divide-[#EAEAEA]">
                  {reviews.map((review) => (
                    <article key={review.id} className="space-y-2 py-5 first:pt-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              className={`h-4 w-4 ${
                                star <= review.rating
                                  ? "fill-[#222222] text-[#222222]"
                                  : "text-[#D4D4D4]"
                              }`}
                            />
                          ))}
                        </div>
                        <time dateTime={review.createdAt} className="text-xs text-[#757575]">
                          {new Date(review.createdAt).toLocaleDateString("en-US", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </time>
                      </div>

                      <p className="text-sm leading-relaxed text-[#222222]">{review.comment}</p>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#595959]">
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#FCE8EF] text-[11px] font-bold text-[#8C2449]">
                          {review.authorName.charAt(0).toUpperCase()}
                        </span>
                        <span className="font-medium text-[#222222]">{review.authorName}</span>
                        {review.isVerified && (
                          <span className="inline-flex items-center gap-1 font-medium text-[#1D6F42]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Verified Buyer</span>
                          </span>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

          {/* 2. Buy Box & Social Proof (Mobile: 2nd right after Image, Desktop: Sticky Right Column) */}
          <aside className="order-2 min-w-0 space-y-5 lg:sticky lg:top-20 lg:col-span-5 lg:col-start-8 lg:row-span-2 lg:row-start-1">
            <div className="space-y-3">
              {/* Live Demand & Views Social Proof */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <span className="font-medium text-[#595959]">Instant digital download</span>
                <span className="font-semibold text-[#15803D]">
                  {viewCount.toLocaleString("en-US")} {viewCount === 1 ? "view" : "views"}
                </span>
                {recent22hSales > 0 && (
                  <span className="font-semibold text-[#B91C1C]">
                    {recent22hSales} bought in the last 22 hours
                  </span>
                )}
              </div>

              <div>
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <p className="text-[28px] font-bold tracking-tight text-[#222222]">
                    {formatIDR(effectivePriceIDR)}
                  </p>
                  {discountPercent && (
                    <>
                      <p className="text-base text-[#757575] line-through">
                        {formatIDR(originalPriceIDR)}
                      </p>
                      <p className="text-sm font-semibold text-[#1D6F42]">
                        {discountPercent}% off
                        {isShopSaleApplied && settings?.shopSale?.label
                          ? ` (${settings.shopSale.label})`
                          : ""}
                      </p>
                    </>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-[#595959]">
                  Pure digital download - Delivered immediately after payment
                </p>
              </div>

              <h1 className="text-lg font-normal leading-snug text-[#222222] sm:text-xl">
                {product.title}
              </h1>

              <div className="flex flex-wrap items-center gap-2 text-xs text-[#595959]">
                <span className="font-semibold text-[#222222]">{storeName}</span>
                {reviewStats.count > 0 && (
                  <a
                    href="#reviews"
                    className="inline-flex items-center gap-1 font-medium text-[#222222] hover:underline"
                  >
                    <span className="inline-flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`h-3.5 w-3.5 ${
                            s <= Math.round(reviewStats.avg)
                              ? "fill-[#222222] text-[#222222]"
                              : "text-[#D4D4D4]"
                          }`}
                        />
                      ))}
                    </span>
                    <span>({reviewStats.count})</span>
                  </a>
                )}
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => addItem(product, { openDrawer: true })}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#222222] px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#3a3a3a]"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>Add to cart</span>
              </button>

              <button
                type="button"
                onClick={() => openCheckoutForProduct(product, activeGateway)}
                className="w-full rounded-full border-2 border-[#222222] bg-white px-6 py-3 text-sm font-semibold text-[#222222] transition-colors hover:bg-[#F7F5F2]"
              >
                Pay now
              </button>

              <button
                type="button"
                onClick={() => toggleFavorite(product.id)}
                className="flex w-full items-center justify-center gap-2 rounded-full border border-[#D4D4D4] bg-white px-6 py-2.5 text-xs font-semibold text-[#222222] transition-colors hover:border-[#222222]"
              >
                <Heart className={`h-4 w-4 ${fav ? "fill-[#D44D7A] text-[#D44D7A]" : ""}`} />
                <span>{fav ? "Saved to favorites" : "Add to favorites"}</span>
              </button>
            </div>

            {/* Etsy-style Collapsible Accordions */}
            <div className="divide-y divide-[#EAEAEA] border-y border-[#EAEAEA]">
              <div>
                <button
                  type="button"
                  onClick={() =>
                    setOpenSection(openSection === "details" ? null : "details")
                  }
                  aria-expanded={openSection === "details"}
                  className="flex w-full items-center justify-between py-4 text-left text-sm font-semibold text-[#222222]"
                >
                  <span>Item details</span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${
                      openSection === "details" ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {openSection === "details" && (
                  <div className="space-y-3 pb-5 text-sm text-[#3A3A3A]">
                    <p className="break-words text-[#595959]">{product.shortDescription}</p>
                    <div className="relative">
                      <div
                        className={`prose prose-sm prose-neutral max-w-none break-words text-[#222222] [&_a]:break-all [&_pre]:overflow-x-auto [&_table]:block [&_table]:overflow-x-auto ${
                          descExpanded ? "" : "line-clamp-3 overflow-hidden"
                        }`}
                      >
                        {renderedDescription ?? <p>{product.description}</p>}
                      </div>
                      {product.description.length > 140 && (
                        <button
                          type="button"
                          onClick={() => setDescExpanded((prev) => !prev)}
                          className="mt-2 inline-flex items-center text-xs font-semibold text-[#222222] underline underline-offset-4 hover:text-[#D44D7A]"
                        >
                          {descExpanded ? "Show less" : "Read more"}
                        </button>
                      )}
                    </div>
                    {product.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {product.tags.map((tag) => (
                          <Link
                            key={tag}
                            href={`/?tag=${encodeURIComponent(tag)}`}
                            className="rounded-full bg-[#F7F5F2] px-3 py-1 text-xs font-medium capitalize text-[#222222] hover:bg-[#EAEAEA]"
                          >
                            {tag}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <button
                  type="button"
                  onClick={() =>
                    setOpenSection(openSection === "delivery" ? null : "delivery")
                  }
                  aria-expanded={openSection === "delivery"}
                  className="flex w-full items-center justify-between py-4 text-left text-sm font-semibold text-[#222222]"
                >
                  <span>Instant download &amp; policies</span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${
                      openSection === "delivery" ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {openSection === "delivery" && (
                  <div className="space-y-3 pb-5 text-xs text-[#595959]">
                    <div className="flex items-start gap-2.5">
                      <Download className="mt-0.5 h-4 w-4 shrink-0 text-[#222222]" />
                      <p>
                        <strong className="text-[#222222]">Instant download:</strong> Your files
                        will be available immediately once payment is confirmed.
                      </p>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#222222]" />
                      <p>
                        <strong className="text-[#222222]">Download allowance:</strong> Up to{" "}
                        {maxDownloads} downloads valid for {expiryHours} hours.
                      </p>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#222222]" />
                      <p>
                        Your purchase receipt and secure download link are emailed automatically.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <button
                  type="button"
                  onClick={() =>
                    setOpenSection(openSection === "seller" ? null : "seller")
                  }
                  aria-expanded={openSection === "seller"}
                  className="flex w-full items-center justify-between py-4 text-left text-sm font-semibold text-[#222222]"
                >
                  <span>Meet your shop: {storeName}</span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${
                      openSection === "seller" ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {openSection === "seller" && (
                  <div className="space-y-3 pb-5">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FCE8EF] text-[#D44D7A]">
                        <Store className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="font-serif text-base font-semibold text-[#222222]">
                          {storeName}
                        </p>
                        <p className="text-xs text-[#595959]">Verified Digital Creator Shop</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {settings?.contactEmail && (
                        <a
                          href={`mailto:${settings.contactEmail}?subject=${encodeURIComponent(`Question about: ${product.title}`)}`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#222222] px-4 py-1.5 text-xs font-semibold text-[#222222] hover:bg-[#F7F5F2]"
                        >
                          <Mail className="h-3.5 w-3.5" />
                          <span>Message seller</span>
                        </a>
                      )}
                      <Link
                        href="/"
                        className="inline-flex items-center rounded-full bg-[#F7F5F2] px-4 py-1.5 text-xs font-semibold text-[#222222] hover:bg-[#EAEAEA]"
                      >
                        View all items
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>

        {/* More from this shop */}
        {relatedProducts.length > 0 && (
          <section className="mt-14 space-y-6 border-t border-[#EAEAEA] pt-10">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-xl font-semibold text-[#222222] sm:text-2xl">
                More from {storeName}
              </h2>
              <Link
                href="/"
                className="text-sm font-semibold text-[#222222] underline-offset-4 hover:underline"
              >
                See all
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6">
              {relatedProducts.map((item) => (
                <EtsyProductCard
                  key={item.id}
                  product={item}
                  storeName={storeName}
                  shopSale={settings?.shopSale}
                  ratingSummary={relatedRatings[item.id]}
                  isFavorite={isFavorite(item.id)}
                  onToggleFavorite={toggleFavorite}
                  onAddToCart={(target) => addItem(target, { openDrawer: true })}
                />
              ))}
            </div>
          </section>
        )}
      </main>

      <EtsyFooter settings={settings} />

      <MobileIosBottomNav
        favoriteCount={favoriteIds.length}
        categories={allCategories}
      />

      {authModalOpen && (
        <AuthModal
          open={authModalOpen}
          onOpenChange={setAuthModalOpen}
          defaultTab={authModalTab}
        />
      )}
    </div>
  );
}
