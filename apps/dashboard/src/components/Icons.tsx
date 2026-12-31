import type { CSSProperties } from "react";

/** Small inline icon set (stroke icons, currentColor) for the cluster UI. */
const PATHS: Record<string, string> = {
  bluetooth: "M7 7.5l10 9-5 4.2V3.3l5 4.2-10 9",
  prev: "M6 5v14M19 5.5v13L9 12z",
  next: "M18 5v14M5 5.5v13L15 12z",
  pause: "M8 5v14M16 5v14",
  play: "M7 4.5v15l12-7.5z",
  alert: "M12 2.5a1.6 1.6 0 0 1 1.4.8l8.8 15.6a1.6 1.6 0 0 1-1.4 2.4H3.2a1.6 1.6 0 0 1-1.4-2.4l8.8-15.6a1.6 1.6 0 0 1 1.4-.8zM10.9 8.6v6h2.2v-6zM10.9 16.4v2.2h2.2v-2.2z",
  mic: "M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21",
  speaker: "M4 9.5v5h3.5L12.5 19V5L7.5 9.5zM16 9a4.2 4.2 0 0 1 0 6M18.6 6.4a8 8 0 0 1 0 11.2",
  phone: "M6.6 3.5h3l1.5 4-2 1.5a12 12 0 0 0 5.9 5.9l1.5-2 4 1.5v3a2.1 2.1 0 0 1-2.3 2.1A16 16 0 0 1 4.5 5.8a2.1 2.1 0 0 1 2.1-2.3z",
  shift: "M12 4 4.5 12H9v7h6v-7h4.5z",
  erase: "M9 5.5h11.5v13H9L3 12zM12 9.5l5 5M17 9.5l-5 5",
  homeF: "M12 2.8 2.6 11.1a1 1 0 0 0 1.3 1.5l.8-.7V20a1 1 0 0 0 1 1h4.1v-5.6h4.4V21h4.1a1 1 0 0 0 1-1v-8.1l.8.7a1 1 0 0 0 1.3-1.5z",
  navF: "M12 2.2 4.2 21.2 12 17l7.8 4.2z",
  musicF: "M20.5 2.8v12.9a3.2 3.2 0 1 1-2.2-3V7.5L10 9.1v8.6a3.2 3.2 0 1 1-2.2-3V5.6z",
  gearF: "M10.3 2h3.4l.5 2.7a7.8 7.8 0 0 1 2.1 1.2l2.6-1 1.7 3-2.1 1.8a7.9 7.9 0 0 1 0 2.5l2.1 1.8-1.7 3-2.6-1a7.8 7.8 0 0 1-2.1 1.2l-.5 2.8h-3.4l-.5-2.8a7.8 7.8 0 0 1-2.1-1.2l-2.6 1-1.7-3 2.1-1.8a7.9 7.9 0 0 1 0-2.5L3.4 7.9l1.7-3 2.6 1a7.8 7.8 0 0 1 2.1-1.2zM12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z",
};

const FILLED = new Set(["alert", "prev", "next", "play", "homeF", "navF", "musicF", "gearF"]);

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
      fillRule="evenodd"
      stroke={filled && (name.endsWith("F") || name === "alert") ? "none" : "currentColor"}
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
