import { useLayoutEffect, useRef, type ReactNode } from "react";

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** One block that glides to the chosen item, stretching on the way like a drop of liquid. */
export function Glide({ index, step, axis, className }: { index: number; step: number; axis: "X" | "Y"; className: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef(index);
  useLayoutEffect(() => {
    const el = ref.current;
    const from = last.current;
    last.current = index;
    if (!el || from === index || still()) return;
    const at = (i: number, stretch = 1) => ({ transform: `translate${axis}(${i * step}px) scale${axis}(${stretch})` });
    const far = Math.min(3, Math.abs(index - from));
    el.animate(
      [at(from), { ...at((from + index) / 2, 1 + 0.35 * far), offset: 0.4 }, { ...at(index, 0.94), offset: 0.75 }, at(index)],
      { duration: 320, easing: "cubic-bezier(0.3, 0, 0.2, 1)" },
    );
  }, [index, step, axis]);
  return <div ref={ref} className={className} style={{ transform: `translate${axis}(${index * step}px)` }} />;
}

export function Segmented<T extends string>({ label, value, options, width, onChange }: {
  label: string; value: T; options: [T, string][]; width: number; onChange: (v: T) => void;
}) {
  const step = width / options.length;
  return (
    <div className="segmented" role="radiogroup" aria-label={label} style={{ width }}>
      <div className="segmented-track" style={{ width: step }}>
        <Glide index={options.findIndex(([v]) => v === value)} step={step} axis="X" className="segmented-pill" />
      </div>
      {options.map(([v, text]) => (
        <button key={v} role="radio" aria-checked={v === value} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <button className="switch" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}>
      <span>{children}</span>
      <i><b /></i>
    </button>
  );
}
