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
          background: "linear-gradient(135deg, #16221D 0%, #1F332B 58%, #2D4E41 100%)",
          color: "#F6F4EF",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div
            style={{
              width: 68,
              height: 68,
              borderRadius: 18,
              background: "linear-gradient(135deg, #3D6B59 0%, #234337 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              border: "2px dashed rgba(246, 244, 239, 0.45)",
              fontSize: 30,
              fontWeight: 700,
              fontFamily: "Georgia, serif",
              color: "#F6F4EF",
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
              color: "#9CC5B5",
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
            borderTop: "1px solid rgba(246, 244, 239, 0.16)",
            paddingTop: 22,
            fontSize: 20,
            color: "#B4C6BE",
          }}
        >
          <span>Instant Download · Secure Checkout</span>
          <span style={{ color: "#9CC5B5", fontWeight: 600 }}>yarncraftco.com</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
