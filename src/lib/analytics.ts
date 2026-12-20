export const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_ID || "G-NWL7N6LRY6";

export interface GaEcommerceItem {
  item_id: string;
  item_name: string;
  price: number;
  quantity?: number;
  item_category?: string;
}

function sendGtagEvent(eventName: string, params: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  const win = window as unknown as { gtag?: (...args: unknown[]) => void };
  if (typeof win.gtag === "function") {
    win.gtag("event", eventName, params);
  }
}

export function trackViewItem(item: GaEcommerceItem) {
  sendGtagEvent("view_item", {
    currency: "USD",
    value: item.price,
    items: [{ ...item, quantity: item.quantity ?? 1 }],
  });
}

export function trackAddToCart(item: GaEcommerceItem) {
  const qty = item.quantity ?? 1;
  sendGtagEvent("add_to_cart", {
    currency: "USD",
    value: item.price * qty,
    items: [{ ...item, quantity: qty }],
  });
}

export function trackBeginCheckout(items: GaEcommerceItem[], value: number) {
  sendGtagEvent("begin_checkout", {
    currency: "USD",
    value,
    items: items.map((i) => ({ ...i, quantity: i.quantity ?? 1 })),
  });
}

export function trackPurchase({
  transactionId,
  value,
  items,
}: {
  transactionId: string;
  value: number;
  items: GaEcommerceItem[];
}) {
  if (typeof window === "undefined") return;
  const dedupeKey = `yarncraftco:ga_purchase:${transactionId}`;
  try {
    if (window.sessionStorage.getItem(dedupeKey)) return;
    window.sessionStorage.setItem(dedupeKey, "1");
  } catch {
    // ignore storage errors
  }
  sendGtagEvent("purchase", {
    transaction_id: transactionId,
    currency: "USD",
    value,
    items: items.map((i) => ({ ...i, quantity: i.quantity ?? 1 })),
  });
}
