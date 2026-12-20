import type { Metadata } from "next";
import Link from "next/link";
import { siteConfig } from "@/config/site";
import { LegalPageShell } from "@/components/storefront/legal-page-shell";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description:
    "Terms of Service and digital product licensing terms for YarnCraftCo (www.yarncraftco.com).",
  alternates: { canonical: "/terms" },
  openGraph: {
    title: `Terms & Conditions | ${siteConfig.name}`,
    description:
      "Terms of Service and digital product licensing terms for YarnCraftCo (www.yarncraftco.com).",
    url: `${siteConfig.url}/terms`,
  },
};

export default function TermsPage() {
  return (
    <LegalPageShell
      title="Terms & Conditions"
      subtitle="Rules and licensing terms governing your use of YarnCraftCo and its digital products."
      lastUpdated="December 2026"
    >
      <p>
        By accessing or purchasing from <strong>YarnCraftCo</strong> (https://www.yarncraftco.com), you
        agree to be bound by these Terms &amp; Conditions. Please read them carefully before using
        our website or downloading our digital files.
      </p>

      <h2>1. Digital Products Only</h2>
      <p>
        All items sold on YarnCraftCo are <strong>digital downloads</strong> (such as PDF patterns,
        templates, and digital bundles). No physical items are shipped. Files become available
        immediately after payment confirmation.
      </p>

      <h2>2. License &amp; Intellectual Property</h2>
      <ul>
        <li>
          All patterns, designs, graphics, templates, and written guides are the intellectual
          property of YarnCraftCo and protected by copyright law.
        </li>
        <li>
          Your purchase grants you a non-exclusive, non-transferable license for personal use.
        </li>
        <li>
          You may <strong>not</strong> resell, redistribute, share, upload to public file-sharing
          sites, or claim our digital files or patterns as your own work.
        </li>
      </ul>

      <h2>3. Pricing &amp; Payments</h2>
      <p>
        All prices are listed in US Dollars (USD) unless stated otherwise. Payments are processed
        securely through our authorized payment partner. We reserve the right to update product
        prices or run promotional storewide sales at any time.
      </p>

      <h2>4. Refunds &amp; Delivery</h2>
      <p>
        Because digital files are delivered instantaneously, please review our{" "}
        <Link href="/refund-policy">Refund &amp; Digital Delivery Policy</Link> before completing
        your purchase.
      </p>

      <h2>5. User Accounts &amp; Reviews</h2>
      <p>
        Customers may create an account to access their order history and publish verified reviews
        on products they have purchased. We reserve the right to remove reviews that contain spam,
        abusive language, or fraudulent content.
      </p>

      <h2>6. Limitation of Liability</h2>
      <p>
        YarnCraftCo provides all website content and digital files &ldquo;as is&rdquo; without
        warranties of any kind. In no event shall YarnCraftCo be liable for any indirect,
        incidental, or consequential damages arising from the use of our website or products.
      </p>

      <h2>7. Contact</h2>
      <p>
        Questions regarding these Terms should be sent to{" "}
        <a href="mailto:hello@yarncraftco.com">hello@yarncraftco.com</a>.
      </p>
    </LegalPageShell>
  );
}
