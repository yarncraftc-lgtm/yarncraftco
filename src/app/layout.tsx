import type { Metadata, Viewport } from "next";
import { unstable_cache } from "next/cache";
import Script from "next/script";
import { Fraunces, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { prisma } from "@/lib/prisma";
import { siteConfig } from "@/config/site";
import { AppProviders } from "@/components/providers/app-providers";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

const frauncesSerif = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
});

const getCachedStoreName = unstable_cache(
  async () => {
    const settings = await prisma.settings
      .findFirst({ orderBy: { createdAt: "desc" }, select: { storeName: true } })
      .catch(() => null);
    return settings?.storeName || siteConfig.name;
  },
  ["layout-store-name"],
  { revalidate: 300 },
);

export async function generateMetadata(): Promise<Metadata> {
  const storeName = await getCachedStoreName();

  return {
    title: {
      default: `${storeName} — Instant Digital Downloads`,
      template: `%s | ${storeName}`,
    },
    description: siteConfig.description,
    metadataBase: new URL(siteConfig.url),
    applicationName: storeName,
    manifest: "/manifest.webmanifest",
    icons: {
      icon: [
        { url: "/favicon.svg", type: "image/svg+xml" },
        { url: "/icon", sizes: "64x64", type: "image/png" },
      ],
      apple: [{ url: "/apple-icon", sizes: "180x180", type: "image/png" }],
      shortcut: ["/favicon.svg"],
    },
    keywords: [
      "sewing patterns",
      "crochet patterns",
      "amigurumi PDF patterns",
      "instant digital downloads",
      "printable craft patterns",
      "DIY plushie patterns",
      "digital craft templates",
      storeName,
    ],
    alternates: {
      canonical: "/",
      types: {
        "application/rss+xml": `${siteConfig.url}/feed.xml`,
      },
    },
    ...(process.env.GOOGLE_SITE_VERIFICATION || process.env.PINTEREST_DOMAIN_VERIFY
      ? {
          verification: {
            ...(process.env.GOOGLE_SITE_VERIFICATION
              ? { google: process.env.GOOGLE_SITE_VERIFICATION }
              : {}),
            ...(process.env.PINTEREST_DOMAIN_VERIFY
              ? { other: { "p:domain_verify": process.env.PINTEREST_DOMAIN_VERIFY } }
              : {}),
          },
        }
      : {}),
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
    openGraph: {
      title: `${storeName} — Instant Digital Downloads`,
      description: siteConfig.description,
      url: siteConfig.url,
      siteName: storeName,
      images: [
        {
          url: siteConfig.ogImage,
          width: 1200,
          height: 630,
          alt: storeName,
        },
      ],
      locale: siteConfig.locale,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: `${storeName} — Instant Digital Downloads`,
      description: siteConfig.description,
      images: [siteConfig.ogImage],
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#C2593F",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const gaId = process.env.NEXT_PUBLIC_GA_ID;

  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${frauncesSerif.variable} min-h-screen bg-background font-sans antialiased`}
      >
        {gaId && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
              strategy="afterInteractive"
            />
            <Script id="google-analytics" strategy="afterInteractive">
              {`window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag('js', new Date()); gtag('config', '${gaId}');`}
            </Script>
          </>
        )}
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
