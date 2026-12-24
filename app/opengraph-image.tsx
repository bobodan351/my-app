import { ImageResponse } from "next/og";

export const alt =
  "SSBTFF — Nigerian CBT Exam Simulator for JAMB UTME, WAEC, NECO and Post-UTME";

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px",
          color: "white",
          background:
            "linear-gradient(135deg, #1e1b4b 0%, #312e81 55%, #4338ca 100%)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 18,
              background: "#ffffff",
              color: "#3730a3",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 32,
              fontWeight: 700,
            }}
          >
            SS
          </div>
          <div style={{ fontSize: 32, fontWeight: 700 }}>SSBTFF</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 62, fontWeight: 700, lineHeight: 1.1 }}>
            Nigerian CBT Exam Simulator
          </div>
          <div style={{ fontSize: 30, color: "#c7d2fe" }}>
            JAMB UTME · WAEC · NECO · NABTEB · Post-UTME · Nursing
          </div>
        </div>

        <div style={{ fontSize: 24, color: "#a5b4fc" }}>ssbtff.dpdns.org</div>
      </div>
    ),
    {
      ...size,
    },
  );
}
