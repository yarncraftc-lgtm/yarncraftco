import { ImageResponse } from "next/og";

export const size = {
  width: 64,
  height: 64,
};

export const contentType = "image/png";

export default function Icon() {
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
          borderRadius: 17,
          padding: 4,
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            border: "1.5px dashed rgba(247, 245, 242, 0.4)",
            borderRadius: 13,
            color: "#F7F5F2",
            fontSize: 28,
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
