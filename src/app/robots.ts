import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

const PUBLIC_ALLOW = [
  "/",
  "/shop",
  "/products/",
  "/blog",
  "/blog/",
  "/about",
  "/contact",
  "/privacy-policy",
  "/cookie-policy",
  "/terms",
  "/refund-policy",
  "/disclaimer",
  "/dmca",
  "/llms.txt",
  "/llms-full.txt",
  "/feed.xml",
  "/sitemap.xml",
  "/api/media/",
];

const PRIVATE_DISALLOW = [
  "/admin",
  "/admin/",
  "/account",
  "/account/",
  "/auth/",
  "/success",
  "/download/",
  "/api/",
];

/**
 * Explicitly welcomes traditional search engines AND all major AI search,
 * assistant browsing, and recommendation crawlers (OpenAI/ChatGPT, Anthropic/Claude,
 * Perplexity, Google Gemini, Apple Intelligence, Meta AI, Amazon, Cohere, Mistral,
 * You.com, Common Crawl, xAI, ByteDance).
 */
const AI_AND_SEARCH_CRAWLERS = [
  "Googlebot",
  "Googlebot-Image",
  "Google-Extended",
  "Gemini-Deep-Research",
  "Bingbot",
  "DuckDuckBot",
  "Applebot",
  "Applebot-Extended",
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-Web",
  "anthropic-ai",
  "PerplexityBot",
  "Perplexity-User",
  "Meta-ExternalAgent",
  "Meta-ExternalFetcher",
  "FacebookBot",
  "Amazonbot",
  "cohere-ai",
  "MistralAI-User",
  "YouBot",
  "CCBot",
  "Bytespider",
  "GrokBot",
  "xAI-Bot",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: PUBLIC_ALLOW,
        disallow: PRIVATE_DISALLOW,
      },
      ...AI_AND_SEARCH_CRAWLERS.map((userAgent) => ({
        userAgent,
        allow: PUBLIC_ALLOW,
        disallow: PRIVATE_DISALLOW,
      })),
    ],
    sitemap: `${siteConfig.url}/sitemap.xml`,
    host: siteConfig.url,
  };
}
