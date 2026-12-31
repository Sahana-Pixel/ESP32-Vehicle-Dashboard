/**
 * @cluster/navigation — simulated route engine + types.
 * The Android app will produce real NavigationState snapshots (from its own
 * routing provider) and push them to the cluster via BLE/backend; this
 * package is the deterministic stand-in used until that integration exists.
 */
export { placeIn, readMapsNotification, type Guidance, type MapsNotification } from "./maps";
import type { Maneuver, NavigationState } from "@cluster/shared";

interface RouteLeg {
  instruction: string;
  maneuver: Maneuver;
  roadName: string | null;
  /** Metres to travel on this leg before the *next* instruction fires. */
  legDistanceM: number;
}

const DEFAULT_ROUTE: RouteLeg[] = [
  { instruction: "Head north on your current road", maneuver: "depart", roadName: null, legDistanceM: 350 },
  { instruction: "Turn right onto MG Road", maneuver: "turn-right", roadName: "MG Road", legDistanceM: 800 },
  { instruction: "Keep left toward the highway merge", maneuver: "slight-left", roadName: "MG Road", legDistanceM: 1200 },
  { instruction: "Take the 2nd exit at the roundabout", maneuver: "roundabout", roadName: "Ring Road", legDistanceM: 950 },
  { instruction: "Turn left onto 18th June Road", maneuver: "turn-left", roadName: "18th June Road", legDistanceM: 600 },
  { instruction: "Your destination is on the right", maneuver: "arrive", roadName: "18th June Road", legDistanceM: 0 },
];

export class NavigationSimulator {
  private legs: RouteLeg[];
  private legIndex = 0;
  private distanceIntoLegM = 0;
  destination = "Visteon Regional Office, Goa";
  status: NavigationState["status"] = "active";

  constructor(legs: RouteLeg[] = DEFAULT_ROUTE) {
    this.legs = legs;
  }

  reset(): void {
    this.legIndex = 0;
    this.distanceIntoLegM = 0;
    this.status = "active";
  }

  /** Advance by driving `speedKmh` for dtSeconds; rolls into the next leg at leg end. */
  tick(dtSeconds: number, speedKmh: number): void {
    if (this.status !== "active") return;
    this.distanceIntoLegM += (speedKmh * dtSeconds) / 3.6;
    while (
      this.legIndex < this.legs.length - 1 &&
      this.distanceIntoLegM >= this.legs[this.legIndex].legDistanceM
    ) {
      this.distanceIntoLegM -= this.legs[this.legIndex].legDistanceM;
      this.legIndex++;
    }
    if (this.legIndex >= this.legs.length - 1) this.status = "arrived";
  }

  /** Simulator override: jump straight to the next instruction. */
  advance(): void {
    if (this.legIndex < this.legs.length - 1) this.legIndex++;
    else this.status = "arrived";
    this.distanceIntoLegM = 0;
  }

  snapshot(): NavigationState {
    const leg = this.legs[this.legIndex];
    const remainingThisLeg = Math.max(0, leg.legDistanceM - this.distanceIntoLegM);
    const remainingAfter = this.legs
      .slice(this.legIndex + 1)
      .reduce((sum, l) => sum + l.legDistanceM, 0);
    const remainingDistanceM = Math.round(remainingThisLeg + remainingAfter);
    // Crude but honest ETA model for the simulated route: 32 km/h average.
    const etaMinutes = this.status === "arrived" ? 0 : Math.max(1, Math.round((remainingDistanceM / 1000 / 32) * 60));
    return {
      status: this.status,
      currentInstruction: leg.instruction,
      maneuver: leg.maneuver,
      roadName: leg.roadName,
      distanceToNextManeuver: this.status === "active" ? Math.round(remainingThisLeg) : null,
      etaMinutes,
      destination: this.destination,
      remainingDistanceM,
      dataSource: "simulated",
    };
  }

  upcoming(count = 4): RouteLeg[] {
    return this.legs.slice(this.legIndex, this.legIndex + count);
  }
}

export const MANEUVER_GLYPHS: Record<Maneuver, string> = {
  depart: "↑",
  straight: "↑",
  "turn-left": "↰",
  "turn-right": "↱",
  "slight-left": "↖",
  "slight-right": "↗",
  merge: "Y",
  roundabout: "⟳",
  arrive: "⚑",
};
