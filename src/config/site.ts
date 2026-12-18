const rawUrl = (
  process.env.NEXT_PUBLIC_APP_URL ||
  process.env.APP_BASE_URL ||
  process.env.NEXTAUTH_URL ||
  "https://www.sewvelvet.com"
).replace(/\/$/, "");

// Normalize apex sewvelvet.com to canonical https://www.sewvelvet.com so sitemap, robots, and canonicals always match
const resolvedUrl = rawUrl.replace(/^https?:\/\/sewvelvet\.com$/i, "https://www.sewvelvet.com");

export const siteConfig = {
  name: process.env.STORE_NAME || "SewVelvet",
  description:
    "Instant digital marketplace for crochet patterns, amigurumi PDF tutorials, and creative craft guides with fast checkout and secure downloads.",
  url: resolvedUrl,
  ogImage: `${resolvedUrl}/opengraph-image`,
  locale: "en_US",
};

export type SiteConfig = typeof siteConfig;
