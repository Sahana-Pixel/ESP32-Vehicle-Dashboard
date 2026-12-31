import { FUEL_LOW, BATTERY_LOW, fuelLeft, type CarInputs } from "@cluster/shared";

/** Fuel and battery from the Arduino on USB. A missing reading says so and is never filled in. */
export function Gauges({ inputs }: { inputs: CarInputs | undefined }) {
  const fuel = inputs?.fuel ?? null;
  const battery = inputs?.battery ?? null;
  // A 12 V battery is useful between about 10 and 15 V, so the bar covers that range.
  const rows = [
    { name: "Fuel", extra: ` ${fuel}%`, value: fuel, text: `~${fuelLeft(fuel ?? 0).km} km`, fill: fuel ?? 0, low: fuel !== null && fuel <= FUEL_LOW },
    { name: "Battery", extra: "", value: battery, text: `${battery?.toFixed(1)} V`, fill: (((battery ?? 10) - 10) / 5) * 100, low: battery !== null && battery < BATTERY_LOW },
  ];
  return (
    <dl className="gauges">
      {rows.map((r) => (
        <div key={r.name} className={r.value === null ? "none" : r.low ? "low" : ""}>
          <dt>{r.low ? `${r.name} low` : r.name}{r.value === null ? "" : r.extra}</dt>
          <dd>{r.value === null ? "Not connected" : r.text}</dd>
          {r.value !== null && <i><b style={{ transform: `scaleX(${Math.min(1, Math.max(0, r.fill / 100))})` }} /></i>}
        </div>
      ))}
    </dl>
  );
}
