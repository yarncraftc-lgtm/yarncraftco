"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import {
  Download,
  Heart,
  Home,
  Layers,
  Lock,
  Search,
  ShoppingBag,
  Store,
  Tag,
  User,
} from "lucide-react";
import { isShopSaleActive } from "@/lib/pricing";
import type { PublicSettings } from "@/lib/serializers";
import { useCart } from "@/components/storefront/cart-provider";
import { YarnCraftBrand, YarnCraftMark } from "@/components/brand/yarncraftco-logo";
import { openCookieConsentBanner } from "@/components/storefront/cookie-consent-banner";

const AuthModal = dynamic(
  () => import("@/components/auth/auth-modal").then((m) => m.AuthModal),
  { ssr: false },
);

interface EtsyHeaderProps {
  settings: PublicSettings | null;
  search?: string;
  onSearchChange?: (value: string) => void;
  favoriteCount?: number;
  onlyFavorites?: boolean;
  onToggleFavoritesFilter?: () => void;
}

export function EtsyHeader({
  settings,
  search = "",
  onSearchChange,
  favoriteCount = 0,
  onlyFavorites = false,
  onToggleFavoritesFilter,
}: EtsyHeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { data: session } = useSession();
  const { itemCount, setCartOpen } = useCart();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authDefaultTab, setAuthDefaultTab] = useState<"signin" | "signup">("signin");
  const [authCallbackUrl, setAuthCallbackUrl] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const authParam = params.get("auth");
    if (authParam === "signin" || authParam === "signup") {
      setAuthDefaultTab(authParam);
      setAuthCallbackUrl(params.get("callbackUrl"));
      setAuthModalOpen(true);
    }
  }, []);

  const handleAuthModalOpenChange = (open: boolean) => {
    setAuthModalOpen(open);
    if (!open && typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (url.searchParams.has("auth") || url.searchParams.has("callbackUrl")) {
        url.searchParams.delete("auth");
        url.searchParams.delete("callbackUrl");
        window.history.replaceState({}, "", url.pathname + url.search + url.hash);
      }
    }
  };
  const storeName = settings?.storeName ?? "YarnCraftCo";
  const saleActive = isShopSaleActive(settings?.shopSale);

  const accountHref = session?.user
    ? session.user.role === "ADMIN" || session.user.role === "STAFF"
      ? "/admin"
      : "/account"
    : "/auth/login";
  const accountLabel = session?.user
    ? session.user.role === "ADMIN" || session.user.role === "STAFF"
      ? "Admin"
      : "Account"
    : "Sign in";

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!onSearchChange) {
      const formData = new FormData(event.currentTarget);
      const q = String(formData.get("q") ?? "").trim();
      router.push(q ? `/shop?q=${encodeURIComponent(q)}` : "/shop");
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-[#EAEAEA] bg-white/95 backdrop-blur">
      {saleActive && settings?.shopSale && (
        <div className="bg-[#222222] px-4 py-1.5 text-center text-xs font-medium text-white">
          <span className="inline-flex items-center gap-1.5">
            <Tag className="h-3.5 w-3.5 text-[#D44D7A]" />
            <span>
              {settings.shopSale.label || "Whole-Shop Sale"}: {settings.shopSale.percent}% off all
              digital products
            </span>
          </span>
        </div>
      )}
      <div className="container mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          {settings?.storeLogoUrl ? (
            <>
              <Image
                src={settings.storeLogoUrl}
                alt={storeName}
                width={32}
                height={32}
                className="h-8 w-8 rounded-full object-cover"
              />
              <span className="font-serif text-xl font-bold tracking-tight text-[#D44D7A] sm:text-2xl">
                {storeName}
              </span>
            </>
          ) : (
            <YarnCraftBrand name={storeName} />
          )}
        </Link>

        <form
          onSubmit={handleSubmit}
          className="order-3 flex w-full items-center rounded-full border-2 border-[#222222] bg-[#F7F5F2] py-1 pl-4 pr-1.5 transition-colors focus-within:bg-white md:order-2 md:max-w-xl md:flex-1"
        >
          <input
            id="store-search-input"
            name="q"
            type="search"
            aria-label="Search crochet patterns and craft guides"
            placeholder="Search crochet patterns, amigurumi animals, plushies..."
            value={onSearchChange ? search : undefined}
            defaultValue={!onSearchChange ? search : undefined}
            onChange={onSearchChange ? (e) => onSearchChange(e.target.value) : undefined}
            className="w-full bg-transparent text-sm text-[#222222] placeholder:text-[#757575] focus:outline-none"
          />
          <button
            type="submit"
            aria-label="Search"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#D44D7A] text-white transition-transform hover:scale-105 hover:bg-[#B53762]"
          >
            <Search className="h-4 w-4" />
          </button>
        </form>

        <div className="order-2 flex items-center gap-1.5 md:order-3">
          <Link
            href="/shop"
            className="hidden items-center gap-1.5 rounded-full bg-[#FCE8EF] px-3.5 py-2 text-sm font-semibold text-[#8C2449] transition-colors hover:bg-[#F8D6E3] md:inline-flex"
          >
            <Store className="h-4 w-4 text-[#D44D7A]" />
            <span>Shop</span>
          </Link>

          <div className="hidden md:block">
            {onToggleFavoritesFilter ? (
              <button
                type="button"
                onClick={onToggleFavoritesFilter}
                aria-pressed={onlyFavorites}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                  onlyFavorites
                    ? "bg-[#FCE8EF] text-[#222222]"
                    : "text-[#222222] hover:bg-[#F5F5F5]"
                }`}
              >
                <Heart
                  className={`h-4 w-4 ${
                    onlyFavorites || favoriteCount > 0 ? "fill-[#D44D7A] text-[#D44D7A]" : ""
                  }`}
                />
                <span>Favorites</span>
                {favoriteCount > 0 && (
                  <span className="rounded-full bg-[#222222] px-1.5 py-0.5 text-[11px] leading-none text-white">
                    {favoriteCount}
                  </span>
                )}
              </button>
            ) : (
              <Link
                href="/shop?favorites=1"
                className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium text-[#222222] transition-colors hover:bg-[#F5F5F5]"
              >
                <Heart
                  className={`h-4 w-4 ${favoriteCount > 0 ? "fill-[#D44D7A] text-[#D44D7A]" : ""}`}
                />
                <span>Favorites</span>
                {favoriteCount > 0 && (
                  <span className="rounded-full bg-[#222222] px-1.5 py-0.5 text-[11px] leading-none text-white">
                    {favoriteCount}
                  </span>
                )}
              </Link>
            )}
          </div>

          {session?.user ? (
            <Link
              href={accountHref}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-[#222222] transition-colors hover:bg-[#F5F5F5]"
            >
              <User className="h-4 w-4" />
              <span className="hidden sm:inline">{accountLabel}</span>
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-[#222222] transition-colors hover:bg-[#F5F5F5]"
            >
              <User className="h-4 w-4" />
              <span className="hidden sm:inline">Sign in</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setCartOpen(true)}
            aria-label={`Open cart (${itemCount} items)`}
            className="relative inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-[#222222] transition-colors hover:bg-[#F5F5F5]"
          >
            <ShoppingBag className="h-5 w-5" />
            <span className="hidden sm:inline">Cart</span>
            {itemCount > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#D44D7A] px-1.5 text-[11px] font-bold leading-none text-white">
                {itemCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Primary Site Navigation */}
      <nav
        aria-label="Primary navigation"
        className="border-t border-[#F4E1E8] bg-[#FFF8FA]/90"
      >
        <div className="container mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-4 py-1.5 text-xs font-medium text-[#4B4742] sm:gap-2 sm:px-6 sm:text-sm">
          <Link
            href="/"
            className={`shrink-0 rounded-full px-3 py-1 transition-colors ${
              pathname === "/" || pathname?.startsWith("/blog")
                ? "bg-[#FCE8EF] font-semibold text-[#D44D7A]"
                : "hover:bg-[#FCE8EF]/60 hover:text-[#241A1E]"
            }`}
          >
            Blog &amp; Free Guides
          </Link>
          <Link
            href="/shop"
            className={`shrink-0 rounded-full px-3 py-1 transition-colors ${
              pathname === "/shop" || pathname?.startsWith("/products")
                ? "bg-[#FCE8EF] font-semibold text-[#D44D7A]"
                : "hover:bg-[#FCE8EF]/60 hover:text-[#241A1E]"
            }`}
          >
            Shop
          </Link>
          <Link
            href="/about"
            className={`shrink-0 rounded-full px-3 py-1 transition-colors ${
              pathname === "/about"
                ? "bg-[#FCE8EF] font-semibold text-[#D44D7A]"
                : "hover:bg-[#FCE8EF]/60 hover:text-[#241A1E]"
            }`}
          >
            About Us
          </Link>
          <Link
            href="/contact"
            className={`shrink-0 rounded-full px-3 py-1 transition-colors ${
              pathname === "/contact"
                ? "bg-[#FCE8EF] font-semibold text-[#D44D7A]"
                : "hover:bg-[#FCE8EF]/60 hover:text-[#241A1E]"
            }`}
          >
            Contact Us
          </Link>
          <Link
            href="/privacy-policy"
            className={`shrink-0 rounded-full px-3 py-1 transition-colors ${
              pathname === "/privacy-policy"
                ? "bg-[#FCE8EF] font-semibold text-[#D44D7A]"
                : "hover:bg-[#FCE8EF]/60 hover:text-[#241A1E]"
            }`}
          >
            Privacy Policy
          </Link>
          <Link
            href="/terms"
            className={`shrink-0 rounded-full px-3 py-1 transition-colors ${
              pathname === "/terms"
                ? "bg-[#FCE8EF] font-semibold text-[#D44D7A]"
                : "hover:bg-[#FCE8EF]/60 hover:text-[#241A1E]"
            }`}
          >
            Terms
          </Link>
          <Link
            href="/disclaimer"
            className={`shrink-0 rounded-full px-3 py-1 transition-colors ${
              pathname === "/disclaimer"
                ? "bg-[#FCE8EF] font-semibold text-[#D44D7A]"
                : "hover:bg-[#FCE8EF]/60 hover:text-[#241A1E]"
            }`}
          >
            Disclaimer
          </Link>
        </div>
      </nav>
      {authModalOpen && (
        <AuthModal
          open={authModalOpen}
          onOpenChange={handleAuthModalOpenChange}
          defaultTab={authDefaultTab}
          callbackUrl={authCallbackUrl}
        />
      )}
    </header>
  );
}

interface MobileIosBottomNavProps {
  favoriteCount?: number;
  onlyFavorites?: boolean;
  onToggleFavorites?: () => void;
  categories?: string[];
  activeCategory?: string | null;
  onSelectCategory?: (category: string | null) => void;
}

export function MobileIosBottomNav({
  favoriteCount = 0,
  onlyFavorites = false,
  onToggleFavorites,
  onSelectCategory,
}: MobileIosBottomNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { itemCount, isCartOpen, setCartOpen } = useCart();
  const { data: session } = useSession();
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const accountHref = session?.user
    ? session.user.role === "ADMIN" || session.user.role === "STAFF"
      ? "/admin"
      : "/account"
    : "/auth/login";
  const accountLabel = session?.user
    ? session.user.role === "ADMIN" || session.user.role === "STAFF"
      ? "Admin"
      : "Account"
    : "Sign in";

  const handleHome = () => {
    if (pathname === "/") {
      if (onlyFavorites && onToggleFavorites) {
        onToggleFavorites();
      }
      if (onSelectCategory) {
        onSelectCategory(null);
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      router.push("/");
    }
  };

  const handleFavorites = () => {
    if (onToggleFavorites) {
      onToggleFavorites();
    } else {
      router.push("/shop?favorites=1");
    }
  };

  const isShopActive = pathname === "/shop" || pathname?.startsWith("/products/");
  const isAccountActive =
    pathname === "/account" || pathname?.startsWith("/auth") || pathname?.startsWith("/admin");

  const activeTabIndex = authModalOpen
    ? 4
    : isCartOpen
      ? 2
      : isAccountActive
        ? 4
        : onlyFavorites
          ? 3
          : isShopActive
            ? 1
            : 0;

  return (
    <>
      <nav
        aria-label="Mobile navigation"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.65rem,env(safe-area-inset-bottom))] md:hidden"
      >
        <div className="pointer-events-auto relative mx-auto max-w-md transform-gpu rounded-[26px] border border-black/[0.08] bg-white/95 p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.10)] backdrop-blur-md">
          {/* Animated Sliding iOS Active Pill */}
          <div className="pointer-events-none absolute inset-1.5">
            <div
              className="h-full w-1/5 rounded-[22px] bg-[#D44D7A]/[0.12] transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
              style={{ transform: `translateX(${activeTabIndex * 100}%)` }}
            />
          </div>

          <div className="relative grid h-[52px] grid-cols-5">
            <button
              type="button"
              onClick={handleHome}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-[22px] text-[10px] font-semibold transition-all duration-200 active:scale-90 ${
                activeTabIndex === 0 ? "text-[#D44D7A]" : "text-[#6E6E73]"
              }`}
            >
              <Home
                className={`h-[20px] w-[20px] transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                  activeTabIndex === 0 ? "-translate-y-0.5 scale-110" : ""
                }`}
                strokeWidth={activeTabIndex === 0 ? 2.3 : 1.8}
              />
              <span>Home</span>
            </button>

            <Link
              href="/shop"
              className={`flex flex-col items-center justify-center gap-0.5 rounded-[22px] text-[10px] font-semibold transition-all duration-200 active:scale-90 ${
                activeTabIndex === 1 ? "text-[#D44D7A]" : "text-[#6E6E73]"
              }`}
            >
              <Store
                className={`h-[20px] w-[20px] transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                  activeTabIndex === 1 ? "-translate-y-0.5 scale-110" : ""
                }`}
                strokeWidth={activeTabIndex === 1 ? 2.3 : 1.8}
              />
              <span>Shop</span>
            </Link>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className={`relative flex flex-col items-center justify-center gap-0.5 rounded-[22px] text-[10px] font-semibold transition-all duration-200 active:scale-90 ${
                activeTabIndex === 2 ? "text-[#D44D7A]" : "text-[#6E6E73]"
              }`}
            >
              <span
                className={`relative transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                  activeTabIndex === 2 ? "-translate-y-0.5 scale-110" : ""
                }`}
              >
                <ShoppingBag
                  className="h-[20px] w-[20px]"
                  strokeWidth={activeTabIndex === 2 ? 2.3 : 1.8}
                />
                {itemCount > 0 && (
                  <span className="absolute -top-1.5 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#D44D7A] px-1 text-[9px] font-bold leading-none text-white shadow-sm">
                    {itemCount}
                  </span>
                )}
              </span>
              <span>Cart</span>
            </button>

            <button
              type="button"
              onClick={handleFavorites}
              className={`relative flex flex-col items-center justify-center gap-0.5 rounded-[22px] text-[10px] font-semibold transition-all duration-200 active:scale-90 ${
                activeTabIndex === 3 ? "text-[#D44D7A]" : "text-[#6E6E73]"
              }`}
            >
              <span
                className={`relative transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                  activeTabIndex === 3 ? "-translate-y-0.5 scale-110" : ""
                }`}
              >
                <Heart
                  className={`h-[20px] w-[20px] ${
                    onlyFavorites ? "fill-[#D44D7A] text-[#D44D7A]" : ""
                  }`}
                  strokeWidth={activeTabIndex === 3 ? 2.3 : 1.8}
                />
                {favoriteCount > 0 && (
                  <span className="absolute -top-1.5 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#222222] px-1 text-[9px] font-bold leading-none text-white shadow-sm">
                    {favoriteCount}
                  </span>
                )}
              </span>
              <span>Saved</span>
            </button>

            {session?.user ? (
              <Link
                href={accountHref}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-[22px] text-[10px] font-semibold transition-all duration-200 active:scale-90 ${
                  activeTabIndex === 4 ? "text-[#D44D7A]" : "text-[#6E6E73]"
                }`}
              >
                <User
                  className={`h-[20px] w-[20px] transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                    activeTabIndex === 4 ? "-translate-y-0.5 scale-110" : ""
                  }`}
                  strokeWidth={activeTabIndex === 4 ? 2.3 : 1.8}
                />
                <span>{accountLabel}</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-[22px] text-[10px] font-semibold transition-all duration-200 active:scale-90 ${
                  activeTabIndex === 4 ? "text-[#D44D7A]" : "text-[#6E6E73]"
                }`}
              >
                <User
                  className={`h-[20px] w-[20px] transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                    activeTabIndex === 4 ? "-translate-y-0.5 scale-110" : ""
                  }`}
                  strokeWidth={activeTabIndex === 4 ? 2.3 : 1.8}
                />
                <span>Sign in</span>
              </button>
            )}
          </div>
        </div>
      </nav>

      {authModalOpen && (
        <AuthModal open={authModalOpen} onOpenChange={setAuthModalOpen} />
      )}
    </>
  );
}

