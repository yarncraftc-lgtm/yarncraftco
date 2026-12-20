import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { siteConfig } from "@/config/site";
import { LegalPageShell } from "@/components/storefront/legal-page-shell";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "About Us",
  description:
    "Meet the founder behind YarnCraftCo — our editorial mission, beginner-friendly crochet patterns, and instant-download craft guides.",
  alternates: { canonical: "/about" },
  openGraph: {
    title: `About Us | ${siteConfig.name}`,
    description:
      "Meet the founder behind YarnCraftCo — our editorial mission, beginner-friendly crochet patterns, and instant-download craft guides.",
    url: `${siteConfig.url}/about`,
  },
};

export default function AboutPage() {
  return (
    <LegalPageShell
      title="About YarnCraftCo"
      subtitle="Original crochet patterns, amigurumi tutorials, and instant-download craft guides created for makers worldwide."
    >
      <p>
        Welcome to <strong>YarnCraftCo</strong> ({siteConfig.url}). We are an independent digital
        craft studio dedicated to publishing clear, beginner-friendly, and carefully structured
        amigurumi crochet patterns, plush toy PDFs, and step-by-step craft guides.
      </p>

      <h2>Meet the Founder</h2>
      <div className="flex flex-col items-start gap-5 rounded-2xl border border-[#EAEAEA] bg-[#F7F5F2] p-5 sm:flex-row sm:items-center sm:p-6">
        <Image
          src="/founder-avatar.svg"
          alt="Muhammad Tanveer Yaseen — Founder of YarnCraftCo"
          width={96}
          height={96}
          className="h-24 w-24 shrink-0 rounded-full border-2 border-white shadow-sm"
        />
        <div className="space-y-1.5">
          <p className="text-xs font-semibold tracking-wider text-[#3D6B59] uppercase">
            Founder &amp; Pattern Curator
          </p>
          <h3 className="font-serif text-xl font-semibold text-[#1F1D1B]">
            Muhammad Tanveer Yaseen
          </h3>
          <p className="text-sm leading-relaxed text-[#4B4742]">
            Muhammad Tanveer Yaseen founded YarnCraftCo to bring makers a clean, distraction-free
            library of instant-download PDF patterns and practical crochet education. Every tutorial
            on our blog—from hook sizing charts and magic ring alternatives to safe plushie
            stuffing—is written to help beginners finish projects they are proud to gift and keep.
          </p>
        </div>
      </div>

      <h2>Our Editorial &amp; Quality Standards</h2>
      <p>
        Every pattern and guide published on YarnCraftCo is reviewed for clarity, consistent US
        crochet terminology, stitch-count accuracy, and crisp printable PDF formatting. We focus on
        instant digital delivery so you can start your next handmade project minutes after
        checkout—with zero shipping delays and zero paper waste.
      </p>

      <h2>What We Offer</h2>
      <ul>
        <li>
          <strong>Instant Digital PDF Patterns:</strong> All digital files are delivered
          automatically right after checkout via your order confirmation page and email receipt.
        </li>
        <li>
          <strong>Free Crochet Guides &amp; Tutorials:</strong> Visit our{" "}
          <Link href="/blog">Free Guides &amp; Blog</Link> for yarn comparisons, safety eye sizing
          charts, stitch abbreviation guides, and beginner tips.
        </li>
        <li>
          <strong>Verified Buyer Reviews:</strong> Only customers who have purchased a pattern can
          submit a review, keeping ratings authentic and helpful.
        </li>
      </ul>

      <h2>Get in Touch</h2>
      <p>
        Have a question about a pattern, need help with a download, or want to collaborate? Use our{" "}
        <Link href="/contact">Contact Form</Link> or email us directly at{" "}
        <a href="mailto:hello@yarncraftco.com">hello@yarncraftco.com</a>.
      </p>
    </LegalPageShell>
  );
}
