/**
 * @cluster/ai-assistant — assistant persona ("NAVIX"), local deterministic
 * intents and the Groq prompt builder.
 *
 * Rules enforced here:
 *  - Route, music, fuel and battery facts come ONLY from the supplied state. Nothing is invented.
 *  - Known media/navigation commands are answered locally; the
 *    backend only calls Groq for general questions.
 */
import {
  BATTERY_LOW,
  FUEL_LOW,
  KM_PER_LITRE,
  TANK_LITRES,
  fuelLeft,
  type AssistantMood,
  type CarInputs,
  type InfotainmentCommand,
  type InfotainmentState,
  type NavigationState,
} from "@cluster/shared";

export { assistantTools, readAction, SCREENS, type MusicKind, type AssistantAction } from "./actions";

export const ASSISTANT_NAME = "NAVIX";

export interface AssistantContext {
  navigation: NavigationState;
  infotainment: InfotainmentState;
  inputs?: CarInputs;
}

export interface AssistantResponse {
  text: string;
  source: "local" | "groq" | "fallback";
  mood: AssistantMood;
  /** Action the caller (dashboard/phone bridge) should execute, if any. */
  action?:
    | InfotainmentCommand
    | { type: "volume"; volume: number }
    | { type: "whatsapp-reply"; contact: string; message: string }
    | { type: "open-url"; url: string; label: string };
}

const fmtDistance = (m: number | null) =>
  m === null ? null : m < 1000 ? `${Math.round(m)} metres` : `${(m / 1000).toFixed(1)} kilometres`;

/** Returns null when no local intent matches (caller may try Groq). */
const POLITE = /^(?:(?:hey|ok|navix|nova|please|can you|could you|i want to|i wanna)[\s,]+)*/;
const QUICK = /^(?:play|pause|resume|stop|skip|next|previous)(?: (?:the|this|my))?(?: (?:music|song|track))?[.!]?$/;
const COMMAND = /^(?:open|launch|start|play|pause|resume|stop|skip|set|turn|make|change|switch|send|tell|text|message|whatsapp|reply|respond|call|ring|answer|decline|end|take|go|drive|navigate|find|cancel|clear|read|show|put|record|raise|lower|increase|decrease|mute|use|move)\b/;
/** True when the words ask for something to be done that needs understanding, not just a fact or a plain "pause". */
export function wantsAction(raw: string): boolean {
  const said = raw.toLowerCase().trim().replace(POLITE, "");
  return COMMAND.test(said) && !QUICK.test(said);
}

