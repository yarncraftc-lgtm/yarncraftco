import type { Metadata } from "next";
import { LegalPageShell } from "@/components/storefront/legal-page-shell";
import { siteConfig } from "@/config/site";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Cookie Policy",
  description:
    "How YarnCraftCo uses essential, analytics, and Google AdSense advertising cookies, and how to manage your preferences.",
  alternates: { canonical: "/cookie-policy" },
  openGraph: {
    title: "Cookie Policy | YarnCraftCo",
    description:
      "How YarnCraftCo uses essential, analytics, and Google AdSense advertising cookies, and how to manage your preferences.",
    url: `${siteConfig.url}/cookie-policy`,
    type: "website",
  },
};

export default function CookiePolicyPage() {
  return (
    <LegalPageShell
      title="Cookie Policy"
      subtitle="Clear information about the cookies and local storage technologies used on YarnCraftCo."
      lastUpdated="December 2026"
    >
      <p>
        This Cookie Policy explains how <strong>YarnCraftCo</strong> ({siteConfig.url}) uses cookies,
        local storage, and similar technologies when you browse our catalog, read our crochet and
        craft guides, or purchase digital downloads.
      </p>

      <h2>1. What Are Cookies?</h2>
      <p>
        Cookies are small text files stored on your browser or device when you visit a website. They
        help the site remember your shopping cart, keep you signed in securely, measure site
        performance, and deliver relevant content and advertising.
      </p>

      <h2>2. Types of Cookies We Use</h2>
      <ul>
        <li>
          <strong>Strictly Necessary / Essential Cookies:</strong> Required for core functionality
          such as account sign-in sessions (NextAuth authentication), security/CSRF protection, and
          remembering items in your shopping cart and favorites via browser storage. The website
          cannot function properly without these.
        </li>
        <li>
          <strong>Analytics &amp; Performance Cookies:</strong> We may use Google Analytics to
          understand aggregate traffic patterns, popular tutorials, and page load performance so we
          can improve our patterns and guides.
        </li>
        <li>
          <strong>Advertising Cookies (Google AdSense):</strong> Third-party vendors, including
          Google, use cookies (such as the Google advertising cookie) to serve ads based on your
          prior visits to YarnCraftCo or other websites across the internet. Google&rsquo;s use of
          advertising cookies enables it and its partners to serve ads to you based on your visits
          to this site and/or other sites on the internet.
        </li>
      </ul>

      <h2>3. Managing &amp; Opting Out of Cookies</h2>
      <p>You can control or disable cookies at any time:</p>
      <ul>
        <li>
          <strong>Google Personalized Ads Opt-Out:</strong> Visit{" "}
          <a
            href="https://www.google.com/settings/ads"
            target="_blank"
            rel="noopener noreferrer"
          >
            Google Ads Settings
          </a>{" "}
          to turn off personalized advertising.
        </li>
        <li>
          <strong>Industry Opt-Out Tools:</strong> You can opt out of third-party vendor cookies for
          personalized advertising at{" "}
          <a href="https://www.aboutads.info/choices/" target="_blank" rel="noopener noreferrer">
            aboutads.info/choices
          </a>{" "}
          or{" "}
          <a href="https://www.youronlinechoices.eu/" target="_blank" rel="noopener noreferrer">
            youronlinechoices.eu
          </a>{" "}
          (EEA/UK).
        </li>
        <li>
          <strong>Browser Controls:</strong> Most browsers allow you to block or delete cookies via
          Settings &rarr; Privacy &amp; Security. Note that disabling essential cookies may affect
          signing in or retaining cart items.
        </li>
      </ul>

      <h2>4. Updates &amp; Contact</h2>
      <p>
        We may update this Cookie Policy periodically to reflect legal or operational changes. For
        questions about cookies or privacy on YarnCraftCo, please review our{" "}
        <a href="/privacy-policy">Privacy Policy</a> or email us at{" "}
        <a href="mailto:hello@yarncraftco.com">hello@yarncraftco.com</a>.
      </p>
    </LegalPageShell>
  );
}
