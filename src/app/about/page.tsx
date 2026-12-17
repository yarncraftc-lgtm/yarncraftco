import type { Metadata } from "next";
import Link from "next/link";
import { siteConfig } from "@/config/site";
import { LegalPageShell } from "@/components/storefront/legal-page-shell";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "About Us",
  description:
    "Learn about SewVelvet — our mission, digital crochet patterns, templates, and instant-download creative resources.",
  alternates: { canonical: "/about" },
  openGraph: {
    title: `About Us | ${siteConfig.name}`,
    description:
      "Learn about SewVelvet — our mission, digital crochet patterns, templates, and instant-download creative resources.",
    url: `${siteConfig.url}/about`,
  },
};

export default function AboutPage() {
  return (
    <LegalPageShell
      title="About SewVelvet"
      subtitle="Original digital patterns, templates, and creative guides crafted for makers worldwide."
    >
      <p>
        Welcome to <strong>SewVelvet</strong> (https://sewvelvet.com). We are an independent
        digital studio dedicated to creating clear, beginner-friendly, and professionally tested
        digital products — including amigurumi crochet patterns, creative kits, productivity
        templates, and step-by-step craft guides.
      </p>

      <h2>Our Mission</h2>
      <p>
        Every pattern and digital asset published on SewVelvet is designed to save you time and
        spark creativity. We focus on clean formatting, detailed instructions, and instant digital
        delivery so you can start your project minutes after checkout — with zero shipping delays
        and zero paper waste.
      </p>

      <h2>What We Offer</h2>
      <ul>
        <li>
          <strong>Instant Digital Downloads:</strong> All files (PDF patterns, ZIP bundles, and
          digital templates) are delivered automatically right after payment confirmation.
        </li>
        <li>
          <strong>Curated Tutorials &amp; Journal:</strong> Visit our{" "}
          <Link href="/blog">Blog &amp; Guides</Link> for free tips, project walkthroughs, and
          creative inspiration.
        </li>
        <li>
          <strong>Verified Buyer Reviews:</strong> Only customers who have purchased an item can
          leave a review, keeping product ratings authentic and helpful.
        </li>
      </ul>

      <h2>Get in Touch</h2>
      <p>
        Have a question about a pattern, need help with a download, or want to collaborate? Visit
        our <Link href="/contact">Contact Us</Link> page or email us directly at{" "}
        <a href="mailto:official@sewvelvet.com">official@sewvelvet.com</a>.
      </p>
    </LegalPageShell>
  );
}
