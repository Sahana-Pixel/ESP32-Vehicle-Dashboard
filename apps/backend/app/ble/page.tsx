import { BLE_UUIDS, PROTOCOL_VERSION } from "@cluster/ble-protocol";

export const metadata = { title: "BLE protocol · Smart Cluster Docs" };

const ROWS: [string, string, string, string][] = [
  ["Vehicle Information Service", BLE_UUIDS.services.vehicle, "VehicleState characteristic", `${BLE_UUIDS.characteristics.vehicleState} · READ | NOTIFY — JSON snapshot ~1 Hz`],
  ["↳ Device status", BLE_UUIDS.services.vehicle, "DeviceStatus characteristic", `${BLE_UUIDS.characteristics.deviceStatus} · READ — "ok" | "sensor-fault"`],
  ["Navigation Service", BLE_UUIDS.services.navigation, "NavigationState characteristic", `${BLE_UUIDS.characteristics.navigationState} · NOTIFY — JSON instruction/distance/ETA`],
  ["↳ Commands", BLE_UUIDS.services.navigation, "Command characteristic", `${BLE_UUIDS.characteristics.command} · WRITE — JSON ClusterCommand from phone/simulator`],
  ["Infotainment Service", BLE_UUIDS.services.infotainment, "Infotainment characteristic", `${BLE_UUIDS.characteristics.infotainment} · READ | WRITE — state / play-pause-next commands`],
  ["AI Assistant Service", BLE_UUIDS.services.assistant, "Assistant characteristic", `${BLE_UUIDS.characteristics.assistant} · WRITE {text} utterances | READ status`],
];

export default function BlePage() {
  return (
    <main className="page">
      <h1>BLE GATT protocol (v{PROTOCOL_VERSION})</h1>
      <p className="lede">
        Bluetooth Low Energy is mandatory in this project, so the radio contract is defined once
        (<code>packages/ble-protocol</code>) and shared by the ESP32 firmware, Raspberry Pi
        dashboard and Android app. <strong>BLE carries only small JSON events</strong> — vehicle
        state, navigation instructions, media controls, assistant events. Music audio itself is
        Bluetooth Classic A2DP from the Pi to the speaker and never crosses BLE.
      </p>

      <h2>Services &amp; characteristics</h2>
      <table className="data">
        <thead><tr><th>Service</th><th>Service UUID</th><th>Characteristic</th><th>UUID · access · payload</th></tr></thead>
        <tbody>
          {ROWS.map(([s, su, c, cu]) => (
            <tr key={c}><td>{s}</td><td><code>{su}</code></td><td>{c}</td><td><code>{cu}</code></td></tr>
          ))}
        </tbody>
      </table>

      <h2>Payloads</h2>
      <div className="panel">
        <p><strong>VehicleState (notify):</strong> JSON with <code>v</code> (protocol version), speedKmh, fuelPercent, batteryPercent, batteryVoltage, odometerKm, gear, ignitionOn, bleConnected, warnings[], dataSource, updatedAt. Null fuel/battery means &quot;unavailable&quot; — receivers must display that honestly, never substitute a guess.</p>
        <p><strong>NavigationState (notify):</strong> current instruction, maneuver, road, distance to next turn (m), ETA (min), destination, remaining distance, dataSource.</p>
        <p><strong>ClusterCommand (write):</strong> <code>{`{type:"infotainment",command}`}</code>, <code>{`{type:"navigation",instruction,…}`}</code>, or <code>{`{type:"assistant-wake"}`}</code>.</p>
      </div>

      <h2>Connection lifecycle &amp; errors</h2>
      <ul className="tight">
        <li>ESP32 advertises as <strong>{BLE_UUIDS.deviceName}</strong>; phone/Pi scan, connect, subscribe (CCCD) to vehicle + navigation notifications.</li>
        <li>On disconnect the cluster keeps last state but flags <code>ble-disconnected</code> and shows the BLE pill offline; auto-reconnect with backoff is the central&apos;s job.</li>
        <li>Malformed or wrong-version packets are dropped by the decoders (<code>decodeVehicleState</code> returns null) — never crash the UI on a stray byte.</li>
        <li>Until a transport lands on a device, the browser <code>MockBleTransport</code> exercises the identical encode/decode path in tests and simulation.</li>
      </ul>

      <h2>BLE + Bluetooth audio coexistence</h2>
      <p className="lede">
        The Pi&apos;s single radio time-shares BLE data and Classic A2DP audio. Our BLE traffic is a
        few hundred bytes per second, so coexistence is normally fine — but it must be{" "}
        <em>tested</em>, not assumed (Guide step 6). Documented fallback: a second USB Bluetooth
        dongle dedicated to A2DP. See <code>docs/ble-protocol.md</code> for the long-form version.
      </p>
    </main>
  );
}
