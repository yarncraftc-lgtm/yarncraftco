import type { Metadata } from "next";
import { LegalPageShell } from "@/components/storefront/legal-page-shell";
import { siteConfig } from "@/config/site";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "DMCA & Copyright Policy",
  description:
    "Digital Millennium Copyright Act (DMCA) takedown notice and intellectual property policy for YarnCraftCo.",
  alternates: { canonical: "/dmca" },
  openGraph: {
    title: "DMCA & Copyright Policy | YarnCraftCo",
    description:
      "Digital Millennium Copyright Act (DMCA) takedown notice and intellectual property policy for YarnCraftCo.",
    url: `${siteConfig.url}/dmca`,
    type: "website",
  },
};

export default function DmcaPage() {
  return (
    <LegalPageShell
      title="DMCA & Copyright Policy"
      subtitle="How YarnCraftCo respects intellectual property rights and responds to copyright notices."
      lastUpdated="December 2026"
    >
      <p>
        <strong>YarnCraftCo</strong> ({siteConfig.url}) respects the intellectual property rights of
        designers, authors, artists, and brand owners, and expects all visitors and contributors to
        do the same. In accordance with the Digital Millennium Copyright Act of 1998 (17 U.S.C. §
        512, the &ldquo;DMCA&rdquo;), we respond promptly to valid notices of alleged copyright
        infringement.
      </p>

      <h2>1. Originality &amp; Licensing Commitment</h2>
      <p>
        All digital crochet patterns, sewing templates, tutorials, and editorial guides published on
        YarnCraftCo are intended to be original creative works or properly licensed digital resources.
        If you believe any file, listing, image, or article hosted on our website infringes your
        copyright, please notify our Designated Copyright Agent immediately so we can investigate
        and remove or disable access to the material.
      </p>

      <h2>2. How to Submit a DMCA Takedown Notice</h2>
      <p>
        To file a valid DMCA notice under 17 U.S.C. § 512(c)(3), please send a written communication
        containing all of the following information:
      </p>
      <ul>
        <li>
          A physical or electronic signature of the copyright owner or a person authorized to act on
          their behalf.
        </li>
        <li>
          Identification of the copyrighted work claimed to have been infringed (or a representative
          list if multiple works are covered).
        </li>
        <li>
          Identification of the specific material claimed to be infringing, including the exact URL
          on <strong>{siteConfig.url}</strong> so we can locate it promptly.
        </li>
        <li>
          Your contact information, including your full name, mailing address, telephone number, and
          email address.
        </li>
        <li>
          A statement that you have a good-faith belief that use of the material in the manner
          complained of is not authorized by the copyright owner, its agent, or the law.
        </li>
        <li>
          A statement, made under penalty of perjury, that the information in the notification is
          accurate and that you are the copyright owner or authorized to act on the owner&rsquo;s
          behalf.
        </li>
      </ul>

      <h2>3. Designated Copyright Agent</h2>
      <p>Please send all DMCA notices and intellectual property inquiries to:</p>
      <ul>
        <li>
          <strong>Designated Agent:</strong> Copyright Compliance Team, YarnCraftCo
        </li>
        <li>
          <strong>Email:</strong>{" "}
          <a href="mailto:hello@yarncraftco.com">hello@yarncraftco.com</a> (Subject line:
          &ldquo;DMCA Takedown Notice&rdquo;)
        </li>
        <li>
          <strong>Response Time:</strong> We review and act on complete notices within 24–48
          business hours.
        </li>
      </ul>

      <h2>4. Counter-Notification Procedure</h2>
      <p>
        If you believe that material removed pursuant to a DMCA notice was removed by mistake or
        misidentification, you may submit a written counter-notification to{" "}
        <a href="mailto:hello@yarncraftco.com">hello@yarncraftco.com</a> including your
        signature, identification of the removed material and its prior URL, a statement under penalty
        of perjury of good-faith belief that removal was an error, and your contact details and
        consent to jurisdiction as required by 17 U.S.C. § 512(g).
      </p>

      <h2>5. Repeat Infringers</h2>
      <p>
        YarnCraftCo maintains a strict policy of terminating accounts or permanently removing content
        from any user or contributor determined to be a repeat infringer of third-party intellectual
        property rights.
      </p>
    </LegalPageShell>
  );
}
