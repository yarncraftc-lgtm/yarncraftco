import type { Metadata } from "next";
import Link from "next/link";
import { Mail, Clock, HelpCircle } from "lucide-react";
import { siteConfig } from "@/config/site";
import { LegalPageShell } from "@/components/storefront/legal-page-shell";
import { ContactForm } from "@/components/storefront/contact-form";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Contact Us",
  description:
    "Contact YarnCraftCo for order support, digital download assistance, pattern questions, or business inquiries.",
  alternates: { canonical: "/contact" },
  openGraph: {
    title: `Contact Us | ${siteConfig.name}`,
    description:
      "Contact YarnCraftCo for order support, digital download assistance, pattern questions, or business inquiries.",
    url: `${siteConfig.url}/contact`,
  },
};

export default function ContactPage() {
  return (
    <LegalPageShell
      title="Contact Us"
      subtitle="Need help with an order, download link, or pattern question? We are here to help."
    >
      <p>
        If you have questions about any digital pattern on <strong>YarnCraftCo</strong>, need
        assistance accessing your download, or would like to reach out regarding partnerships or
        feedback, send us a message using the form below or email us directly.
      </p>

      <div className="pt-1">
        <ContactForm />
      </div>

      <div className="grid gap-4 pt-2 sm:grid-cols-2">
        <div className="rounded-xl border border-[#EAEAEA] bg-[#F7F5F2] p-5">
          <Mail className="h-5 w-5 text-[#222222]" />
          <h3 className="mt-3 text-base font-semibold text-[#111827]">Email Support</h3>
          <p className="mt-1 text-xs text-[#595959]">
            For order help, download links, and general inquiries:
          </p>
          <p className="mt-2 text-sm">
            <a href="mailto:hello@yarncraftco.com">hello@yarncraftco.com</a>
          </p>
        </div>

        <div className="rounded-xl border border-[#EAEAEA] bg-[#F7F5F2] p-5">
          <Clock className="h-5 w-5 text-[#222222]" />
          <h3 className="mt-3 text-base font-semibold text-[#111827]">Response Time</h3>
          <p className="mt-1 text-xs text-[#595959]">
            We reply to all customer emails within 24–48 business hours, Monday through Saturday.
          </p>
        </div>
      </div>

      <h2>Before You Email About an Order</h2>
      <div className="rounded-xl border border-[#EAEAEA] bg-white p-5">
        <div className="flex items-start gap-3">
          <HelpCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#222222]" />
          <div className="space-y-1.5 text-sm text-[#374151]">
            <p className="font-medium text-[#111827]">Quick tips for faster support:</p>
            <ul>
              <li>Include your Order Number (e.g., INV-...) and the email used at checkout.</li>
              <li>Check your spam or promotions folder for your automated receipt email.</li>
              <li>
                Review our <Link href="/refund-policy">Refund &amp; Digital Delivery Policy</Link>{" "}
                for download limits and expiration details.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </LegalPageShell>
  );
}
