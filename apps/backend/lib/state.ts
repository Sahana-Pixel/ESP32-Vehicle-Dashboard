import { NavigationSimulator } from "@cluster/navigation";
import { VehicleSimulator } from "@cluster/vehicle-core";
import type {
  InfotainmentCommand,
  InfotainmentState,
  NavigationState,
  VehicleState,
} from "@cluster/shared";

/**
 * In-process snapshot store.
 *
 * Locally (Pi / dev) this behaves as expected. On Vercel, serverless function
 * instances are ephemeral and may not share memory — this store is a
 * best-effort relay, NOT the source of truth. The authoritative live vehicle
 * state always lives on the cluster device (dashboard) / ESP32; the backend
 * exists for the Groq proxy and phone/simulator message relay.
 */
declare global {
  // eslint-disable-next-line no-var
  var __clusterState: ClusterState | undefined;
}

export interface ClusterState {
  simulator: VehicleSimulator;
  navigationSim: NavigationSimulator;
  vehicle: VehicleState;
  navigation: NavigationState;
  infotainment: InfotainmentState;
}

function createState(): ClusterState {
  const simulator = new VehicleSimulator();
  simulator.setTargetSpeed(40);
  const navigationSim = new NavigationSimulator();
  return {
    simulator,
    navigationSim,
    vehicle: simulator.snapshot(),
    navigation: navigationSim.snapshot(),
    infotainment: {
      trackTitle: "Midnight Drive (Demo Track)",
      artist: "Cluster Tapes",
      isPlaying: false,
      volume: 60,
      source: "none",
      audioDeviceName: null,
      audioConnected: false,
    },
  };
}

export function getState(): ClusterState {
  if (!globalThis.__clusterState) globalThis.__clusterState = createState();
  return globalThis.__clusterState;
}

export function applyInfotainmentCommand(cmd: InfotainmentCommand, volume?: number): InfotainmentState {
  const s = getState();
  const t = s.infotainment;
  if (cmd === "play") t.isPlaying = true;
  if (cmd === "pause") t.isPlaying = false;
  if (cmd === "toggle") t.isPlaying = !t.isPlaying;
  if (cmd === "next") t.trackTitle = "Konkan Coastline (Demo Track)";
  if (cmd === "previous") t.trackTitle = "Midnight Drive (Demo Track)";
  if (typeof volume === "number") t.volume = Math.max(0, Math.min(100, Math.round(volume)));
  return { ...t };
}
