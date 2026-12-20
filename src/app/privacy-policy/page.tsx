import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { LegalPageShell } from "@/components/storefront/legal-page-shell";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "Read the YarnCraftCo Privacy Policy covering personal data, cookies, Google AdSense advertising, and payment processing.",
  alternates: { canonical: "/privacy-policy" },
  openGraph: {
    title: `Privacy Policy | ${siteConfig.name}`,
    description:
      "Read the YarnCraftCo Privacy Policy covering personal data, cookies, Google AdSense advertising, and payment processing.",
    url: `${siteConfig.url}/privacy-policy`,
  },
};

export default function PrivacyPolicyPage() {
  return (
    <LegalPageShell
      title="Privacy Policy"
      subtitle="How YarnCraftCo collects, uses, and protects your information."
      lastUpdated="December 2026"
    >
      <p>
        At <strong>YarnCraftCo</strong> (accessible from{" "}
        <a href="https://www.yarncraftco.com">https://www.yarncraftco.com</a>), protecting the privacy of
        our visitors and customers is a top priority. This Privacy Policy explains what information
        we collect, how we use it, and your rights regarding your personal data.
      </p>

      <h2>1. Information We Collect</h2>
      <ul>
        <li>
          <strong>Order &amp; Account Information:</strong> When you purchase a digital product or
          create an account, we collect your name, email address, and optional phone number solely
          to fulfill your digital downloads, email your purchase receipt, and provide support.
        </li>
        <li>
          <strong>Payment Information:</strong> All payments are securely processed by our Merchant
          of Record partner (Polar.sh / Stripe). We do not store credit card numbers or CVV codes on
          our servers.
        </li>
        <li>
          <strong>Log &amp; Usage Data:</strong> Like most websites, we record standard technical
          data such as page views, browser type, and referring URLs to improve site performance and
          prevent fraud.
        </li>
      </ul>

      <h2>2. Cookies &amp; Web Beacons</h2>
      <p>
        YarnCraftCo uses cookies to maintain your shopping cart, keep you signed in, remember your
        preferences, and understand how visitors interact with our content. You can disable cookies
        through your individual browser settings at any time.
      </p>

      <h2>3. Google AdSense &amp; Third-Party Advertising</h2>
      <p>
        We may display advertisements served by <strong>Google AdSense</strong> and other
        third-party advertising partners. Third-party vendors, including Google, use cookies (such
        as the DART cookie) to serve ads based on your prior visits to this website or other
        websites on the internet.
      </p>
      <ul>
        <li>
          Google&apos;s use of advertising cookies enables it and its partners to serve ads to users
          based on their visits to YarnCraftCo and other sites across the web.
        </li>
        <li>
          You may opt out of personalized advertising at any time by visiting{" "}
          <a
            href="https://adssettings.google.com"
            target="_blank"
            rel="noopener noreferrer"
          >
            Google Ads Settings
          </a>{" "}
          or by visiting{" "}
          <a
            href="https://www.aboutads.info/choices/"
            target="_blank"
            rel="noopener noreferrer"
          >
            www.aboutads.info
          </a>
          .
        </li>
      </ul>

      <h2>4. How We Use Your Information</h2>
      <ul>
        <li>Deliver your purchased digital downloads and order receipts immediately.</li>
        <li>Verify purchases for customer product reviews and account download portals.</li>
        <li>Send occasional store updates or discount offers (you may unsubscribe at any time).</li>
        <li>Prevent unauthorized downloads, spam, and fraudulent transactions.</li>
      </ul>

      <h2>5. Your Privacy Rights (GDPR &amp; CCPA)</h2>
      <p>
        Depending on your location, you have the right to request access to, correction of, or
        deletion of your personal data held by YarnCraftCo. To exercise any of these rights, please
        email us at <a href="mailto:hello@yarncraftco.com">hello@yarncraftco.com</a>.
      </p>

      <h2>6. Children&apos;s Privacy</h2>
      <p>
        YarnCraftCo does not knowingly collect personally identifiable information from children
        under the age of 13. If you believe your child provided personal information on our site,
        please contact us immediately so we can promptly remove it.
      </p>

      <h2>7. Contact</h2>
      <p>
        If you have questions about this Privacy Policy, email{" "}
        <a href="mailto:hello@yarncraftco.com">hello@yarncraftco.com</a>.
      </p>
    </LegalPageShell>
  );
}
