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
    const raw = settings?.storeName;
    if (!raw || /^sew\s*velvet$/i.test(raw.trim())) {
      return siteConfig.name;
    }
    return raw;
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
      "crochet patterns",
      "free crochet patterns",
      "amigurumi PDF patterns",
      "crochet blanket patterns",
      "temperature blanket crochet",
      "beginner crochet tutorials",
      "granny square blanket",
      "instant digital downloads",
      "DIY plushie patterns",
      "printable craft patterns",
      storeName,
    ],
    alternates: {
      canonical: "/",
      types: {
        "application/rss+xml": `${siteConfig.url}/feed.xml`,
        "text/plain": `${siteConfig.url}/llms.txt`,
      },
    },
    verification: {
      google:
        process.env.GOOGLE_SITE_VERIFICATION || "kUgOfjeI2JJBFpVuau3UEBlf95em_9S2PVJLR2TKroM",
      ...(process.env.PINTEREST_DOMAIN_VERIFY
        ? { other: { "p:domain_verify": process.env.PINTEREST_DOMAIN_VERIFY } }
        : {}),
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
    openGraph: {
      title: `${storeName} — Crochet Blog, Free Patterns & Pattern Shop`,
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
      title: `${storeName} — Crochet Blog, Free Patterns & Pattern Shop`,
      description: siteConfig.description,
      images: [siteConfig.ogImage],
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#D44D7A",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const gaId = process.env.NEXT_PUBLIC_GA_ID || "G-NWL7N6LRY6";

  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${frauncesSerif.variable} min-h-screen bg-background font-sans antialiased`}
      >
        <Script
          src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag('js', new Date()); gtag('config', '${gaId}', { send_page_view: true });`}
        </Script>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
