const rawUrl = (
  process.env.NEXT_PUBLIC_APP_URL ||
  process.env.APP_BASE_URL ||
  process.env.NEXTAUTH_URL ||
  "https://www.yarncraftco.com"
).replace(/\/$/, "");

// Normalize apex yarncraftco.com to canonical https://www.yarncraftco.com so sitemap, robots, and canonicals always match
const resolvedUrl = rawUrl.replace(/^https?:\/\/yarncraftco\.com$/i, "https://www.yarncraftco.com");

export const siteConfig = {
  name: process.env.STORE_NAME || "YarnCraftCo",
  description:
    "Instant digital marketplace for crochet patterns, amigurumi PDF tutorials, and creative yarn craft guides with fast checkout and secure downloads.",
  url: resolvedUrl,
  ogImage: `${resolvedUrl}/opengraph-image`,
  locale: "en_US",
};

export type SiteConfig = typeof siteConfig;
