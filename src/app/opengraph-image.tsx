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
          background: "linear-gradient(135deg, #1F1D1B 0%, #2C2724 58%, #4A2920 100%)",
          color: "#F7F5F2",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div
            style={{
              width: 68,
              height: 68,
              borderRadius: 18,
              background: "linear-gradient(135deg, #C2593F 0%, #8A3724 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              border: "2px dashed rgba(247, 245, 242, 0.45)",
              fontSize: 30,
              fontWeight: 700,
              fontFamily: "Georgia, serif",
              color: "#F7F5F2",
              letterSpacing: "-0.04em",
            }}
          >
            SV
          </div>
          <div
            style={{
              fontSize: 22,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              color: "#E39B84",
              fontWeight: 600,
            }}
          >
            Digital Patterns &amp; Creative Assets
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
          <div style={{ fontSize: 28, color: "#DDD6CE", maxWidth: 920, lineHeight: 1.45 }}>
            {siteConfig.description}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(247, 245, 242, 0.16)",
            paddingTop: 22,
            fontSize: 20,
            color: "#C4B9B0",
          }}
        >
          <span>Instant Download · Secure Checkout</span>
          <span style={{ color: "#E39B84", fontWeight: 600 }}>sewvelvet.com</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
