/**
 * @cluster/shared — single source of truth for cross-process types.
 * Used by the cluster dashboard, Next.js backend, Expo mobile app,
 * the browser simulator and (as a JSON contract) the ESP32 firmware.
 */

/** Where a value actually came from. The UI/assistant must surface this. */
export type DataSource =
  | "simulated"
  | "esp32"
  | "raspberry-pi"
  | "mobile"
  | "unavailable";

export type WarningCode =
  | "low-fuel"
  | "low-battery"
  | "sensor-fault"
  | "ble-disconnected"
  | "overspeed";

export interface VehicleState {
  /** km/h, always >= 0 */
  speedKmh: number;
  /** 0..100, null when the sensor/source is unavailable (never guessed) */
  fuelPercent: number | null;
  /** 0..100 state-of-charge style estimate, null when unavailable */
  batteryPercent: number | null;
  /** Measured pack/system voltage if a real sensor provides it, else null */
  batteryVoltage: number | null;
  odometerKm: number;
  gear: "P" | "N" | "D" | "R";
  ignitionOn: boolean;
  bleConnected: boolean;
  warnings: WarningCode[];
  dataSource: DataSource;
  /** Epoch ms of the last update that produced this snapshot */
  updatedAt: number;
}

/** The two analog inputs, read by an Arduino Uno on the Pi's USB. Null when nothing is wired to that input. */
export interface CarInputs {
  board: boolean;
  /** 0..100 */
  fuel: number | null;
  /** Volts */
  battery: number | null;
}
/** Percent, at or below which fuel is low. */
export const FUEL_LOW = 15;
/** The owner's assumptions, not measured: a 30 litre tank and 15 km to the litre. */
export const TANK_LITRES = 30;
export const KM_PER_LITRE = 15;
/** Litres and kilometres left for a fuel level in percent. Always an estimate, so show it as one. */
export const fuelLeft = (percent: number) => {
  const litres = (percent / 100) * TANK_LITRES;
  return { litres: Math.round(litres * 10) / 10, km: Math.round(litres * KM_PER_LITRE) };
};
/** Volts, below which a 12 V battery is nearly empty. */
export const BATTERY_LOW = 11.8;

export type Maneuver =
  | "depart"
  | "straight"
  | "turn-left"
  | "turn-right"
  | "slight-left"
  | "slight-right"
  | "merge"
  | "roundabout"
  | "arrive";

export interface NavigationState {
  status: "idle" | "active" | "arrived";
  /** Human-readable current instruction, e.g. "Turn right onto MG Road" */
  currentInstruction: string;
  maneuver: Maneuver;
  roadName: string | null;
  /** Metres until the next maneuver; null when idle/arrived */
  distanceToNextManeuver: number | null;
  etaMinutes: number | null;
  destination: string;
  remainingDistanceM: number | null;
  /** Optional Google Maps directions/search URL supplied by the phone app. */
  googleMapsUrl?: string | null;
  dataSource: DataSource;
}

export interface InfotainmentState {
  trackTitle: string;
  artist: string;
  isPlaying: boolean;
  /** 0..100 */
  volume: number;
  /** Audio goes over Bluetooth Classic A2DP on the Pi — never over BLE. */
  source: "bluetooth-audio" | "none";
  audioDeviceName: string | null;
  audioConnected: boolean;
}

export type AssistantMood = "idle" | "listening" | "thinking" | "speaking" | "happy" | "warning";

export interface AssistantMessage {
  role: "user" | "assistant";
  text: string;
  /** Where the answer came from: local rules, Groq (server), or an offline fallback. */
  source?: "local" | "groq" | "fallback";
  /** Holds someone's message, so it is never sent to the internet assistant. */
  isPrivate?: boolean;
  at: number;
}

export type InfotainmentCommand = "play" | "pause" | "toggle" | "next" | "previous";

/** Commands the mobile app (or simulator) can send to the cluster. */
export type ClusterCommand =
  | { type: "infotainment"; command: InfotainmentCommand; volume?: number }
  | { type: "navigation"; instruction: string; distanceM?: number; etaMinutes?: number; destination?: string }
  | { type: "assistant-wake" };

export const WARNING_LABELS: Record<WarningCode, string> = {
  "low-fuel": "Low fuel",
  "low-battery": "Low battery",
  "sensor-fault": "Sensor fault",
  "ble-disconnected": "Bluetooth disconnected",
  overspeed: "Overspeed",
};

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}
