/**
 * @cluster/ai-assistant — assistant persona ("Nova"), local deterministic
 * intents and the Groq prompt builder.
 *
 * Rules enforced here:
 *  - Vehicle facts come ONLY from the supplied VehicleState. If a value is
 *    null the assistant says it is unavailable and names the data source.
 *    It never invents a reading.
 *  - Known vehicle/media/navigation commands are answered locally; the
 *    backend only calls Groq for general questions.
 */
import {
  WARNING_LABELS,
  type AssistantMood,
  type InfotainmentCommand,
  type InfotainmentState,
  type NavigationState,
  type VehicleState,
  type WarningCode,
} from "@cluster/shared";

export const ASSISTANT_NAME = "Nova";

export interface AssistantContext {
  vehicle: VehicleState;
  navigation: NavigationState;
  infotainment: InfotainmentState;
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
  dataSource: VehicleState["dataSource"];
}

const fmtDistance = (m: number | null) =>
  m === null ? null : m < 1000 ? `${Math.round(m)} metres` : `${(m / 1000).toFixed(1)} kilometres`;

function unavailable(what: string, ctx: AssistantContext): AssistantResponse {
  return {
    text: `I can't report the ${what} right now — that data is unavailable (source: ${ctx.vehicle.dataSource}). I won't guess a reading.`,
    source: "local",
    mood: "warning",
    dataSource: ctx.vehicle.dataSource,
  };
}

/** Returns null when no local intent matches (caller may try Groq). */
export function handleLocalIntent(raw: string, ctx: AssistantContext): AssistantResponse | null {
  const msg = raw.toLowerCase().trim();
  const v = ctx.vehicle;
  const local = (text: string, mood: AssistantMood = "happy", action?: AssistantResponse["action"]): AssistantResponse =>
    ({ text, source: "local", mood, action, dataSource: v.dataSource });

  if (/\b(fuel|petrol|diesel)\b/.test(msg)) {
    if (v.fuelPercent === null) return unavailable("fuel level", ctx);
    const src = v.dataSource === "simulated" ? " (simulated data)" : "";
    return local(v.fuelPercent <= 20
      ? `You're down to about ${v.fuelPercent}% fuel${src} — worth finding a pump soon.`
      : `You've got around ${v.fuelPercent}% fuel remaining${src}. You're good to go!`);
  }

  if (/\b(battery|charge)\b/.test(msg)) {
    if (v.batteryPercent === null) return unavailable("battery level", ctx);
    const volts = v.batteryVoltage !== null ? `, system voltage about ${v.batteryVoltage.toFixed(1)} volts` : "";
    return local(`Your battery is currently at about ${v.batteryPercent}%${volts}.`);
  }

  if (/\b(speed|fast|km\/h|kmph)\b/.test(msg)) {
    return local(`You're travelling at about ${v.speedKmh} kilometres per hour.`);
  }

  if (/\b(next turn|navigation|navigate|directions?|where.*go|route)\b/.test(msg)) {
    const n = ctx.navigation;
    if (n.status === "arrived") return local(`You've arrived at ${n.destination}.`);
    if (n.status === "idle") return local("Navigation isn't active right now. Set a destination and I'll guide you.");
    const dist = fmtDistance(n.distanceToNextManeuver);
    return local(`Next up: ${n.currentInstruction}${dist ? ` in ${dist}` : ""}. Destination: ${n.destination}, roughly ${n.etaMinutes ?? "?"} minutes away.`);
  }

  // --- Phone-bridge actions: WhatsApp replies, open music/maps apps ---
  // These are *prepared* by Nova and executed by the companion phone bridge
  // (Android notification-reply for WhatsApp, deep links for apps). Nova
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
        `Prepared a WhatsApp reply for ${contact}: "${message}". I'll hand it to your phone's reply bridge — it sends only when WhatsApp shows that conversation's notification reply action.`,
        "happy",
        { type: "whatsapp-reply", contact, message },
      );
    }
  }

  if (/\b(open|launch|start)\b.*\b(maps|google maps|navigation)\b/.test(msg)) {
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
    const wantPause = /\b(pause|stop)\b/.test(msg);
    return local(
      wantPause ? "Paused." : `Playing ${ctx.infotainment.trackTitle}.`,
      "happy",
      wantPause ? "pause" : "play",
    );
  }
  if (/\b(next|previous|prev)\b.*\b(song|track)\b|\bskip\b/.test(msg)) {
    const next = /\bnext|skip\b/.test(msg);
    return local(next ? "Skipping to the next track." : "Going back to the previous track.", "happy", next ? "next" : "previous");
  }
  const volMatch = msg.match(/volume\s*(?:to\s*)?(\d{1,3})/);
  if (volMatch) {
    const volume = Math.max(0, Math.min(100, parseInt(volMatch[1], 10)));
    return local(`Setting volume to ${volume}%.`, "happy", { type: "volume", volume });
  }
  if (/\bvolume\b/.test(msg)) {
    return local(`Volume is at ${ctx.infotainment.volume}%.`);
  }

  if (/\b(warning|warn|alert|mean|why)\b/.test(msg) || /\b(what.*wrong)\b/.test(msg)) {
    if (v.warnings.length === 0) return local("No active warnings right now. Everything looks healthy.");
    const names = v.warnings.map((w: WarningCode) => WARNING_LABELS[w]).join(", ");
    const hint = v.warnings.includes("low-fuel")
      ? " The low-fuel light means the tank is at 20% or less — refuel soon."
      : v.warnings.includes("sensor-fault")
        ? " A sensor fault means I can't trust the affected readings, so I'm showing them as unavailable."
        : "";
    return { ...local(`Active warnings: ${names}.${hint}`), mood: "warning" };
  }

  if (/\b(status|health|overview|report)\b/.test(msg)) {
    const fuel = v.fuelPercent === null ? "unavailable" : `${v.fuelPercent}%`;
    const batt = v.batteryPercent === null ? "unavailable" : `${v.batteryPercent}%`;
    return local(`Status report — speed ${v.speedKmh} km/h, fuel ${fuel}, battery ${batt}, odometer ${v.odometerKm.toFixed(1)} km. Data source: ${v.dataSource}.`);
  }

  if (/\b(hello|hi|hey)\b/.test(msg)) {
    return local(`Hey there, I'm ${ASSISTANT_NAME}. Ask me about fuel, battery, navigation or music.`);
  }

  return null;
}

