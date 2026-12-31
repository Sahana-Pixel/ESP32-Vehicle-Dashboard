import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import type { BleManager, Device } from "react-native-ble-plx";
import type { Maneuver } from "../art";
import { requestBlePermissions } from "./permissions";

/** The screens' own link to the car display on the Raspberry Pi (deploy/pi/cluster_ble.py). */
const DISPLAY = {
  service: "c1a50001-5c1d-4e6b-9d0a-6e6f76610001",
  code: "c1a50002-5c1d-4e6b-9d0a-6e6f76610001",
  state: "c1a50003-5c1d-4e6b-9d0a-6e6f76610001",
  command: "c1a50004-5c1d-4e6b-9d0a-6e6f76610001",
};
const SCAN_MS = 10000;
const RETRY_MS = 4000;

export interface Target { id: string; name: string }
export interface Found extends Target { rssi: number }
export interface DisplayState {
  demo: boolean;
  maneuver: Maneuver | null; distance: number | null; instruction: string; destination: string; arrived: boolean;
  track: string; artist: string; trackIndex: number; playing: boolean;
  /** Percent, estimated kilometres and volts. Missing from a display that is not updated yet. */
  fuel?: number | null; range?: number | null; battery?: number | null;
}
export type DisplayCommand =
  | { type: "infotainment"; command: "toggle" | "next" | "previous" }
  | { type: "navigation"; destination: string };
export type LinkStatus = "unset" | "connecting" | "online" | "closed" | "wrong-code";

export const LINK_TEXT: Record<LinkStatus, string> = {
  unset: "Not connected",
  connecting: "Looking for the car display",
  online: "Connected",
  closed: "The car display is closed",
  "wrong-code": "That code didn't work",
};

const encode = (text: string) => btoa(encodeURIComponent(text).replace(/%(..)/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))));
function decode(base64?: string | null): Record<string, unknown> | null {
  try {
    const bytes = atob(base64 ?? "");
    const text = decodeURIComponent(Array.from(bytes, (c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0")).join(""));
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

let manager: BleManager | null | undefined;
/** Null in Expo Go, which does not contain the Bluetooth module. */
function getManager(): BleManager | null {
  if (manager === undefined) {
    try {
      const { BleManager: Manager } = require("react-native-ble-plx") as typeof import("react-native-ble-plx");
      manager = new Manager();
    } catch {
      manager = null;
    }
  }
  return manager;
}

/** Waits for the phone to say whether Bluetooth is on, which takes a moment after launch. */
const poweredOn = (m: BleManager) => new Promise<boolean>((done) => {
  const timer = setTimeout(() => finish(false), 3000);
  const sub = m.onStateChange((s) => { if (s !== "Unknown" && s !== "Resetting") finish(s === "PoweredOn"); }, true);
  function finish(on: boolean) { clearTimeout(timer); setTimeout(() => sub.remove(), 0); done(on); }
});
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function useCar(target: Target | null, code: string) {
  const [supported] = useState(() => getManager() !== null);
  const [status, setStatus] = useState<LinkStatus>("unset");
  const [display, setDisplay] = useState<DisplayState | null>(null);
  const [scanning, setScanning] = useState(false);
  const [found, setFound] = useState<Found[]>([]);
  const [problem, setProblem] = useState("");
  const [attempt, setAttempt] = useState(0);
  const device = useRef<Device | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const id = target?.id;

  const ready = useCallback(async (m: BleManager) => {
    if (!(await requestBlePermissions())) { setProblem("Allow Nearby devices for this app in your phone's settings, then try again."); return false; }
    if (!(await poweredOn(m))) { setProblem("Turn on Bluetooth on this phone."); return false; }
    setProblem("");
    return true;
  }, []);

  const stopScan = useCallback(() => {
    clearTimeout(timer.current);
    void Promise.resolve(getManager()?.stopDeviceScan()).catch(() => undefined);
    setScanning(false);
  }, []);

  const scan = useCallback(async () => {
    const m = getManager();
    if (!m || !(await ready(m))) return;
    setFound([]);
    setScanning(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(stopScan, SCAN_MS);
    void Promise.resolve(m.startDeviceScan([DISPLAY.service], null, (error, d) => {
      if (error) { setProblem("The search stopped. Try again."); stopScan(); return; }
      if (!d) return;
      const item: Found = { id: d.id, name: "Car Display", rssi: d.rssi ?? -100 };
      setFound((list) => [...list.filter((x) => x.id !== item.id), item].sort((a, b) => b.rssi - a.rssi));
    })).catch(() => { setProblem("The search didn't start. Try again."); stopScan(); });
  }, [ready, stopScan]);

  // Stay connected to the chosen device, and come back by itself when the link drops.
  useEffect(() => {
    setDisplay(null);
    const m = getManager();
    if (!m || !id) { setStatus("unset"); return; }
    let live = true;
    setStatus("connecting");

    const session = async () => {
      // A paired phone remembers the display's services and never asks again, even after they changed.
      const d = await m.connectToDevice(id, { timeout: 10000, requestMTU: 512, refreshGatt: "OnConnected" });
      if (!live) return true;
      await d.discoverAllServicesAndCharacteristics();
      device.current = d;
      const unlock = async () => {
        try { await d.writeCharacteristicWithResponseForService(DISPLAY.service, DISPLAY.code, encode(code)); return true; }
        // Only this answer means a wrong code. A closing display fails too, and then it is worth trying again.
        catch (e) { if ((e as { attErrorCode?: number | null }).attErrorCode === 8) return false; throw e; }
      };
      // A wrong code never fixes itself, and retrying would lock the phone out.
      if (!(await unlock())) { setStatus("wrong-code"); return true; }
      for (let misses = 0; live; await wait(1000)) {
        if (AppState.currentState !== "active") continue;
        try {
          const value = decode((await d.readCharacteristicForService(DISPLAY.service, DISPLAY.state)).value);
          if (!live) return true;
          misses = 0;
          if (value?.locked) { if (!(await unlock())) { setStatus("wrong-code"); return true; } }
          else if (value?.closed) { setDisplay(null); setStatus("closed"); }
          else if (value) { setDisplay(value as unknown as DisplayState); setStatus("online"); }
        } catch (e) {
          // One failed read is normal; only report a real loss.
          if (++misses >= 3 || !(await d.isConnected())) throw e;
        }
      }
      return true;
    };

    void (async () => {
      while (live) {
        if (AppState.currentState === "active" && (await ready(m)) && live) {
          try { if (await session()) return; } catch { /* out of range or switched off: try again below */ }
          device.current = null;
          void m.cancelDeviceConnection(id).catch(() => undefined);
          if (!live) return;
          setDisplay(null);
          setStatus("connecting");
        }
        await wait(RETRY_MS);
      }
    })();
    return () => { live = false; device.current = null; void m.cancelDeviceConnection(id).catch(() => undefined); };
  }, [id, code, attempt, ready]);

  const send = useCallback(async (cmd: DisplayCommand) => {
    try {
      if (!device.current) return false;
      await device.current.writeCharacteristicWithResponseForService(DISPLAY.service, DISPLAY.command, encode(JSON.stringify(cmd)));
      return true;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  return { supported, status, display, scanning, found, problem, scan, stopScan, send, retry: useCallback(() => setAttempt((n) => n + 1), []) };
}
