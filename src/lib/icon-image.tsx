import { ImageResponse } from "next/og";

/** Ícone do app: quadrado azul-escuro com três barras crescentes. */
export function appIcon(size: number) {
  const bar = (h: number) => (
    <div style={{ width: size * 0.13, height: size * h, background: "#ffffff", borderRadius: size * 0.03 }} />
  );
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          background: "#13265c",
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "center",
          gap: size * 0.07,
          paddingBottom: size * 0.27,
        }}
      >
        {bar(0.2)}
        {bar(0.32)}
        {bar(0.46)}
      </div>
    ),
    { width: size, height: size },
  );
}
