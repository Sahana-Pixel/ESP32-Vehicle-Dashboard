import { useEffect, useMemo, useRef } from "react";

export type SceneMode = "landscape" | "plain" | "image";

/**
 * Full-screen background behind the whole cluster.
 *  - landscape: layered night scene (sky, planet, far/near mountains, trees,
 *    reflective lake). Each layer sits at a different depth and drifts /
 *    follows the pointer by a different amount, giving a 3D parallax feel.
 *  - image: the user's own picture with the same gentle parallax.
 *  - plain: theme-coloured gradient only.
 * Static SVG + CSS transforms only, so it is cheap on the Raspberry Pi.
 */
export default function NightScene({ mode, imageUrl, dim }: { mode: SceneMode; imageUrl: string | null; dim: boolean }) {
  const rootRef = useRef<HTMLDivElement>(null);

  // Pointer parallax: write CSS vars directly, no React re-render.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width - 0.5) * 2;
      const y = ((e.clientY - r.top) / r.height - 0.5) * 2;
      el.style.setProperty("--px", x.toFixed(3));
      el.style.setProperty("--py", y.toFixed(3));
    };
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  const stars = useMemo(() => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    return Array.from({ length: 70 }, () => ({ x: rnd() * 800, y: rnd() * 250, r: rnd() < 0.15 ? 1.4 : 0.7, d: rnd() * 4 }));
  }, []);

  const trees = useMemo(() => {
    const out: string[] = [];
    let seed = 3;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    const row = (from: number, to: number) => {
      for (let x = from; x < to; x += 5 + rnd() * 7) {
        const h = 7 + rnd() * 16;
        const w = 5 + rnd() * 4;
        out.push(`M${x.toFixed(1)} 301 L${(x + w / 2).toFixed(1)} ${(301 - h).toFixed(1)} L${(x + w).toFixed(1)} 301 Z`);
      }
    };
    row(0, 230);
    row(585, 800);
    return out.join(" ");
  }, []);

  const far = "M0 301 L50 268 L105 280 L170 236 L238 270 L312 222 L380 258 L452 230 L520 262 L596 214 L668 254 L742 234 L800 252 L800 301 Z";
  const mid = "M0 301 L35 282 L92 290 L150 262 L222 294 L282 276 L338 301 Z M470 301 L530 280 L592 290 L652 256 L716 284 L770 270 L800 278 L800 301 Z";

  return (
    <div ref={rootRef} className={`scene scene-${mode} ${dim ? "dim" : ""}`} aria-hidden>
      {mode === "landscape" && (
        <>
          {/* depth 0: sky, stars, planet */}
          <div className="layer" style={{ ["--depth" as string]: 4 }}>
            <svg viewBox="0 0 800 480" preserveAspectRatio="xMidYMid slice">
              <defs>
                <linearGradient id="ns-sky" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#01020a" />
                  <stop offset="0.55" stopColor="#070c33" />
                  <stop offset="0.66" stopColor="#1a1660" />
                </linearGradient>
                <radialGradient id="ns-planet" cx="35%" cy="40%" r="70%">
                  <stop offset="0" stopColor="#0b1440" />
                  <stop offset="1" stopColor="#03051a" />
                </radialGradient>
                <linearGradient id="ns-rim" x1="0" y1="0" x2="1" y2="0.6">
                  <stop offset="0" style={{ stopColor: "var(--amber)" }} stopOpacity="1" />
                  <stop offset="0.45" style={{ stopColor: "var(--violet)" }} stopOpacity="0.6" />
                  <stop offset="0.8" style={{ stopColor: "var(--violet)" }} stopOpacity="0" />
                </linearGradient>
                <filter id="ns-blur8" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="8" /></filter>
                <filter id="ns-blur20" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="20" /></filter>
              </defs>
              <rect width="800" height="480" fill="url(#ns-sky)" />
              {stars.map((s, i) => (
                <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#d6e4ff" className="star" style={{ animationDelay: `${s.d}s` }} />
              ))}
              <circle cx="700" cy="250" r="205" fill="url(#ns-planet)" />
              <circle cx="700" cy="250" r="205" fill="none" stroke="url(#ns-rim)" strokeWidth="14" filter="url(#ns-blur8)" opacity="0.8" />
              <circle cx="700" cy="250" r="205" fill="none" stroke="url(#ns-rim)" strokeWidth="2.2" />
              <ellipse cx="400" cy="300" rx="430" ry="46" style={{ fill: "var(--violet)" }} opacity="0.45" filter="url(#ns-blur20)" />
            </svg>
          </div>
          {/* depth 1: far mountains (hazy) */}
          <div className="layer" style={{ ["--depth" as string]: 8 }}>
            <svg viewBox="0 0 800 480" preserveAspectRatio="xMidYMid slice">
              <defs>
                <linearGradient id="ns-far" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#2b3d93" />
                  <stop offset="1" stopColor="#141c58" />
                </linearGradient>
              </defs>
              <path d={far} fill="url(#ns-far)" opacity="0.85" />
              <path d={far} fill="none" stroke="#7fa4ff" strokeOpacity="0.18" strokeWidth="1" />
            </svg>
          </div>
          {/* depth 2: near hills + trees */}
          <div className="layer" style={{ ["--depth" as string]: 14 }}>
            <svg viewBox="0 0 800 480" preserveAspectRatio="xMidYMid slice">
              <path d={mid} fill="#080c2c" />
              <path d={trees} fill="#04061a" />
              {[[262, 298], [300, 299], [520, 298], [548, 299], [410, 300]].map(([x, y], i) => (
                <circle key={i} cx={x} cy={y} r="1.3" fill="#ffd9a0" opacity="0.9" />
              ))}
            </svg>
          </div>
          {/* depth 3: lake with reflections and light trails */}
          <div className="layer" style={{ ["--depth" as string]: 22 }}>
            <svg viewBox="0 0 800 480" preserveAspectRatio="xMidYMid slice">
              <defs>
                <linearGradient id="ns-lake" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#0d1450" />
                  <stop offset="0.3" stopColor="#070b2e" />
                  <stop offset="1" stopColor="#02030d" />
                </linearGradient>
                <filter id="ns-blur3"><feGaussianBlur stdDeviation="3" /></filter>
                <filter id="ns-blur6" x="-10%" y="-200%" width="120%" height="500%"><feGaussianBlur stdDeviation="5" /></filter>
              </defs>
              <rect y="300" width="800" height="180" fill="url(#ns-lake)" />
              <g transform="translate(0 602) scale(1 -1)" opacity="0.32" filter="url(#ns-blur3)">
                <path d={far} fill="#2b3d93" />
                <path d={mid} fill="#080c2c" />
              </g>
              <rect y="300" width="800" height="1.2" fill="#9fc0ff" opacity="0.5" />
              {/* glowing shoreline trails */}
              <path d="M-10 356 C 110 344, 210 318, 330 305" fill="none" style={{ stroke: "var(--amber)" }} strokeWidth="6" filter="url(#ns-blur6)" opacity="0.9" />
              <path d="M-10 356 C 110 344, 210 318, 330 305" fill="none" style={{ stroke: "var(--amber)" }} strokeWidth="1.6" />
              <path d="M810 340 C 700 330, 610 314, 500 305" fill="none" style={{ stroke: "var(--violet)" }} strokeWidth="6" filter="url(#ns-blur6)" opacity="0.8" />
              <path d="M810 340 C 700 330, 610 314, 500 305" fill="none" style={{ stroke: "var(--violet)" }} strokeWidth="1.4" />
              {/* wet sheen */}
              <ellipse cx="420" cy="395" rx="230" ry="34" style={{ fill: "var(--amber)" }} opacity="0.1" filter="url(#ns-blur20)" />
              {[318, 334, 356, 384].map((y, i) => (
                <rect key={y} x={120 + i * 30} y={y} width={560 - i * 60} height="1" fill="#9fc0ff" opacity={0.08 - i * 0.015} />
              ))}
            </svg>
          </div>
        </>
      )}
      {mode === "image" && imageUrl && (
        <div className="layer" style={{ ["--depth" as string]: 10 }}>
          <div className="scene-img" style={{ backgroundImage: `url("${imageUrl}")` }} />
        </div>
      )}
      <div className="scene-shade" />
    </div>
  );
}
