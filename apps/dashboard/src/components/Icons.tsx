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
  mic: "M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21",
  // filled rail icons
  homeF: "M12 2.8 2.6 11.1a1 1 0 0 0 1.3 1.5l.8-.7V20a1 1 0 0 0 1 1h4.1v-5.6h4.4V21h4.1a1 1 0 0 0 1-1v-8.1l.8.7a1 1 0 0 0 1.3-1.5z",
  navF: "M12 2.2 4.2 21.2 12 17l7.8 4.2z",
  musicF: "M20.5 2.8v12.9a3.2 3.2 0 1 1-2.2-3V7.5L10 9.1v8.6a3.2 3.2 0 1 1-2.2-3V5.6z",
  phoneF: "M6.6 2.8 9.4 2.5l1.9 4.6-2.2 1.6a11.6 11.6 0 0 0 6.2 6.2l1.6-2.2 4.6 1.9-.3 2.8a2.6 2.6 0 0 1-2.6 2.3A16.6 16.6 0 0 1 4.3 5.4a2.6 2.6 0 0 1 2.3-2.6z",
  appsF: "M5 3.5h4.5A1.5 1.5 0 0 1 11 5v4.5A1.5 1.5 0 0 1 9.5 11H5a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 5 3.5zM14.5 3.5H19A1.5 1.5 0 0 1 20.5 5v4.5A1.5 1.5 0 0 1 19 11h-4.5A1.5 1.5 0 0 1 13 9.5V5a1.5 1.5 0 0 1 1.5-1.5zM5 13h4.5a1.5 1.5 0 0 1 1.5 1.5V19a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19v-4.5A1.5 1.5 0 0 1 5 13zM14.5 13H19a1.5 1.5 0 0 1 1.5 1.5V19a1.5 1.5 0 0 1-1.5 1.5h-4.5A1.5 1.5 0 0 1 13 19v-4.5a1.5 1.5 0 0 1 1.5-1.5z",
  gearF: "M10.3 2h3.4l.5 2.7a7.8 7.8 0 0 1 2.1 1.2l2.6-1 1.7 3-2.1 1.8a7.9 7.9 0 0 1 0 2.5l2.1 1.8-1.7 3-2.6-1a7.8 7.8 0 0 1-2.1 1.2l-.5 2.8h-3.4l-.5-2.8a7.8 7.8 0 0 1-2.1-1.2l-2.6 1-1.7-3 2.1-1.8a7.9 7.9 0 0 1 0-2.5L3.4 7.9l1.7-3 2.6 1a7.8 7.8 0 0 1 2.1-1.2zM12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z",
  carF: "M6.4 5.5h11.2a2 2 0 0 1 1.9 1.4l1.4 4.3a2 2 0 0 1 1.1 1.8v4a1 1 0 0 1-1 1H20v1.5a1 1 0 0 1-1 1h-1.5a1 1 0 0 1-1-1V18h-9v1.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V18h-1a1 1 0 0 1-1-1v-4a2 2 0 0 1 1.1-1.8l1.4-4.3a2 2 0 0 1 1.9-1.4zM6.6 7.5 5.5 11h13l-1.1-3.5zM6.5 13.2a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zM17.5 13.2a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6z",
};

const FILLED = new Set(["prev", "next", "play", "star4", "nova", "homeF", "navF", "musicF", "phoneF", "appsF", "gearF", "carF"]);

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
      stroke={filled && name.endsWith("F") ? "none" : "currentColor"}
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

/** Colour illustration icons for the bottom info cards. */
export function FuelArt({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden>
      <defs>
        <linearGradient id="fa-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8ff0ff" /><stop offset="1" stopColor="#19a7e0" />
        </linearGradient>
      </defs>
      <path d="M8 6a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3v29H8z" fill="url(#fa-g)" />
      <rect x="11.5" y="7" width="10" height="8" rx="1.5" fill="#06233a" opacity="0.75" />
      <rect x="5" y="34" width="23" height="3" rx="1.5" fill="url(#fa-g)" />
      <path d="M25 14l4.5 3.2a2 2 0 0 1 .8 1.6V29a2 2 0 0 0 4 0V12l-4-4" fill="none" stroke="url(#fa-g)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
export function RoadArt({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden>
      <defs>
        <linearGradient id="ra-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9fb6ff" /><stop offset="1" stopColor="#4f6dff" />
        </linearGradient>
      </defs>
      <path d="M15 4h2.5L12 36H4z" fill="url(#ra-g)" />
      <path d="M22.5 4H25l11 32h-8z" fill="url(#ra-g)" />
      <path d="M19.4 6h1.2l.4 6h-2zM19 16h2l.6 8h-3.2zM18.6 28h2.8l.6 8h-4z" fill="#e8eeff" />
    </svg>
  );
}
export function WeatherArt({ size = 44 }: { size?: number }) {
  return (
    <svg viewBox="0 0 44 44" width={size} height={size} aria-hidden>
      <defs>
        <radialGradient id="wa-s" cx="40%" cy="40%" r="60%">
          <stop offset="0" stopColor="#ffe17a" /><stop offset="1" stopColor="#ffb31f" />
        </radialGradient>
        <linearGradient id="wa-c" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#c9d6f2" />
        </linearGradient>
      </defs>
      <g stroke="#ffc23d" strokeWidth="2.2" strokeLinecap="round">
        <path d="M16 3v4M5.5 8.5l2.8 2.8M2 19h4M26.5 8.5l-2.8 2.8" />
      </g>
      <circle cx="16" cy="19" r="8" fill="url(#wa-s)" />
      <path d="M14 38a7 7 0 0 1-.6-14 9 9 0 0 1 17.2-1.8A7.9 7.9 0 1 1 32 38z" fill="url(#wa-c)" />
    </svg>
  );
}
