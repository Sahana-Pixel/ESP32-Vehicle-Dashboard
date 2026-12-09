import { json, preflight } from "@/lib/http";
import { getState } from "@/lib/state";
import type { NavigationState } from "@cluster/shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function OPTIONS() { return preflight(); }

export function GET() {
  const s = getState();
  return json(s.navigation);
}

/** Mobile app / simulator pushes the current navigation instruction here. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Partial<NavigationState> | null;
  if (!body || typeof body.currentInstruction !== "string") {
    return json({ error: "currentInstruction (string) is required" }, 400);
  }
  const s = getState();
  s.navigation = {
    status: body.status ?? "active",
    currentInstruction: body.currentInstruction,
    maneuver: body.maneuver ?? "straight",
    roadName: body.roadName ?? null,
    distanceToNextManeuver: body.distanceToNextManeuver ?? null,
    etaMinutes: body.etaMinutes ?? null,
    destination: body.destination ?? s.navigation.destination,
    remainingDistanceM: body.remainingDistanceM ?? null,
    googleMapsUrl: body.googleMapsUrl ?? null,
    dataSource: body.dataSource ?? "mobile",
  };
  return json({ ok: true, navigation: s.navigation });
}
