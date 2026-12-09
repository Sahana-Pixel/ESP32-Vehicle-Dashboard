import { json, preflight } from "@/lib/http";
import { applyInfotainmentCommand } from "@/lib/state";
import type { InfotainmentCommand } from "@cluster/shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function OPTIONS() { return preflight(); }

const COMMANDS: InfotainmentCommand[] = ["play", "pause", "toggle", "next", "previous"];

/**
 * Infotainment *control* relay only. Actual audio playback happens on the
 * Raspberry Pi via Bluetooth Classic A2DP — audio is never streamed here.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { command?: string; volume?: number } | null;
  if (!body || !COMMANDS.includes(body.command as InfotainmentCommand)) {
    return json({ error: `command must be one of ${COMMANDS.join(", ")}` }, 400);
  }
  const infotainment = applyInfotainmentCommand(body.command as InfotainmentCommand, body.volume);
  return json({ ok: true, infotainment, note: "Control relay only; audio plays on the Pi over A2DP." });
}
