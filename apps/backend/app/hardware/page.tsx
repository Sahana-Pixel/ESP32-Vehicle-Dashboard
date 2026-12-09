import { HARDWARE } from "@/lib/docs-data";

export const metadata = { title: "Hardware explained · Smart Cluster Docs" };

export default function HardwarePage() {
  return (
    <main className="page">
      <h1>Hardware, part by part</h1>
      <p className="lede">
        What each physical component is, what job it does in the system, how it connects, and —
        honestly — what has actually been proven on the bench so far versus what still needs the
        physical verification steps in the <a href="/guide">Guide</a>.
      </p>
      {HARDWARE.map((h) => (
        <article key={h.name} className="panel">
          <h2 style={{ marginTop: 0 }}>{h.name}</h2>
          <p><strong>Role:</strong> {h.role}</p>
          <ul className="tight">
            {h.details.map((d) => <li key={d}>{d}</li>)}
          </ul>
          <span className="status-tag">Status: {h.status}</span>
        </article>
      ))}
      <div className="panel">
        <h3 style={{ marginTop: 0 }}>⚠ Wiring safety — read before connecting anything</h3>
        <ul className="tight">
          <li>Never connect a vehicle 12 V rail directly to Raspberry Pi or ESP32 pins. ESP32 ADCs tolerate ≈0–3.3 V; Pi GPIO is 3.3 V logic. Use a properly calculated voltage divider.</li>
          <li>Power the Pi from a genuine 5 V / 3 A supply. Undervoltage = random reboots + display glitches that look like software bugs.</li>
          <li>Disconnect power before reseating the display&apos;s 2×20 GPIO header; a one-pin offset can feed 5 V into signal pins.</li>
          <li>This is a bench prototype, not a road-legal installation. No airbag/brake/safety-circuit connections.</li>
        </ul>
      </div>
    </main>
  );
}