export function buildGroqMessages(message: string, ctx: AssistantContext): { role: string; content: string }[] {
  const v = ctx.vehicle;
  const facts = [
    `speed=${v.speedKmh} km/h`,
    `fuel=${v.fuelPercent === null ? "unavailable" : `${v.fuelPercent}%`}`,
    `battery=${v.batteryPercent === null ? "unavailable" : `${v.batteryPercent}%`}`,
    `warnings=${v.warnings.length ? v.warnings.join(",") : "none"}`,
    `navigation=${ctx.navigation.currentInstruction} (in ${ctx.navigation.distanceToNextManeuver ?? "?"} m), destination=${ctx.navigation.destination}`,
    `music=${ctx.infotainment.trackTitle} by ${ctx.infotainment.artist}, playing=${ctx.infotainment.isPlaying}`,
    `dataSource=${v.dataSource}`,
  ].join("; ");
  return [
    {
      role: "system",
      content:
        `You are ${ASSISTANT_NAME}, a friendly in-car companion on a vehicle instrument cluster. ` +
        `Keep answers to 1-3 short spoken-friendly sentences. Use ONLY these live facts and never invent readings: ${facts}. ` +
        `If a fact is unavailable, say so plainly. Do not claim you performed an action unless told you did.`,
    },
    { role: "user", content: message },
  ];
}

export function offlineFallback(): AssistantResponse {
  return {
    text: "I'm offline right now, so I can only help with basic vehicle questions — try asking about fuel, battery, speed, the next turn, or music.",
    source: "fallback",
    mood: "warning",
    dataSource: "unavailable",
  };
}
