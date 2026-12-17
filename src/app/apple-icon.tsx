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
          background: "linear-gradient(135deg, #C2593F 0%, #8A3724 100%)",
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
            border: "3px dashed rgba(247, 245, 242, 0.38)",
            borderRadius: 32,
            color: "#F7F5F2",
            fontSize: 78,
            fontWeight: 700,
            fontFamily: "Georgia, serif",
            letterSpacing: "-0.05em",
          }}
        >
          SV
        </div>
      </div>
    ),
    { ...size },
  );
}
