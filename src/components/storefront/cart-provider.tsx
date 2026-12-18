"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useSession } from "next-auth/react";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatIDR } from "@/lib/currency";
import { getEffectivePrice, type ShopSaleConfig } from "@/lib/pricing";
import { trackAddToCart, trackBeginCheckout } from "@/lib/analytics";
import type { PublicProduct } from "@/lib/serializers";
import {
  checkoutSchema,
  type CheckoutLineItem,
  type CheckoutResponse,
  type CheckoutValues,
} from "@/lib/checkout-schema";

const CheckoutSheet = dynamic(
  () => import("@/components/storefront/checkout-ui").then((m) => m.CheckoutSheet),
  { ssr: false },
);

const CART_STORAGE_KEY = "wimboro:cart";

export interface CartItem {
  productId: string;
  slug: string;
  title: string;
  unitPriceIDR: number;
  image: string;
  quantity: number;
}

interface CartContextValue {
  items: CartItem[];
  itemCount: number;
  subtotalIDR: number;
  isCartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  addItem: (product: PublicProduct, options?: { openDrawer?: boolean }) => void;
  removeItem: (productId: string) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  clearCart: () => void;
  activeGateway: string;
  setActiveGateway: (gateway: string) => void;
  shopSale: ShopSaleConfig | null;
  setShopSale: (sale: ShopSaleConfig | null) => void;
  openCheckoutForCart: (gateway?: string) => void;
  openCheckoutForProduct: (product: PublicProduct, gateway?: string) => void;
  lastCheckoutResult: CheckoutResponse | null;
  clearCheckoutResult: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { data: session } = useSession();
  const [items, setItems] = useState<CartItem[]>([]);
  const [isCartOpen, setCartOpen] = useState(false);
  const [activeGateway, setActiveGateway] = useState("manual-qris");
  const [shopSale, setShopSaleState] = useState<ShopSaleConfig | null>(null);
  const setShopSale = useCallback((next: ShopSaleConfig | null) => {
    setShopSaleState((prev) => {
      if (
        prev?.enabled === next?.enabled &&
        prev?.percent === next?.percent &&
        prev?.label === next?.label &&
        prev?.endsAt === next?.endsAt
      ) {
        return prev;
      }
      return next;
    });
  }, []);
  const [checkoutItems, setCheckoutItems] = useState<CheckoutLineItem[]>([]);
  const [checkoutFromCart, setCheckoutFromCart] = useState(false);
  const [isCheckoutOpen, setCheckoutOpen] = useState(false);
  const [isSubmitting, setSubmitting] = useState(false);
  const [lastCheckoutResult, setLastCheckoutResult] = useState<CheckoutResponse | null>(null);

