const resolvedUrl = (
  process.env.NEXT_PUBLIC_APP_URL ||
  process.env.APP_BASE_URL ||
  process.env.NEXTAUTH_URL ||
  "https://sewvelvet.com"
).replace(/\/$/, "");

export const siteConfig = {
  name: process.env.STORE_NAME || "SewVelvet",
  description:
    "Instant digital marketplace for sewing patterns, craft templates, ebooks, and creative assets with fast checkout and secure downloads.",
  url: resolvedUrl,
  ogImage: `${resolvedUrl}/opengraph-image`,
  locale: "en_US",
};

export type SiteConfig = typeof siteConfig;
