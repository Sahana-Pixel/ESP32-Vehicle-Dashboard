import { json, preflight } from "@/lib/http";
import { getState } from "@/lib/state";
import type { VehicleState } from "@cluster/shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function OPTIONS() { return preflight(); }

export function GET() {
  const s = getState();
  s.simulator.tick(0.1);
  s.vehicle = s.simulator.snapshot();
  return json(s.vehicle);
}

/** Dashboard/simulator pushes its authoritative snapshot here for phone relay. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as VehicleState | null;
  if (!body || typeof body.speedKmh !== "number") {
    return json({ error: "invalid VehicleState payload" }, 400);
  }
  const s = getState();
  s.vehicle = body;
  return json({ ok: true, vehicle: s.vehicle });
}
