import type { Maneuver } from "@cluster/shared";

/** The three lines Google Maps shows in its notification while it is giving directions. */
export interface MapsNotification { title: string; text: string; sub: string }

export interface Guidance {
  /** Null when the words don't say which way. The arrow picture from Google Maps is shown instead. */
  maneuver: Maneuver | null;
  distanceM: number | null;
  instruction: string;
  /** Time and distance left, as Google Maps words it. */
  summary: string;
  etaMinutes: number | null;
  remainingM: number | null;
  arrived: boolean;
}

const UNIT: Record<string, number> = { m: 1, km: 1000, ft: 0.3048, mi: 1609.34 };
const DISTANCE = /(\d+(?:[.,]\d+)?)\s*(km|m|mi|ft)\b/i;
const LEADING_DISTANCE = /^\s*(?:in\s+)?(\d+(?:[.,]\d+)?)\s*(km|m|mi|ft)\b[\s·:,–-]*/i;

function toMetres(m: RegExpMatchArray | null): number | null {
  return m ? Math.round(parseFloat(m[1].replace(",", ".")) * UNIT[m[2].toLowerCase()]) : null;
}

// First match wins, so the more exact wording comes first.
const WORDS: [RegExp, Maneuver | null][] = [
  [/\bu-?turn\b/, null],
  [/\broundabout\b|\brotary\b|\btraffic circle\b/, "roundabout"],
  [/\b(arrived?|destination)\b/, "arrive"],
  [/\bmerge\b/, "merge"],
  [/\b(slight|keep|bear|stay)\b.*\bleft\b/, "slight-left"],
  [/\b(slight|keep|bear|stay)\b.*\bright\b/, "slight-right"],
  [/\bleft\b/, "turn-left"],
  [/\bright\b/, "turn-right"],
  [/\b(continue|straight|head)\b/, "straight"],
];

const ASKING = /^(?:please\s+)?(?:(?:can|could) you\s+)?(?:(?:map|take|drive|bring|get|navigate|guide)(?:\s+me)?(?:\s+to)?|(?:(?:show|give)(?:\s+me)?\s+|get(?:\s+me)?\s+)?(?:the\s+)?(?:directions?|route|way|map)\s+(?:to|for|of)|(?:i\s+(?:want|need)\s+to\s+)?go(?:\s+to)?)\s+/i;

/** The place in "map me to Goa" or "directions to Goa". A place said on its own is returned as it is. */
export function placeIn(said: string): string {
  const text = said.trim().replace(/[.?!]+$/, "");
  return text.replace(ASKING, "").replace(/\s+please$/i, "").trim();
}

/** Google may reword its notification at any time, so anything not understood is shown as it was written. */
export function readMapsNotification(n: MapsNotification): Guidance | null {
  const lines = [n.title, n.text].map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return null;
  const distanceM = toMetres(lines.map((l) => l.match(LEADING_DISTANCE)).find(Boolean) ?? null);
  const instruction = lines.map((l) => l.replace(LEADING_DISTANCE, "").trim()).filter(Boolean).join(", ");
  const said = instruction.toLowerCase();
  const maneuver = WORDS.find(([words]) => words.test(said))?.[1] ?? null;
  const hours = n.sub.match(/(\d+)\s*(?:h|hr|hrs|hour|hours)\b/i);
  const minutes = n.sub.match(/(\d+)\s*(?:min|mins|minutes)\b/i);
  return {
    maneuver, distanceM, instruction, summary: n.sub.trim(),
    etaMinutes: hours || minutes ? Number(hours?.[1] ?? 0) * 60 + Number(minutes?.[1] ?? 0) : null,
    remainingM: toMetres(n.sub.match(DISTANCE)),
    arrived: /\b(you have|you've|you) arrived\b|^arrived\b/.test(said),
  };
}
