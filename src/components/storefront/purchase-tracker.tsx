"use client";

import { useEffect } from "react";
import { trackPurchase, type GaEcommerceItem } from "@/lib/analytics";

export function PurchaseTracker({
  transactionId,
  value,
  items,
}: {
  transactionId: string;
  value: number;
  items: GaEcommerceItem[];
}) {
  useEffect(() => {
    trackPurchase({ transactionId, value, items });
  }, [items, transactionId, value]);

  return null;
}
