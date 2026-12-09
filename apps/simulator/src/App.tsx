import { useEffect, useRef, useState } from "react";

interface SimState {
  speedTargetKmh: number;
  fuelPercent: number;
  batteryPercent: number;
  ignitionOn: boolean;
  sensorFailure: boolean;
  bleDisconnected: boolean;
}

/**
 * Hardware-free control panel. Every change is broadcast on the
 * `vehicle-sim` BroadcastChannel; open the dashboard (port 5173) in another
 * tab/window and it consumes these values through the same interfaces real
 * ESP32/BLE data will use.
 */
export default function SimulatorApp() {
  const [state, setState] = useState<SimState>({
    speedTargetKmh: 42,
    fuelPercent: 68,
    batteryPercent: 82,
    ignitionOn: true,
    sensorFailure: false,
    bleDisconnected: false,
  });
  const [navSignal, setNavSignal] = useState(0);
  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    if (typeof BroadcastChannel !== "undefined") {
      channelRef.current = new BroadcastChannel("vehicle-sim");
    }
    return () => channelRef.current?.close();
  }, []);

  useEffect(() => {
    channelRef.current?.postMessage(state);
  }, [state]);

  const patch = (p: Partial<SimState>) => setState((s) => ({ ...s, ...p }));
  const signalNav = (kind: "advanceNavigation" | "resetNavigation") => {
    channelRef.current?.postMessage({ [kind]: true });
    setNavSignal((n) => n + 1);
  };

  return (
    <div className="simwrap">
      <header>
        <h1>Simulator Control</h1>
        <p>
          Drives the dashboard at <code>http://localhost:5173</code> via BroadcastChannel{" "}
          <code>vehicle-sim</code>. Same data shapes as real hardware — no second code path.
        </p>
      </header>

      <section className="card">
        <h2>Vehicle inputs</h2>
        <label>
          Target speed: <strong>{state.speedTargetKmh} km/h</strong>
          <input type="range" min={0} max={180} value={state.speedTargetKmh}
            onChange={(e) => patch({ speedTargetKmh: Number(e.target.value) })} />
        </label>
        <label>
          Fuel level: <strong>{state.fuelPercent}%</strong>
          <input type="range" min={0} max={100} value={state.fuelPercent}
            onChange={(e) => patch({ fuelPercent: Number(e.target.value) })} />
        </label>
        <label>
          Battery level: <strong>{state.batteryPercent}%</strong>
          <input type="range" min={0} max={100} value={state.batteryPercent}
            onChange={(e) => patch({ batteryPercent: Number(e.target.value) })} />
        </label>
        <div className="btnrow">
          <button onClick={() => patch({ speedTargetKmh: 0 })}>Stop</button>
          <button onClick={() => patch({ speedTargetKmh: 42 })}>Cruise 42</button>
          <button onClick={() => patch({ speedTargetKmh: 90 })}>Fast 90</button>
          <button onClick={() => patch({ speedTargetKmh: 140 })}>Overspeed 140</button>
        </div>
        <div className="btnrow">
          <button onClick={() => patch({ fuelPercent: 12 })}>Low fuel scenario</button>
          <button onClick={() => patch({ batteryPercent: 10 })}>Low battery scenario</button>
          <button onClick={() => patch({ fuelPercent: 68, batteryPercent: 82, speedTargetKmh: 42 })}>Reset vehicle</button>
        </div>
      </section>

      <section className="card">
        <h2>Ignition &amp; faults</h2>
        <label className="check">
          <input type="checkbox" checked={state.ignitionOn} onChange={(e) => patch({ ignitionOn: e.target.checked })} />
          Ignition on
        </label>
        <label className="check">
          <input type="checkbox" checked={state.sensorFailure} onChange={(e) => patch({ sensorFailure: e.target.checked })} />
          Sensor failure (fuel/battery become unavailable)
        </label>
        <label className="check">
          <input type="checkbox" checked={state.bleDisconnected} onChange={(e) => patch({ bleDisconnected: e.target.checked })} />
          BLE disconnected
        </label>
        <div className="btnrow">
          <button onClick={() => patch({ sensorFailure: false, bleDisconnected: false })}>Clear faults</button>
        </div>
      </section>

      <section className="card">
        <h2>Navigation</h2>
        <div className="btnrow">
          <button onClick={() => signalNav("advanceNavigation")}>Advance to next instruction</button>
          <button onClick={() => signalNav("resetNavigation")}>Reset route</button>
        </div>
        <p className="hint">Navigation signals sent: {navSignal}. Speed also advances the simulated route distance in the dashboard.</p>
      </section>

      <section className="card">
        <h2>Last broadcast</h2>
        <pre>{JSON.stringify(state, null, 2)}</pre>
      </section>
    </div>
  );
}