  const form = useForm<CheckoutValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: { name: "", email: "", phone: "" },
  });

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(CART_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setItems(
            parsed.filter(
              (entry): entry is CartItem =>
                Boolean(entry && typeof entry.productId === "string" && typeof entry.quantity === "number"),
            ),
          );
        }
      }
    } catch {
      // Ignore storage read errors
    }
  }, []);

  const persist = useCallback((next: CartItem[]) => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage write errors
    }
  }, []);

  const addItem = useCallback(
    (product: PublicProduct, options?: { openDrawer?: boolean }) => {
      const { effectivePriceIDR } = getEffectivePrice(product, shopSale);
      setItems((prev) => {
        const existing = prev.find((i) => i.productId === product.id);
        const next = existing
          ? prev.map((i) =>
              i.productId === product.id
                ? { ...i, unitPriceIDR: effectivePriceIDR, quantity: Math.min(20, i.quantity + 1) }
                : i,
            )
          : [
              ...prev,
              {
                productId: product.id,
                slug: product.slug,
                title: product.title,
                unitPriceIDR: effectivePriceIDR,
                image: product.images[0] ?? "/placeholder.svg",
                quantity: 1,
              },
            ];
        persist(next);
        return next;
      });
      trackAddToCart({
        item_id: product.id,
        item_name: product.title,
        price: effectivePriceIDR,
        quantity: 1,
        item_category: product.tags[0] || "Crochet Pattern",
      });
      toast.success("Added to cart", { description: product.title });
      if (options?.openDrawer) {
        setCartOpen(true);
      }
    },
    [persist, shopSale],
  );

  const removeItem = useCallback(
    (productId: string) => {
      setItems((prev) => {
        const next = prev.filter((i) => i.productId !== productId);
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const updateQuantity = useCallback(
    (productId: string, quantity: number) => {
      if (quantity <= 0) {
        removeItem(productId);
        return;
      }
      const clamped = Math.min(20, Math.max(1, quantity));
      setItems((prev) => {
        const next = prev.map((i) =>
          i.productId === productId ? { ...i, quantity: clamped } : i,
        );
        persist(next);
        return next;
      });
    },
    [persist, removeItem],
  );

  const clearCart = useCallback(() => {
    setItems([]);
    persist([]);
  }, [persist]);

  const itemCount = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items],
  );

  const subtotalIDR = useMemo(
    () => items.reduce((sum, item) => sum + item.unitPriceIDR * item.quantity, 0),
    [items],
  );

  const openCheckoutForCart = useCallback(
    (gateway?: string) => {
      if (items.length === 0) return;
      if (gateway) setActiveGateway(gateway);
      setCartOpen(false);
      form.reset({
        name: session?.user?.name ?? "",
        email: session?.user?.email ?? "",
        phone: "",
      });
      setLastCheckoutResult(null);
      setCheckoutFromCart(true);
      setCheckoutItems(
        items.map((item) => ({
          productId: item.productId,
          title: item.title,
          unitPriceIDR: item.unitPriceIDR,
          quantity: item.quantity,
        })),
      );
      trackBeginCheckout(
        items.map((item) => ({
          item_id: item.productId,
          item_name: item.title,
          price: item.unitPriceIDR,
          quantity: item.quantity,
        })),
        subtotalIDR,
      );
      setCheckoutOpen(true);
    },
    [form, items, session?.user?.email, session?.user?.name, subtotalIDR],
  );

  const openCheckoutForProduct = useCallback(
    (product: PublicProduct, gateway?: string) => {
      if (gateway) setActiveGateway(gateway);
      setCartOpen(false);
      form.reset({
        name: session?.user?.name ?? "",
        email: session?.user?.email ?? "",
        phone: "",
      });
      setLastCheckoutResult(null);
      setCheckoutFromCart(false);
      const { effectivePriceIDR } = getEffectivePrice(product, shopSale);
      setCheckoutItems([
        {
          productId: product.id,
          title: product.title,
          unitPriceIDR: effectivePriceIDR,
          quantity: 1,
        },
      ]);
      trackBeginCheckout(
        [
          {
            item_id: product.id,
            item_name: product.title,
            price: effectivePriceIDR,
            quantity: 1,
            item_category: product.tags[0] || "Crochet Pattern",
          },
        ],
        effectivePriceIDR,
      );
      setCheckoutOpen(true);
    },
    [form, session?.user?.email, session?.user?.name, shopSale],
  );

  const handleCheckoutSubmit = async (values: CheckoutValues) => {
    if (checkoutItems.length === 0) return;
    setSubmitting(true);
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: checkoutItems.map((i) => ({ productId: i.productId, quantity: i.quantity })),
          customer: values,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to process checkout");
      }

      const result = data as CheckoutResponse;
      // Keep the checkout sheet open and transition directly to Step 2 (Payment) — zero page scrolling!
      setLastCheckoutResult(result);
      if (checkoutFromCart) {
        clearCart();
      }
    } catch (error) {
      toast.error("Checkout failed", {
        description: error instanceof Error ? error.message : "Server error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const clearCheckoutResult = useCallback(() => setLastCheckoutResult(null), []);

  const value = useMemo(
    () => ({
      items,
      itemCount,
      subtotalIDR,
      isCartOpen,
      setCartOpen,
      addItem,
      removeItem,
      updateQuantity,
      clearCart,
      activeGateway,
      setActiveGateway,
      shopSale,
      setShopSale,
      openCheckoutForCart,
      openCheckoutForProduct,
      lastCheckoutResult,
      clearCheckoutResult,
    }),
    [
      items,
      itemCount,
      subtotalIDR,
      isCartOpen,
      addItem,
      removeItem,
      updateQuantity,
      clearCart,
      activeGateway,
      shopSale,
      setShopSale,
      openCheckoutForCart,
      openCheckoutForProduct,
      lastCheckoutResult,
      clearCheckoutResult,
    ],
  );

  return (
    <CartContext.Provider value={value}>
      {children}

      <Sheet open={isCartOpen} onOpenChange={setCartOpen}>
        <SheetContent side="right" className="flex w-full flex-col px-4 sm:max-w-md sm:px-6">
          <SheetHeader className="border-b px-0 pb-4">
            <SheetTitle className="flex items-center gap-2 font-serif text-xl">
              <ShoppingBag className="h-5 w-5 text-[#C2593F]" />
              <span>Your Cart ({itemCount})</span>
            </SheetTitle>
            <SheetDescription>
              Digital files are delivered immediately after payment confirmation.
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto py-4">
            {items.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#F7F5F2] text-[#757575]">
                  <ShoppingBag className="h-6 w-6" />
                </div>
                <p className="text-sm font-medium text-[#222222]">Your cart is empty</p>
                <p className="max-w-xs text-xs text-[#595959]">
                  Explore crochet patterns, amigurumi plushies, and craft guides to add them here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[#EAEAEA]">
                {items.map((item) => (
                  <li key={item.productId} className="flex gap-3 py-4 first:pt-0">
                    <Link
                      href={`/products/${item.slug}`}
                      onClick={() => setCartOpen(false)}
                      className="relative h-16 w-20 shrink-0 overflow-hidden rounded-lg border bg-[#F7F5F2]"
                    >
                      <Image
                        src={item.image}
                        alt={item.title}
                        fill
                        sizes="80px"
                        className="object-cover"
                      />
                    </Link>

                    <div className="flex min-w-0 flex-1 flex-col justify-between">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/products/${item.slug}`}
                          onClick={() => setCartOpen(false)}
                          className="line-clamp-2 text-sm font-medium text-[#222222] hover:underline"
                        >
                          {item.title}
                        </Link>
                        <button
                          type="button"
                          onClick={() => removeItem(item.productId)}
                          aria-label={`Remove ${item.title}`}
                          className="text-[#757575] hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-2 flex items-center justify-between gap-2">
                        <div className="inline-flex items-center rounded-full border border-[#D4D4D4] bg-white">
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.productId, item.quantity - 1)}
                            aria-label="Decrease quantity"
                            className="p-1.5 text-[#222222] hover:bg-[#F7F5F2] rounded-l-full"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="px-2.5 text-xs font-semibold text-[#222222]">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.productId, item.quantity + 1)}
                            aria-label="Increase quantity"
                            className="p-1.5 text-[#222222] hover:bg-[#F7F5F2] rounded-r-full"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <p className="text-sm font-bold text-[#222222]">
                          {formatIDR(item.unitPriceIDR * item.quantity)}
                        </p>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {items.length > 0 && (
            <div className="space-y-3 border-t pt-4 pb-2">
              <div className="flex items-center justify-between text-base font-bold text-[#222222]">
                <span>Subtotal</span>
                <span>{formatIDR(subtotalIDR)}</span>
              </div>
              <button
                type="button"
                onClick={() => openCheckoutForCart()}
                className="w-full rounded-full bg-[#222222] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#3a3a3a]"
              >
                Proceed to Checkout
              </button>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {isCheckoutOpen && (
        <CheckoutSheet
          isOpen={isCheckoutOpen}
          onOpenChange={(open) => {
            setCheckoutOpen(open);
            if (!open) setLastCheckoutResult(null);
          }}
          items={checkoutItems}
          form={form}
          onSubmit={handleCheckoutSubmit}
          isSubmitting={isSubmitting}
          activeGateway={activeGateway}
          checkoutResult={lastCheckoutResult}
          onResetResult={() => setLastCheckoutResult(null)}
        />
      )}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within CartProvider");
  }
  return ctx;
}
