"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Cookie, X } from "lucide-react";

const CONSENT_STORAGE_KEY = "yarncraftco:cookie-consent";
const CONSENT_EVENT = "yarncraftco:open-cookie-banner";

type ConsentChoice = "accepted" | "essential";

export function openCookieConsentBanner() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(CONSENT_EVENT));
  }
}

export function CookieConsentBanner() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CONSENT_STORAGE_KEY);
      if (!saved) {
        setVisible(true);
      }
    } catch {
      setVisible(true);
    }

    const handleReopen = () => setVisible(true);
    window.addEventListener(CONSENT_EVENT, handleReopen);
    return () => window.removeEventListener(CONSENT_EVENT, handleReopen);
  }, []);

  if (pathname?.startsWith("/admin") || !visible) {
    return null;
  }

  const saveChoice = (choice: ConsentChoice) => {
    try {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, choice);
      document.cookie = `yarncraftco_consent=${choice}; path=/; max-age=31536000; SameSite=Lax`;
      const win = window as unknown as { gtag?: (...args: unknown[]) => void };
      if (typeof win.gtag === "function") {
        win.gtag("consent", "update", {
          ad_storage: choice === "accepted" ? "granted" : "denied",
          ad_user_data: choice === "accepted" ? "granted" : "denied",
          ad_personalization: choice === "accepted" ? "granted" : "denied",
          analytics_storage: choice === "accepted" ? "granted" : "denied",
        });
      }
    } catch {
      // Ignore storage errors in restricted browsing modes
    }
    setVisible(false);
  };

  return (
    <aside
      role="dialog"
      aria-label="Cookie consent"
      className="fixed right-4 bottom-20 left-4 z-50 mx-auto max-w-2xl rounded-2xl border border-[#E5E3DD] bg-white/98 p-4 shadow-2xl backdrop-blur sm:p-5 md:bottom-5"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FCE8EF] text-[#D44D7A]">
          <Cookie className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-[#1F1D1B]">We value your privacy</p>
              <p className="mt-1 text-xs leading-relaxed text-[#595959]">
                YarnCraftCo uses essential cookies for your cart and account, plus analytics and
                Google AdSense advertising cookies to keep our free crochet guides online. Read our{" "}
                <Link
                  href="/cookie-policy"
                  className="font-medium text-[#D44D7A] underline underline-offset-2 hover:text-[#B53762]"
                >
                  Cookie Policy
                </Link>{" "}
                and{" "}
                <Link
                  href="/privacy-policy"
                  className="font-medium text-[#D44D7A] underline underline-offset-2 hover:text-[#B53762]"
                >
                  Privacy Policy
                </Link>
                .
              </p>
            </div>
            <button
              type="button"
              onClick={() => saveChoice("essential")}
              aria-label="Dismiss cookie banner"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#757575] transition-colors hover:bg-[#F7F5F2] hover:text-[#1F1D1B]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => saveChoice("accepted")}
              className="rounded-full bg-[#D44D7A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#B53762]"
            >
              Accept All
            </button>
            <button
              type="button"
              onClick={() => saveChoice("essential")}
              className="rounded-full border border-[#D4CFC9] bg-white px-4 py-2 text-xs font-semibold text-[#1F1D1B] transition-colors hover:bg-[#F7F5F2]"
            >
              Essential Only
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
