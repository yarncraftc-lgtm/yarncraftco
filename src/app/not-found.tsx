import Link from "next/link";
import { BookOpen, Home, Mail, Search } from "lucide-react";
import { getCachedPublicSettings } from "@/lib/settings-cache";
import { EtsyFooter, EtsyHeader } from "@/components/storefront/storefront-chrome";
import { YarnCraftMark } from "@/components/brand/yarncraftco-logo";

export default async function NotFound() {
  const settings = await getCachedPublicSettings().catch(() => null);

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#1F1D1B]">
      <EtsyHeader settings={settings} />

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 py-16 text-center sm:px-6 sm:py-24">
        <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FCE8EF] shadow-sm">
          <YarnCraftMark className="h-10 w-10" />
        </div>

        <p className="text-xs font-semibold tracking-widest text-[#D44D7A] uppercase">
          Error 404 · Page Not Found
        </p>
        <h1 className="mt-2 font-serif text-3xl font-bold tracking-tight text-[#1F1D1B] sm:text-4xl">
          Looks like this stitch came loose
        </h1>
        <p className="mt-3 max-w-lg text-sm leading-relaxed text-[#595959] sm:text-base">
          The pattern, guide, or page you were looking for may have been moved or retired. You can
          browse our full crochet pattern catalog or explore our free tutorials below.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/shop"
            className="inline-flex items-center gap-2 rounded-full bg-[#D44D7A] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#B53762]"
          >
            <Home className="h-4 w-4" />
            <span>Browse Pattern Shop</span>
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-[#D4CFC9] bg-white px-6 py-2.5 text-sm font-semibold text-[#1F1D1B] transition-colors hover:bg-[#FDF9FA]"
          >
            <BookOpen className="h-4 w-4 text-[#D44D7A]" />
            <span>Read Blog &amp; Guides</span>
          </Link>
          <Link
            href="/contact"
            className="inline-flex items-center gap-2 rounded-full border border-[#D4CFC9] bg-white px-5 py-2.5 text-sm font-semibold text-[#1F1D1B] transition-colors hover:bg-[#F7F5F2]"
          >
            <Mail className="h-4 w-4 text-[#595959]" />
            <span>Contact Support</span>
          </Link>
        </div>

        <div className="mt-10 flex items-center gap-2 rounded-full bg-[#F7F5F2] px-4 py-2 text-xs text-[#595959]">
          <Search className="h-3.5 w-3.5 text-[#D44D7A]" />
          <span>Tip: Use the search bar at the top to find any animal, plushie, or doll pattern.</span>
        </div>
      </main>

      <EtsyFooter settings={settings} />
    </div>
  );
}
