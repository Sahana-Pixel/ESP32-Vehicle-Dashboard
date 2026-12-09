import { json, preflight } from "@/lib/http";
import { getState, applyInfotainmentCommand } from "@/lib/state";
import {
  buildGroqMessages,
  handleLocalIntent,
  offlineFallback,
  type AssistantContext,
} from "@cluster/ai-assistant";
import type { InfotainmentCommand } from "@cluster/shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function OPTIONS() { return preflight(); }

interface ChatRequest {
  message?: string;
  context?: AssistantContext;
}

async function askGroq(message: string, ctx: AssistantContext): Promise<string | null> {
  const apiKey = process.env.GROQ_API_KEY; // server-only; never NEXT_PUBLIC_
  if (!apiKey) return null;
  const model = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      messages: buildGroqMessages(message, ctx),
      max_tokens: 220,
      temperature: 0.4,
    }),
  }).catch(() => null);
  if (!res || !res.ok) return null;
  const data = (await res.json().catch(() => null)) as
    | { choices?: { message?: { content?: string } }[] }
    | null;
  const text = data?.choices?.[0]?.message?.content?.trim();
  return text ? text : null;
}

/**
 * Assistant endpoint.
 * 1) Local deterministic intents (vehicle facts, media) — no network needed.
 * 2) Groq for general questions (server-side key only).
 * 3) Honest offline fallback. Never fabricates sensor values.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as ChatRequest | null;
  const message = body?.message?.trim();
  if (!message) return json({ error: "message is required" }, 400);

  const s = getState();
  const ctx: AssistantContext = body?.context ?? {
    vehicle: s.vehicle,
    navigation: s.navigation,
    infotainment: s.infotainment,
  };

  const local = handleLocalIntent(message, ctx);
  if (local) {
    if (local.action && typeof local.action === "string") {
      applyInfotainmentCommand(local.action as InfotainmentCommand);
    } else if (local.action && local.action.type === "volume") {
      applyInfotainmentCommand("toggle", local.action.volume);
      // toggle flips state; restore by re-applying explicit play/pause:
      applyInfotainmentCommand(s.infotainment.isPlaying ? "play" : "pause", local.action.volume);
    }
    return json({ ...local, infotainment: s.infotainment });
  }

  const groqText = await askGroq(message, ctx).catch(() => null);
  if (groqText) {
    return json({
      text: groqText,
      source: "groq",
      mood: "happy",
      dataSource: ctx.vehicle.dataSource,
    });
  }

  return json({ ...offlineFallback(), dataSource: ctx.vehicle.dataSource });
}
