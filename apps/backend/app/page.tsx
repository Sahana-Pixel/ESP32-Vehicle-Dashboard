import Link from "next/link";

const CARDS: [string, string, string][] = [
  ["/guide", "🧭 Physical step-by-step guide", "From laptop simulation to a booting Pi cluster, touchscreen, speaker, ESP32 and phone — in order, with the reason for each step and a tickable checklist. Start here."],
  ["/commands", "⌨️ Every command", "Copy-paste terminal commands for laptop, Pi, ESP32 and Vercel — each with a plain-English note on what it does and why."],
  ["/hardware", "🔩 Hardware explained", "Pi 4, the Waveshare 800×480 XPT2046 touch display, ESP32, OLED, sensors, BT speaker, mic and phone — what each part does, how it connects, and what is still untested."],
  ["/glossary", "📖 Glossary & full forms", "BLE, GATT, A2DP, ADC, SPI, I2C, ECU, Kiosk… every technical term in this project in simple words, plus why it matters."],
  ["/ble", "📡 BLE protocol", "The exact services, characteristics and UUIDs the ESP32, Pi and phone share — the contract every side implements."],
  ["/troubleshooting", "🛠 Troubleshooting FAQ", "Display-but-no-touch, undervoltage reboots, silent speaker, garbage serial logs, missing Groq answers — causes and fixes."],
];

export default function Home() {
  return (
    <main className="page">
      <h1>Smart Automotive Cluster — Team Docs</h1>
      <p className="lede">
        This one Next.js deployment is both the project <strong>backend API</strong> and the{" "}
        <strong>team documentation website</strong> for the AI-powered instrument cluster &amp;
        infotainment system (Visteon student project). New to the project? Read the{" "}
        <Link href="/guide">Physical Guide</Link> top to bottom — it is the order we actually
        build and test everything in. Need a command? See <Link href="/commands">Commands</Link>.
        Confused by a term? <Link href="/glossary">Glossary</Link>.
      </p>

      <div className="panel">
        <h3 style={{ marginTop: 0 }}>The system in one picture</h3>
        <div className="flow">
          <span className="node">ESP32 sensors (future)</span><span className="arrow">—BLE→</span>
          <span className="node">Raspberry Pi 4 · cluster UI · A2DP audio</span><span className="arrow">—BLE→</span>
          <span className="node">Android phone (navigation)</span>
        </div>
        <div className="flow">
          <span className="node">Browser simulator (today)</span><span className="arrow">—same data shapes→</span>
          <span className="node">Dashboard (800×480 kiosk)</span><span className="arrow">—REST→</span>
          <span className="node">This backend · Groq assistant</span>
        </div>
        <p className="muted" style={{ marginBottom: 0 }}>
          Honest status: the Pi display boots; simulation mode works end-to-end in the browser.
          Touchscreen, BT-speaker audio, real ESP32 sensors/BLE and phone BLE still need physical
          verification — the guide tells you exactly how, step by step.
        </p>
      </div>

      <div className="card-grid">
        {CARDS.map(([href, title, body]) => (
          <Link key={href} href={href} className="card">
            <h3>{title}</h3>
            <p>{body}</p>
          </Link>
        ))}
      </div>

      <h2>API endpoints (this backend)</h2>
      <table className="data">
        <thead><tr><th>Endpoint</th><th>What it does</th></tr></thead>
        <tbody>
          <tr><td><code>GET /api/health</code></td><td>Alive check + whether the Groq key is configured.</td></tr>
          <tr><td><code>GET /api/vehicle</code> · <code>POST /api/vehicle</code></td><td>Read the last vehicle snapshot, or push one from the dashboard/simulator.</td></tr>
          <tr><td><code>GET /api/navigation</code> · <code>POST /api/navigation</code></td><td>Current turn-by-turn instruction (phone pushes; cluster displays).</td></tr>
          <tr><td><code>POST /api/infotainment/control</code></td><td>Play/pause/next/volume control relay. Audio itself plays on the Pi via A2DP.</td></tr>
          <tr><td><code>POST /api/assistant/chat</code></td><td>NAVIX: local vehicle intents first, Groq (server-side key) for general questions, honest offline fallback.</td></tr>
        </tbody>
      </table>

      <h2>Where things live in the repo</h2>
      <table className="data">
        <thead><tr><th>Path</th><th>What it is</th></tr></thead>
        <tbody>
          <tr><td><code>apps/dashboard</code></td><td>Cluster UI (Vite + React) — the 800×480 kiosk app.</td></tr>
          <tr><td><code>apps/backend</code></td><td>This Next.js app: API + docs site. Deploy target: Vercel (root = apps/backend) or Pi-local.</td></tr>
          <tr><td><code>apps/simulator</code></td><td>Browser control panel that drives the dashboard without hardware.</td></tr>
          <tr><td><code>apps/mobile</code></td><td>Expo Android companion app (separate npm install; dev-build for BLE).</td></tr>
          <tr><td><code>packages/*</code></td><td>shared types · ble-protocol · vehicle-core · navigation · ai-assistant.</td></tr>
          <tr><td><code>embedded/esp32</code></td><td>Modular ESP32 firmware. Root <code>vehicle_dashboard.ino</code> is the preserved legacy sketch.</td></tr>
          <tr><td><code>docs/</code></td><td>Markdown mirror of this site + long setup guides (Pi, ESP32, simulation, architecture, testing).</td></tr>
        </tbody>
      </table>
    </main>
  );
}
