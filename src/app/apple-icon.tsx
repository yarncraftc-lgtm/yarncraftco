import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #D44D7A 0%, #8C2449 100%)",
          borderRadius: 42,
          padding: 12,
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            border: "3px dashed rgba(253, 249, 250, 0.38)",
            borderRadius: 32,
            color: "#FDF9FA",
            fontSize: 78,
            fontWeight: 700,
            fontFamily: "Georgia, serif",
            letterSpacing: "-0.05em",
          }}
        >
          YC
        </div>
      </div>
    ),
    { ...size },
  );
}