const ADDRESSED = /\b(?:reply|respond|message|text|whatsapp|send|tell|write)\s+(?:an?\s+)?(?:(?:message|reply|whatsapp|text)\s+)?(?:to\s+)?([\p{L}\p{M}]+)/iu;
const NOT_A_NAME = /^(?:this|that|them|him|her|the|it|back|saying|say|i|i'm|im|we|yes|no|ok|okay|a|an|on|in|with|and|to|person|message|reply|please|my|me)$/i;
/** The name in "reply to Sara…", or "" when nobody is named. A named person must never be swapped for the last sender. */
export function namedPerson(raw: string): string {
  const word = raw.match(ADDRESSED)?.[1] ?? "";
  return NOT_A_NAME.test(word) ? "" : word;
}

const YES = /\b(?:yes|yeah|yep|yup|haan|sure|okay|ok|send|confirm|correct|go ahead|do it)\b/g;
const NO = /\b(?:no|nope|nah|don'?t|do not|cancel|stop|never ?mind|wait)\b/g;
const FILLER = /\b(?:please|navix|it|now|that|the|message|send|to|them|him|her)\b/g;
/** The answer to "Shall I send it?". Null unless every word fits, so nothing is sent on a guess. */
export function yesOrNo(raw: string): "yes" | "no" | null {
  const said = raw.toLowerCase().replace(/’/g, "'");
  const answer = said.search(NO) >= 0 ? "no" : said.search(YES) >= 0 ? "yes" : null;
  const left = said.replace(answer === "no" ? NO : YES, " ").replace(FILLER, " ").replace(/[^\p{L}\p{N}]/gu, "");
  return left ? null : answer;
}

export function handleLocalIntent(raw: string, ctx: AssistantContext): AssistantResponse | null {
  const msg = raw.toLowerCase().trim();
  const local = (text: string, mood: AssistantMood = "happy", action?: AssistantResponse["action"]): AssistantResponse =>
    ({ text, source: "local", mood, action });

  // "Navigate to Panaji" asks for something to be done, so it is left to the assistant's actions.
  if (/\b(next turn|navigation|directions?|where (am i|are we) going|route)\b/.test(msg) && !/\b(to|clear|cancel|stop|end|forget|open)\b/.test(msg)) {
    const n = ctx.navigation;
    if (n.status === "arrived") return local(`You've arrived at ${n.destination}.`);
    if (n.status === "idle") return local(n.destination ? `You're going to ${n.destination}. I can show it on the map.` : "No destination is set. Type one on the Route screen or send it from the phone app.");
    const dist = fmtDistance(n.distanceToNextManeuver);
    return local(`Next up: ${n.currentInstruction}${dist ? ` in ${dist}` : ""}. Destination: ${n.destination}, roughly ${n.etaMinutes ?? "?"} minutes away.`);
  }

  // "How much fuel is left?", but not "find a petrol pump" or "how is my phone battery".
  const asksRange = /\b(how far can (i|we)|how (many|much) (more )?(km|kms|kilomet(er|re)s|lit(er|re)s)( (can|do|are)| (is )?left|$)|(my|the|driving|fuel|remaining) range|range (is )?left|distance (is )?left on)\b/.test(msg);
  const asksLevel = asksRange || /\b(how much|how is|how's|level|left|low|status|check|enough|what|my)\b/.test(msg) || /^(fuel|battery)\W*$/.test(msg);
  if (asksLevel && !/\b(pump|station|bunk|price|cost|phone|type|find|near(est|by)?|why|save|economy)\b/.test(msg)) {
    const fuel = ctx.inputs?.fuel ?? null;
    const battery = ctx.inputs?.battery ?? null;
    const said: string[] = [];
    let low = false;
    if (asksRange || /\b(fuel|petrol|diesel|tank)\b/.test(msg)) {
      low = fuel === null || fuel <= FUEL_LOW;
      said.push(fuel === null ? "The fuel input isn't connected, so I can't tell." : `Fuel is at ${fuel}%, about ${fuelLeft(fuel).litres} litres. That's roughly ${fuelLeft(fuel).km} kilometres.${low ? " That's low, so fill up soon." : ""}`);
    }
    if (/\bbattery\b/.test(msg)) {
      const weak = battery === null || battery < BATTERY_LOW;
      low = low || weak;
      said.push(battery === null ? "The battery input isn't connected, so I can't tell." : `The battery is at ${battery.toFixed(1)} volts.${weak ? " That's low." : ""}`);
    }
    if (said.length) return local(said.join(" "), low ? "warning" : "happy");
  }

  // --- Phone-bridge actions: WhatsApp replies, open music/maps apps ---
  // These are *prepared* by NAVIX and executed by the companion phone bridge
  // (Android notification-reply for WhatsApp, deep links for apps). NAVIX
  // never claims an action ran unless the bridge confirms it.
  const waPatterns = [
    /(?:reply|respond) to ([a-z][a-z ]*?)(?: saying|:)\s*(.+)$/,
    /send (?:a )?(?:whatsapp |wa )?(?:message )?to ([a-z][a-z ]*?)(?: saying|:)\s*(.+)$/,
    /whatsapp ([a-z][a-z ]*?)(?: saying|:)\s*(.+)$/,
    /message ([a-z][a-z ]*?)(?: saying|:)\s*(.+)$/,
  ];
  for (const re of waPatterns) {
    const m = msg.match(re);
    if (m) {
      const contact = m[1]
        .trim()
        .replace(/\s+on whatsapp\s*$/, "")
        .replace(/\bwhatsapp\b/g, "")
        .replace(/\b(saying|that)\s*$/g, "")
        .trim();
      const message = m[2].trim();
      return local(
        `Here's your reply to ${contact}: "${message}". It isn't sent until you confirm it.`,
        "happy",
        { type: "whatsapp-reply", contact, message },
      );
    }
  }

  if (/\b(open|launch|start)\b.*\b(maps|google maps|navigation)\b/.test(msg)) {
    if (!ctx.navigation.destination) return local("Set a destination first, then I can open the map.");
    const url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(ctx.navigation.destination)}`;
    return local(`Opening Google Maps directions to ${ctx.navigation.destination}.`, "happy", {
      type: "open-url", url, label: "Google Maps",
    });
  }

  const appUrls: Record<string, string> = {
    youtube: "https://music.youtube.com",
    spotify: "https://open.spotify.com",
    "music app": "https://music.youtube.com",
  };
  const appMatch = msg.match(/\b(?:open|launch|start|play)\s+(youtube|spotify|music app)\b/);
  if (appMatch) {
    return local(`Opening ${appMatch[1]} for you.`, "happy", {
      type: "open-url", url: appUrls[appMatch[1]], label: appMatch[1],
    });
  }
  if (/\bopen\b/.test(msg) && /\bapp\b/.test(msg)) {
    return local("I can open Google Maps and the music apps I know (YouTube Music, Spotify) from here. Other apps can be opened from the companion phone app's app list.");
  }

  if (/\b(play|pause|resume|stop)\b.*\bmusic\b|\bplay\b|\bpause\b/.test(msg) && /\b(music|song|track|pause|play|resume)\b/.test(msg)) {
    if (!ctx.infotainment.trackTitle) return local("No music is connected to the car display yet.", "warning");
    const wantPause = /\b(pause|stop)\b/.test(msg);
    return local(
      wantPause ? "Paused." : `Playing ${ctx.infotainment.trackTitle}.`,
      "happy",
      wantPause ? "pause" : "play",
    );
  }
  if (/\b(next|previous|prev)\b.*\b(song|track)\b|\bskip\b/.test(msg)) {
    if (!ctx.infotainment.trackTitle) return local("No music is connected to the car display yet.", "warning");
    const next = /\bnext|skip\b/.test(msg);
    return local(next ? "Skipping to the next track." : "Going back to the previous track.", "happy", next ? "next" : "previous");
  }
  const volMatch = msg.match(/volume\s*(?:to\s*)?(\d{1,3})/);
  if (volMatch) {
    const volume = Math.max(0, Math.min(100, parseInt(volMatch[1], 10)));
    return local(`Setting volume to ${volume}%.`, "happy", { type: "volume", volume });
  }
  if (/\bvolume\b/.test(msg) && !/\b(set|to|up|down|turn|raise|lower|increase|decrease|mute)\b/.test(msg)) {
    return local(`Volume is at ${ctx.infotainment.volume}%.`);
  }

  if (/^(hello|hi|hey)[\s,!.]*(there|navix|nova)?[\s!.]*$/.test(msg)) {
    return local(`Hey there, I'm ${ASSISTANT_NAME}. Tell me where to go, what to play or who to message.`);
  }

  return null;
}

export type ChatTurn = { role: "user" | "assistant"; content: string };

/** `history` is the chat so far, oldest first, so follow-up questions make sense. */
export function buildGroqMessages(message: string, ctx: AssistantContext, history: ChatTurn[] = [], canAct = false): { role: string; content: string }[] {
  const facts = [
    ctx.navigation.status === "idle"
      ? `navigation=no turn-by-turn directions, destination=${ctx.navigation.destination || "none"}`
      : `navigation=${ctx.navigation.currentInstruction} (in ${ctx.navigation.distanceToNextManeuver ?? "?"} m), destination=${ctx.navigation.destination}`,
    ctx.infotainment.trackTitle ? `music=${ctx.infotainment.trackTitle} by ${ctx.infotainment.artist}, playing=${ctx.infotainment.isPlaying}, volume=${ctx.infotainment.volume}%` : "music=none connected",
    `fuel=${ctx.inputs?.fuel != null ? `${ctx.inputs.fuel}%, about ${fuelLeft(ctx.inputs.fuel).litres} litres, estimated range ${fuelLeft(ctx.inputs.fuel).km} km (assumes a ${TANK_LITRES} litre tank and ${KM_PER_LITRE} km per litre)` : "not connected"}`,
    `car battery=${ctx.inputs?.battery != null ? `${ctx.inputs.battery} V` : "not connected"}`,
  ].join("; ");
  return [
    {
      role: "system",
      content:
        `You are ${ASSISTANT_NAME}, a friendly companion on a dashboard display that is linked to the driver's phone. ` +
        `Keep answers to 1-3 short spoken-friendly sentences. For the route, music, fuel, range or battery, use ONLY these live facts and never invent anything: ${facts}. The display has no other sensors, so it can't know speed or anything else about the car. The range is only an estimate, so say "about". ` +
        `If a fact is unavailable, say so plainly. ${canAct
          ? "When the driver tells you to do something, call the matching tool every time, even if it was done before. Never write that you did it: the display reports the result. \"This person\", \"them\" or a plain \"reply\" without any name means whoever wrote last: use the contact 'latest' and don't ask who. If a name is given, always use that name. Keep names of people, songs and playlists exactly as given. If no tool fits, say you can't do that. You can never control the driving of the car."
          : "You can only talk: never claim you performed an action."} ` +
        `Answer everything else, such as places, general knowledge or car advice, helpfully from what you know. ` +
        `You have no live information, so for today's weather, traffic, prices or news say you can't check. Plain text only, no markdown.`,
    },
    ...history,
    { role: "user", content: message },
  ];
}

export function offlineFallback(): AssistantResponse {
  return {
    text: "I'm offline right now, so I can only help with your route, music, fuel and battery.",
    source: "fallback",
    mood: "warning",
  };
}
