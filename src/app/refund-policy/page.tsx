import type { Metadata } from "next";
import Link from "next/link";
import { siteConfig } from "@/config/site";
import { LegalPageShell } from "@/components/storefront/legal-page-shell";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Refund & Digital Delivery Policy",
  description:
    "Instant digital download delivery details and refund policy for YarnCraftCo digital products.",
  alternates: { canonical: "/refund-policy" },
  openGraph: {
    title: `Refund & Digital Delivery Policy | ${siteConfig.name}`,
    description:
      "Instant digital download delivery details and refund policy for YarnCraftCo digital products.",
    url: `${siteConfig.url}/refund-policy`,
  },
};

export default function RefundPolicyPage() {
  return (
    <LegalPageShell
      title="Refund & Digital Delivery Policy"
      subtitle="Clear expectations for instant digital downloads and order support."
      lastUpdated="December 2026"
    >
      <h2>1. Instant Digital Delivery</h2>
      <p>
        Every product sold on <strong>YarnCraftCo</strong> is a digital file delivered
        electronically. Immediately after your payment is confirmed:
      </p>
      <ul>
        <li>You are redirected to your order confirmation page with active download buttons.</li>
        <li>An automated receipt containing your secure download links is emailed to you.</li>
        <li>
          If you create or sign into an account with the same email, your purchases remain
          accessible from your account portal.
        </li>
      </ul>

      <h2>2. Refund Policy</h2>
      <p>
        Because digital products cannot be returned once accessed or downloaded,{" "}
        <strong>all sales of digital downloads are generally final</strong>. However, customer
        satisfaction matters to us, and we will gladly assist or issue a refund in the following
        situations:
      </p>
      <ul>
        <li>
          <strong>Duplicate Purchase:</strong> You accidentally purchased the exact same digital
          product more than once.
        </li>
        <li>
          <strong>Corrupted or Missing File:</strong> The downloaded file is defective and we are
          unable to provide a working replacement within 48 hours.
        </li>
        <li>
          <strong>Unresolved Download Issue:</strong> You were charged for an order but never
          received access to the file.
        </li>
      </ul>

      <h2>3. How to Request Support or a Refund</h2>
      <p>
        Please email <a href="mailto:hello@yarncraftco.com">hello@yarncraftco.com</a> within
        7 days of purchase with your order number and a brief description of the issue, or visit
        our <Link href="/contact">Contact Us</Link> page.
      </p>
    </LegalPageShell>
  );
}
