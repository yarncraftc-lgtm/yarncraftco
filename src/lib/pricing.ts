export interface ShopSaleConfig {
  enabled: boolean;
  percent: number;
  label: string | null;
  endsAt: string | Date | null;
}

export function isShopSaleActive(sale?: ShopSaleConfig | null, now = new Date()): boolean {
  if (!sale || !sale.enabled) return false;
  if (!Number.isFinite(sale.percent) || sale.percent <= 0 || sale.percent >= 100) return false;
  if (sale.endsAt) {
    const end = sale.endsAt instanceof Date ? sale.endsAt : new Date(sale.endsAt);
    if (Number.isFinite(end.getTime()) && end.getTime() < now.getTime()) {
      return false;
    }
  }
  return true;
}

export function getEffectivePrice(
  product: { priceIDR: number; salePriceIDR?: number | null },
  shopSale?: ShopSaleConfig | null,
): {
  effectivePriceIDR: number;
  originalPriceIDR: number;
  discountPercent: number | null;
  isShopSaleApplied: boolean;
} {
  const base = product.priceIDR;
  const itemSale =
    typeof product.salePriceIDR === "number" &&
    product.salePriceIDR > 0 &&
    product.salePriceIDR < base
      ? product.salePriceIDR
      : null;

  const shopActive = isShopSaleActive(shopSale);
  const shopSalePrice = shopActive
    ? Math.max(1000, Math.round((base * (100 - shopSale!.percent)) / 100))
    : null;

  let effective = base;
  let isShopSaleApplied = false;

  if (itemSale !== null && itemSale < effective) {
    effective = itemSale;
  }
  if (shopSalePrice !== null && shopSalePrice < effective) {
    effective = shopSalePrice;
    isShopSaleApplied = true;
  }

  const discountPercent =
    effective < base ? Math.round(((base - effective) / base) * 100) : null;

  return {
    effectivePriceIDR: effective,
    originalPriceIDR: base,
    discountPercent,
    isShopSaleApplied,
  };
}
