import Link from "next/link";
import type { ReactNode } from "react";
import { prisma } from "@/lib/prisma";
import { toPublicSettings } from "@/lib/serializers";
import {
  EtsyFooter,
  EtsyHeader,
  MobileIosBottomNav,
} from "@/components/storefront/storefront-chrome";

export async function LegalPageShell({
  title,
  subtitle,
  lastUpdated,
  children,
}: {
  title: string;
  subtitle?: string;
  lastUpdated?: string;
  children: ReactNode;
}) {
  const settingsRecord = await prisma.settings
    .findFirst({ orderBy: { createdAt: "desc" } })
    .catch(() => null);
  const settings = toPublicSettings(settingsRecord);

  return (
    <div className="min-h-screen overflow-x-hidden bg-white text-[#222222]">
      <EtsyHeader settings={settings} />

      <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-xs text-[#6B7280]">
          <Link href="/" className="hover:text-[#222222] hover:underline">
            Home
          </Link>
          <span>/</span>
          <span className="text-[#222222]">{title}</span>
        </nav>

        <header className="mb-8 border-b border-[#EAEAEA] pb-6">
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#222222] sm:text-4xl">
            {title}
          </h1>
          {subtitle && <p className="mt-2 text-sm leading-relaxed text-[#595959] sm:text-base">{subtitle}</p>}
          {lastUpdated && (
            <p className="mt-3 text-xs text-[#757575]">Last updated: {lastUpdated}</p>
          )}
        </header>

        <div className="space-y-6 text-sm leading-7 text-[#374151] sm:text-[15px] [&_a]:font-medium [&_a]:text-[#D44D7A] [&_a]:underline [&_h2]:pt-3 [&_h2]:font-serif [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-[#111827] [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
          {children}
        </div>
      </main>

      <EtsyFooter settings={settings} />
      <MobileIosBottomNav />
    </div>
  );
}
