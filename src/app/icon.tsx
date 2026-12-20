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
          background: "linear-gradient(135deg, #3D6B59 0%, #234337 100%)",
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
            border: "1.5px dashed rgba(246, 244, 239, 0.4)",
            borderRadius: 13,
            color: "#F6F4EF",
            fontSize: 28,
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
