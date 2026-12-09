/**
 * BLE client seam for the Android companion app.
 *
 * TODAY: MockBleClient simulates scan/connect and pushes demo vehicle data so
 * every screen/flow can be exercised in Expo Go.
 *
 * REAL HARDWARE: install a development build and swap in
 * react-native-ble-plx (native module — Expo Go cannot load it):
 *   npm i react-native-ble-plx
 *   npx expo run:android        (builds a dev client with native modules)
 * Then implement BleClient with BleManager:
 *   - scan for BLE_UUIDS.deviceName ("SmartCluster") / vehicle service UUID
 *   - connect, discover services, subscribe to vehicleState + navigationState
 *     characteristics (UUIDs from @cluster/ble-protocol)
 *   - write ClusterCommands (encodeCommand) to the command characteristic
 * No screen code changes — everything above this interface stays the same.
 */
import type { ClusterCommand, VehicleState } from "@cluster/shared";
import { MockBleTransport, type BleTransport } from "@cluster/ble-protocol";

export interface BleDeviceInfo {
  id: string;
  name: string;
  rssi: number;
}

export interface BleClient {
  scan(onDevice: (d: BleDeviceInfo) => void): Promise<void>;
  connect(id: string): Promise<void>;
  disconnect(): Promise<void>;
  readonly connected: boolean;
  onVehicleState(cb: (s: VehicleState) => void): () => void;
  sendCommand(c: ClusterCommand): void;
}

export class MockBleClient implements BleClient {
  private transport = new MockBleTransport();
  private vehicles = new Set<(s: VehicleState) => void>();

  get connected(): boolean { return this.transport.connected; }

  async scan(onDevice: (d: BleDeviceInfo) => void): Promise<void> {
    await new Promise((r) => setTimeout(r, 600));
    onDevice({ id: "mock-esp32", name: "SmartCluster (mock)", rssi: -48 });
    onDevice({ id: "mock-phone", name: "Cluster-Pi (mock)", rssi: -71 });
  }

  async connect(id: string): Promise<void> {
    await this.transport.connect();
    // Demo feed so phone UI lights up before real hardware exists.
    this.transport.publishVehicle({
      speedKmh: 38, fuelPercent: 64, batteryPercent: 79, batteryVoltage: 13.8,
      odometerKm: 12481.2, gear: "D", ignitionOn: true, bleConnected: true,
      warnings: [], dataSource: "simulated", updatedAt: Date.now(),
    });
    void id;
  }

  async disconnect(): Promise<void> { await this.transport.disconnect(); }

  onVehicleState(cb: (s: VehicleState) => void): () => void {
    this.vehicles.add(cb);
    const off = this.transport.onVehicleState(cb);
    return () => { this.vehicles.delete(cb); off(); };
  }

  sendCommand(c: ClusterCommand): void { this.transport.sendCommand(c); }

  /** Bridge type used by a future real transport implementation. */
  asTransport(): BleTransport { return this.transport; }
}
