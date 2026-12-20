import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { LegalPageShell } from "@/components/storefront/legal-page-shell";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Disclaimer",
  description:
    "General information, advertising, and external links disclaimer for YarnCraftCo.",
  alternates: { canonical: "/disclaimer" },
  openGraph: {
    title: `Disclaimer | ${siteConfig.name}`,
    description:
      "General information, advertising, and external links disclaimer for YarnCraftCo.",
    url: `${siteConfig.url}/disclaimer`,
  },
};

export default function DisclaimerPage() {
  return (
    <LegalPageShell
      title="Disclaimer"
      subtitle="General information, creative results, and advertising disclosures."
      lastUpdated="December 2026"
    >
      <p>
        The information, tutorials, blog articles, and digital products provided on{" "}
        <strong>YarnCraftCo</strong> (https://www.yarncraftco.com) are published in good faith for
        general informational and creative purposes.
      </p>

      <h2>1. Craft &amp; Creative Results</h2>
      <p>
        Finished craft projects (such as crochet plushies or amigurumi made from our PDF patterns)
        may vary depending on yarn weight, hook size, stitch tension, and individual skill level.
        YarnCraftCo cannot guarantee identical finished results.
      </p>

      <h2>2. Advertising &amp; Sponsored Content</h2>
      <p>
        This website may display third-party advertisements (including Google AdSense) to help
        support our free tutorials and blog content. Advertisements are clearly distinguished from
        editorial content, and YarnCraftCo does not directly endorse every third-party product or
        service advertised.
      </p>

      <h2>3. External Links</h2>
      <p>
        Our blog articles and product descriptions may contain links to external websites for
        additional resources or supplies. While we strive to link only to useful and ethical
        websites, we have no control over the content or privacy practices of third-party sites.
      </p>

      <h2>4. Contact</h2>
      <p>
        If you have any questions about this Disclaimer, please contact us at{" "}
        <a href="mailto:hello@yarncraftco.com">hello@yarncraftco.com</a>.
      </p>
    </LegalPageShell>
  );
}
