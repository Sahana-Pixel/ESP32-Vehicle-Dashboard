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
