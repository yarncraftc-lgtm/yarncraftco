import { ImageResponse } from "next/og";
import { siteConfig } from "@/config/site";

export const alt = siteConfig.name;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "68px 72px",
          background: "linear-gradient(135deg, #24131B 0%, #3A1C2A 58%, #5E2640 100%)",
          color: "#FDF9FA",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div
            style={{
              width: 68,
              height: 68,
              borderRadius: 18,
              background: "linear-gradient(135deg, #D44D7A 0%, #8C2449 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              border: "2px dashed rgba(253, 249, 250, 0.45)",
              fontSize: 30,
              fontWeight: 700,
              fontFamily: "Georgia, serif",
              color: "#FDF9FA",
              letterSpacing: "-0.04em",
            }}
          >
            YC
          </div>
          <div
            style={{
              fontSize: 22,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              color: "#F5A9C3",
              fontWeight: 600,
            }}
          >
            Crochet Patterns &amp; Yarn Craft Guides
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              fontSize: 72,
              fontWeight: 700,
              lineHeight: 1.1,
              marginBottom: 22,
              fontFamily: "Georgia, serif",
            }}
          >
            {siteConfig.name}
          </div>
          <div style={{ fontSize: 28, color: "#D4DFDA", maxWidth: 920, lineHeight: 1.45 }}>
            {siteConfig.description}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(253, 249, 250, 0.16)",
            paddingTop: 22,
            fontSize: 20,
            color: "#B4C6BE",
          }}
        >
          <span>Instant Download · Secure Checkout</span>
          <span style={{ color: "#F5A9C3", fontWeight: 600 }}>yarncraftco.com</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
