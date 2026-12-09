/**
 * @cluster/vehicle-core — vehicle state + deterministic simulation engine.
 * Pure TypeScript, no UI/framework imports: the same engine drives the
 * browser simulator and can be unit-tested headlessly. Real hardware
 * (ESP32 ADC) will feed the same VehicleState shape via ble-protocol.
 */
import { clamp, type VehicleState, type WarningCode } from "@cluster/shared";

export interface SimulatorFaults {
  sensorFailure: boolean;
  bleDisconnected: boolean;
}

export interface SimulatorOverrides {
  fuelPercent?: number;
  batteryPercent?: number;
}

const LOW_FUEL_THRESHOLD = 20;
const LOW_BATTERY_THRESHOLD = 20;
const OVERSPEED_KMH = 120;

export class VehicleSimulator {
  private speedKmh = 0;
  private targetSpeedKmh = 0;
  private fuelPercent = 68;
  private batteryPercent = 82;
  private odometerKm = 12480.6;
  ignitionOn = true;
  dataSource: VehicleState["dataSource"] = "simulated";
  faults: SimulatorFaults = { sensorFailure: false, bleDisconnected: false };
  private overrides: SimulatorOverrides = {};

  /** Point the simulated vehicle at a cruise speed (0 = stopped/parked dynamics). */
  setTargetSpeed(kmh: number): void {
    this.targetSpeedKmh = clamp(kmh, 0, 200);
  }

  accelerate(): void { this.setTargetSpeed(this.targetSpeedKmh + 20); }
  brake(): void { this.setTargetSpeed(Math.max(0, this.targetSpeedKmh - 30)); }
  stop(): void { this.setTargetSpeed(0); }

  setOverrides(o: SimulatorOverrides): void {
    if (typeof o.fuelPercent === "number") { this.fuelPercent = clamp(o.fuelPercent, 0, 100); delete this.overrides.fuelPercent; }
    if (typeof o.batteryPercent === "number") { this.batteryPercent = clamp(o.batteryPercent, 0, 100); delete this.overrides.batteryPercent; }
    this.overrides = { ...this.overrides, ...o };
  }

  setFaults(f: Partial<SimulatorFaults>): void { Object.assign(this.faults, f); }
  clearFaults(): void { this.faults = { sensorFailure: false, bleDisconnected: false }; }

  /** Advance physics by dtSeconds. Deterministic: same inputs -> same outputs. */
  tick(dtSeconds: number): void {
    if (!this.ignitionOn) this.targetSpeedKmh = 0;
    const accel = this.targetSpeedKmh > this.speedKmh ? 14 : 38; // km/h per s
    const dv = this.targetSpeedKmh - this.speedKmh;
    const step = clamp(dv, -accel * dtSeconds, accel * dtSeconds);
    this.speedKmh = clamp(this.speedKmh + step, 0, 200);

    if (this.ignitionOn && this.speedKmh > 0.5) {
      // Slow drain so demo warnings take deliberate simulator action, not minutes of waiting.
      this.fuelPercent = clamp(this.fuelPercent - dtSeconds * 0.01 * (0.4 + this.speedKmh / 100), 0, 100);
      this.batteryPercent = clamp(this.batteryPercent - dtSeconds * 0.004, 0, 100);
      this.odometerKm += (this.speedKmh * dtSeconds) / 3600;
    }
    if (this.overrides.fuelPercent !== undefined) this.fuelPercent = this.overrides.fuelPercent;
    if (this.overrides.batteryPercent !== undefined) this.batteryPercent = this.overrides.batteryPercent;
  }

  snapshot(now: number = Date.now()): VehicleState {
    const sensorDead = this.faults.sensorFailure;
    const warnings: WarningCode[] = [];
    if (!sensorDead && this.fuelPercent <= LOW_FUEL_THRESHOLD) warnings.push("low-fuel");
    if (!sensorDead && this.batteryPercent <= LOW_BATTERY_THRESHOLD) warnings.push("low-battery");
    if (sensorDead) warnings.push("sensor-fault");
    if (this.faults.bleDisconnected) warnings.push("ble-disconnected");
    if (this.speedKmh > OVERSPEED_KMH) warnings.push("overspeed");

    return {
      speedKmh: Math.round(this.speedKmh),
      fuelPercent: sensorDead ? null : Math.round(this.fuelPercent),
      batteryPercent: sensorDead ? null : Math.round(this.batteryPercent),
      batteryVoltage: sensorDead ? null : Math.round((11.9 + this.batteryPercent * 0.024) * 10) / 10,
      odometerKm: Math.round(this.odometerKm * 10) / 10,
      gear: !this.ignitionOn ? "P" : this.speedKmh < 1 ? "N" : "D",
      ignitionOn: this.ignitionOn,
      bleConnected: !this.faults.bleDisconnected,
      warnings,
      dataSource: this.dataSource,
      updatedAt: now,
    };
  }
}
