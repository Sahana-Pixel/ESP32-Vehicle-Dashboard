/**
 * @cluster/ble-protocol — BLE GATT contract shared by ESP32 (peripheral),
 * Raspberry Pi dashboard + Android app (centrals) and the browser simulator.
 * See docs/ble-protocol.md for the human-readable version.
 *
 * BLE carries small JSON/event payloads only. Audio streaming is separate:
 * Bluetooth Classic A2DP from the Pi to the BT speaker.
 */
import type { ClusterCommand, VehicleState } from "@cluster/shared";

export const PROTOCOL_VERSION = 1;

/** 16-bit Bluetooth UUIDs expanded into the Bluetooth base UUID. */
const sig = (id: string) => `0000${id}-0000-1000-8000-00805f9b34fb`;

export const BLE_UUIDS = {
  deviceName: "SmartCluster",
  services: {
    vehicle: sig("A001"),
    navigation: sig("A002"),
    infotainment: sig("A003"),
    assistant: sig("A004"),
  },
  characteristics: {
    /** READ | NOTIFY — JSON VehicleState snapshot, ~1 Hz */
    vehicleState: sig("A101"),
    /** READ — plain-text device status ("ok" | "sensor-fault" | ...) */
    deviceStatus: sig("A102"),
    /** NOTIFY — JSON NavigationState */
    navigationState: sig("A201"),
    /** WRITE — JSON ClusterCommand from phone/simulator */
    command: sig("A202"),
    /** READ | WRITE — JSON InfotainmentState / InfotainmentCommand */
    infotainment: sig("A301"),
    /** WRITE — JSON {text} assistant utterance event; READ assistant status */
    assistant: sig("A401"),
  },
} as const;

export interface VehicleStatePacket {
  v: number;
  speedKmh: number;
  fuelPercent: number | null;
  batteryPercent: number | null;
  batteryVoltage: number | null;
  odometerKm: number;
  gear: VehicleState["gear"];
  ignitionOn: boolean;
  bleConnected: boolean;
  warnings: string[];
  dataSource: VehicleState["dataSource"];
  updatedAt: number;
}

export function encodeVehicleState(s: VehicleState): string {
  const pkt: VehicleStatePacket = { v: PROTOCOL_VERSION, ...s };
  return JSON.stringify(pkt);
}

/** Returns null for malformed/foreign payloads instead of throwing. */
export function decodeVehicleState(json: string): VehicleState | null {
  try {
    const p = JSON.parse(json) as Partial<VehicleStatePacket>;
    if (p.v !== PROTOCOL_VERSION) return null;
    if (typeof p.speedKmh !== "number" || typeof p.updatedAt !== "number") return null;
    const numOrNull = (x: unknown) => (typeof x === "number" ? x : null);
    return {
      speedKmh: p.speedKmh,
      fuelPercent: numOrNull(p.fuelPercent),
      batteryPercent: numOrNull(p.batteryPercent),
      batteryVoltage: numOrNull(p.batteryVoltage),
      odometerKm: typeof p.odometerKm === "number" ? p.odometerKm : 0,
      gear: p.gear === "D" || p.gear === "R" || p.gear === "N" ? p.gear : "P",
      ignitionOn: p.ignitionOn === true,
      bleConnected: p.bleConnected === true,
      warnings: Array.isArray(p.warnings) ? (p.warnings as VehicleState["warnings"]) : [],
      dataSource: p.dataSource ?? "unavailable",
      updatedAt: p.updatedAt,
    };
  } catch {
    return null;
  }
}

export function encodeCommand(c: ClusterCommand): string {
  return JSON.stringify({ v: PROTOCOL_VERSION, ...c });
}

export function decodeCommand(json: string): ClusterCommand | null {
  try {
    const c = JSON.parse(json) as ClusterCommand & { v?: number };
    if (c.v !== PROTOCOL_VERSION) return null;
    if (c.type === "assistant-wake") return { type: "assistant-wake" };
    if (c.type === "infotainment" && typeof (c as { command?: unknown }).command === "string") return c;
    if (c.type === "navigation" && typeof c.instruction === "string") return c;
    return null;
  } catch {
    return null;
  }
}

/**
 * Transport abstraction so the dashboard/simulator/mobile-mock can use the
 * exact same message shapes as real BLE. Implementations: MockBleTransport
 * (browser/tests), ESP32 NimBLE GATT server, phone via react-native-ble-plx.
 */
export interface BleTransport {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  readonly connected: boolean;
  publishVehicle(state: VehicleState): void;
  sendCommand(command: ClusterCommand): void;
  onVehicleState(cb: (s: VehicleState) => void): () => void;
  onCommand(cb: (c: ClusterCommand) => void): () => void;
}

export class MockBleTransport implements BleTransport {
  connected = false;
  private vehicleListeners = new Set<(s: VehicleState) => void>();
  private commandListeners = new Set<(c: ClusterCommand) => void>();

  async connect(): Promise<void> { this.connected = true; }
  async disconnect(): Promise<void> { this.connected = false; }

  publishVehicle(state: VehicleState): void {
    if (!this.connected) return;
    const decoded = decodeVehicleState(encodeVehicleState(state));
    if (decoded) for (const cb of this.vehicleListeners) cb(decoded);
  }

  sendCommand(command: ClusterCommand): void {
    if (!this.connected) return;
    const decoded = decodeCommand(encodeCommand(command));
    if (decoded) for (const cb of this.commandListeners) cb(decoded);
  }

  onVehicleState(cb: (s: VehicleState) => void): () => void {
    this.vehicleListeners.add(cb);
    return () => { this.vehicleListeners.delete(cb); };
  }
  onCommand(cb: (c: ClusterCommand) => void): () => void {
    this.commandListeners.add(cb);
    return () => { this.commandListeners.delete(cb); };
  }
  /** Fault injection for simulator/tests: drop the link without consent. */
  simulateDrop(): void { this.connected = false; }
}
