import type { CSSProperties } from "react";

/** Small inline icon set (stroke icons, currentColor) for the cluster UI. */
const PATHS: Record<string, string> = {
  car: "M5 13l1.6-4.4A2 2 0 0 1 8.5 7.3h7a2 2 0 0 1 1.9 1.3L19 13M4 13h16a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-1M4 13a1 1 0 0 0-1 1v3a1 1 0 0 0 1 1h1M7 18h10M7.5 15.5h.01M16.5 15.5h.01",
  home: "M3.5 11.5 12 4l8.5 7.5M6 10v9.5h4.2v-5h3.6v5H18V10",
  nav: "M12 3.5 5 20l7-3.4 7 3.4z",
  music: "M9 17.5V6.5l10-2v11M9 17.5a2.5 2.5 0 1 1-2.5-2.5A2.5 2.5 0 0 1 9 17.5zM19 15.5a2.5 2.5 0 1 1-2.5-2.5 2.5 2.5 0 0 1 2.5 2.5z",
  phone: "M6.6 3.5 9 3.2l1.6 4-1.9 1.4a11 11 0 0 0 5.7 5.7l1.4-1.9 4 1.6-.3 2.4a2.4 2.4 0 0 1-2.4 2.1A15.5 15.5 0 0 1 4.5 5.9a2.4 2.4 0 0 1 2.1-2.4z",
  vehicle: "M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z",
  nova: "M12 3l2.1 5.9L20 11l-5.9 2.1L12 19l-2.1-5.9L4 11l5.9-2.1z",
  settings: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM19.4 13.5a7.7 7.7 0 0 0 0-3l1.9-1.5-1.9-3.3-2.3.9a7.6 7.6 0 0 0-2.6-1.5L14.1 2.6h-3.8l-.4 2.5a7.6 7.6 0 0 0-2.6 1.5l-2.3-.9L3.1 9l1.9 1.5a7.7 7.7 0 0 0 0 3L3.1 15l1.9 3.3 2.3-.9a7.6 7.6 0 0 0 2.6 1.5l.4 2.5h3.8l.4-2.5a7.6 7.6 0 0 0 2.6-1.5l2.3.9 1.9-3.3z",
  bluetooth: "M7 7.5l10 9-5 4.2V3.3l5 4.2-10 9",
  wifi: "M3 9a13 13 0 0 1 18 0M6 12.5a8.5 8.5 0 0 1 12 0M9 16a4 4 0 0 1 6 0M12 19.4h.01",
  fuel: "M5 20.5V5.5A1.5 1.5 0 0 1 6.5 4h6A1.5 1.5 0 0 1 14 5.5v15M4 20.5h11M7.5 8h4M14 9.5l2.6 1.8a1.5 1.5 0 0 1 .7 1.3v5a1.4 1.4 0 0 0 2.7 0V9l-2.5-2.5",
  road: "M8.5 21 10.5 3M15.5 21 13.5 3M12 5v3M12 11v3M12 17v3",
  cloud: "M7 18a4 4 0 0 1-.5-7.97A5.5 5.5 0 0 1 17 9a4.5 4.5 0 0 1 0 9z",
  heart: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z",
  prev: "M6 5v14M19 5.5v13L9 12z",
  next: "M18 5v14M5 5.5v13L15 12z",
  pause: "M8 5v14M16 5v14",
  play: "M7 4.5v15l12-7.5z",
  star4: "M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z",
  chevron: "M9 5l7 7-7 7",
  signal: "M5 19v-3M10 19v-6M15 19V9M20 19V4",
};

const FILLED = new Set(["prev", "next", "play", "star4", "nova"]);

export default function Icon({
  name,
  size = 22,
  stroke = 1.8,
  style,
}: {
  name: keyof typeof PATHS | string;
  size?: number;
  stroke?: number;
  style?: CSSProperties;
}) {
  const filled = FILLED.has(name);
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={style}
      aria-hidden
    >
      <path d={PATHS[name] ?? ""} />
    </svg>
  );
}
