"use client";

import { SessionProvider } from "next-auth/react";
import type { ReactNode } from "react";
import { ThemeProvider } from "./theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { CartProvider } from "@/components/storefront/cart-provider";
import { CookieConsentBanner } from "@/components/storefront/cookie-consent-banner";

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <SessionProvider refetchOnWindowFocus={false}>
        <CartProvider>
          {children}
          <CookieConsentBanner />
          <Toaster richColors position="top-center" />
        </CartProvider>
      </SessionProvider>
    </ThemeProvider>
  );
}