export function EtsyFooter({ settings }: { settings: PublicSettings | null }) {
  const storeName = settings?.storeName ?? "YarnCraftCo";
  const expiryHours = settings?.policy?.downloadExpiryHours ?? 72;
  const maxDownloads = settings?.policy?.maxDownloads ?? 3;

  return (
    <footer className="mt-10 pb-24 text-[#241A1E] md:pb-10">
      {/* 4-Column Trust Feature Strip */}
      <div className="mx-auto max-w-6xl px-4 pb-8 sm:px-6">
        <div className="grid gap-6 rounded-2xl border border-[#EFE0E5] bg-white px-6 py-7 shadow-[0_4px_18px_rgba(36,26,30,0.03)] sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-[#F2E5EA]">
          <div className="flex items-start gap-3.5 lg:pr-5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FCE8EF] text-[#D44D7A]">
              <Download className="h-4.5 w-4.5" strokeWidth={1.9} />
            </span>
            <div>
              <h3 className="text-sm font-bold text-[#241A1E]">Instant Download</h3>
              <p className="mt-0.5 text-xs leading-relaxed text-[#64575C]">
                Your download links become active immediately after payment.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3.5 lg:px-5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FCE8EF] text-[#D44D7A]">
              <Lock className="h-4.5 w-4.5" strokeWidth={1.9} />
            </span>
            <div>
              <h3 className="text-sm font-bold text-[#241A1E]">Protected Access</h3>
              <p className="mt-0.5 text-xs leading-relaxed text-[#64575C]">
                Up to {maxDownloads} downloads valid for {expiryHours} hours via encrypted links.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3.5 lg:px-5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FCE8EF] text-[#D44D7A]">
              <Layers className="h-4.5 w-4.5" strokeWidth={1.9} />
            </span>
            <div>
              <h3 className="text-sm font-bold text-[#241A1E]">Curated Pattern Library</h3>
              <p className="mt-0.5 text-xs leading-relaxed text-[#64575C]">
                Crochet &amp; amigurumi PDFs with zero shipping fees.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3.5 lg:pl-5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FCE8EF] text-[#D44D7A]">
              <Heart className="h-4.5 w-4.5" strokeWidth={1.9} />
            </span>
            <div>
              <h3 className="text-sm font-bold text-[#241A1E]">Craft with Confidence</h3>
              <p className="mt-0.5 text-xs leading-relaxed text-[#64575C]">
                Easy guides, clear instructions, and endless inspiration.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Brand, Links & Social Bar */}
      <div className="border-t border-[#EEDCE2] bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-5 px-4 py-6 text-xs text-[#594E52] sm:px-6 lg:flex-row lg:items-center">
          <div className="flex shrink-0 items-center gap-2.5">
            <YarnCraftMark className="h-7 w-7" />
            <div className="leading-tight">
              <p className="font-serif text-base font-bold text-[#241A1E]">
                {storeName.trim().toLowerCase() === "yarncraftco" ? (
                  <>
                    YarnCraft<span className="text-[#D44D7A]">Co</span>
                  </>
                ) : (
                  <span className="text-[#D44D7A]">{storeName}</span>
                )}
              </p>
              <p className="text-[11px] text-[#7A6D72]">
                © Copyright {new Date().getFullYear()} - Digital Downloads
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] font-medium text-[#4A3F43]">
            <Link href="/shop" className="underline-offset-4 hover:text-[#D44D7A] hover:underline">
              Shop
            </Link>
            <Link href="/" className="underline-offset-4 hover:text-[#D44D7A] hover:underline">
              Blog
            </Link>
            <Link href="/about" className="underline-offset-4 hover:text-[#D44D7A] hover:underline">
              About Us
            </Link>
            <Link href="/contact" className="underline-offset-4 hover:text-[#D44D7A] hover:underline">
              Contact Us
            </Link>
            <Link
              href="/privacy-policy"
              className="underline-offset-4 hover:text-[#D44D7A] hover:underline"
            >
              Privacy Policy
            </Link>
            <Link
              href="/cookie-policy"
              className="underline-offset-4 hover:text-[#D44D7A] hover:underline"
            >
              Cookie Policy
            </Link>
            <button
              type="button"
              onClick={openCookieConsentBanner}
              className="underline-offset-4 hover:text-[#D44D7A] hover:underline"
            >
              Cookie Preferences
            </button>
            <Link href="/dmca" className="underline-offset-4 hover:text-[#D44D7A] hover:underline">
              DMCA
            </Link>
            <Link href="/terms" className="underline-offset-4 hover:text-[#D44D7A] hover:underline">
              Terms
            </Link>
            <Link
              href="/refund-policy"
              className="underline-offset-4 hover:text-[#D44D7A] hover:underline"
            >
              Refund Policy
            </Link>
            <Link
              href="/disclaimer"
              className="underline-offset-4 hover:text-[#D44D7A] hover:underline"
            >
              Disclaimer
            </Link>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <a
              href="https://www.pinterest.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Pinterest"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#D44D7A] text-white transition-colors hover:bg-[#B53762]"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                <path d="M12 2C6.477 2 2 6.477 2 12c0 4.237 2.636 7.855 6.356 9.312-.088-.791-.167-2.005.035-2.868.181-.78 1.172-4.97 1.172-4.97s-.299-.6-.299-1.486c0-1.39.806-2.428 1.81-2.428.852 0 1.264.64 1.264 1.408 0 .858-.546 2.14-.828 3.33-.236.995.5 1.807 1.48 1.807 1.778 0 3.144-1.874 3.144-4.58 0-2.393-1.72-4.068-4.176-4.068-2.845 0-4.516 2.135-4.516 4.34 0 .859.331 1.781.745 2.281a.3.3 0 0 1 .069.288l-.278 1.133c-.044.183-.145.223-.335.134-1.249-.581-2.03-2.407-2.03-3.874 0-3.154 2.292-6.052 6.608-6.052 3.469 0 6.165 2.473 6.165 5.776 0 3.447-2.173 6.22-5.19 6.22-1.013 0-1.965-.525-2.291-1.148l-.623 2.378c-.226.869-.835 1.958-1.244 2.621.937.29 1.931.446 2.962.446 5.523 0 10-4.477 10-10S17.523 2 12 2Z" />
              </svg>
            </a>
            <a
              href="https://www.instagram.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#D44D7A] text-white transition-colors hover:bg-[#B53762]"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069ZM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0Zm0 5.838a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324ZM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8Zm6.406-11.845a1.44 1.44 0 1 0 0 2.881 1.44 1.44 0 0 0 0-2.881Z" />
              </svg>
            </a>
            <a
              href="https://www.youtube.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="YouTube"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#D44D7A] text-white transition-colors hover:bg-[#B53762]"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814ZM9.545 15.568V8.432L15.818 12l-6.273 3.568Z" />
              </svg>
            </a>
            <a
              href="https://www.facebook.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Facebook"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#D44D7A] text-white transition-colors hover:bg-[#B53762]"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073Z" />
              </svg>
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
