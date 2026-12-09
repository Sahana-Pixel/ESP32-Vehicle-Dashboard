import { json, preflight } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function OPTIONS() { return preflight(); }

export function GET() {
  return json({
    ok: true,
    service: "@cluster/backend",
    version: "0.1.0",
    groqConfigured: Boolean(process.env.GROQ_API_KEY),
    time: new Date().toISOString(),
  });
}
