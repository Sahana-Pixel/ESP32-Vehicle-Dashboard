/**
 * Everything the assistant may do. The model only picks from this list; its answer is
 * checked here before anything happens. Nothing in it can touch the driving of a car.
 */
export const SCREENS = { home: "cluster", route: "navigation", music: "media", navix: "assistant", settings: "settings" } as const;

const MUSIC_KINDS = ["any", "song", "artist", "album", "playlist"] as const;
export type MusicKind = (typeof MUSIC_KINDS)[number];

export type AssistantAction =
  | { name: "navigate"; place: string; from?: string }
  | { name: "set_start"; place: string }
  | { name: "clear_destination" }
  | { name: "play_music"; query: string; kind: MusicKind; app: string }
  | { name: "pause_music" }
  | { name: "next_song" }
  | { name: "previous_song" }
  | { name: "set_volume"; level: number }
  | { name: "set_speaker"; where: "car" | "phone" }
  | { name: "read_messages" }
  | { name: "send_message"; contact: string; text: string }
  | { name: "voice_note"; contact: string }
  | { name: "call_person"; contact: string }
  | { name: "answer_call"; accept: boolean }
  | { name: "open_app"; app: string }
  | { name: "open_screen"; screen: keyof typeof SCREENS }
  | { name: "set_theme"; theme: string }
  | { name: "set_brightness"; level: number };

const text = (description: string) => ({ type: "string", description });
const level = (description: string) => ({ type: "integer", minimum: 0, maximum: 100, description });
const tool = (name: AssistantAction["name"], description: string, properties: Record<string, object> = {}, required = Object.keys(properties)) =>
  ({ type: "function", function: { name, description, parameters: { type: "object", properties, required } } });

export const assistantTools = (themes: string[]) => [
  tool("navigate", "Start directions to a place, with Google Maps on the phone.", { place: text("The place, as the driver named it"), from: text("Starting place, only if the driver named one") }, ["place"]),
  tool("set_start", "Change where the route map on the car display starts from, when no destination is named.", { place: text("The starting place, as the driver named it") }),
  tool("clear_destination", "Forget the destination on the car display."),
  tool("play_music", "Play or resume music on the phone. Give a query only for something certain.", {
    query: text("Exact name of the song, artist, album or playlist"), kind: { type: "string", enum: MUSIC_KINDS }, app: text("Music app, only if named"),
  }, []),
  tool("pause_music", "Pause the music."),
  tool("next_song", "Skip to the next song."),
  tool("previous_song", "Go back to the previous song."),
  tool("set_volume", "Set the phone's music volume.", { level: level("0 to 100") }),
  tool("set_speaker", "Choose where the phone's sound plays: the car's speaker or the phone's own.", { where: { type: "string", enum: ["car", "phone"] } }),
  tool("read_messages", "Show the newest messages from the phone."),
  tool("send_message", "Prepare a WhatsApp message or reply. The display reads it out and asks the driver before anything is sent, so never ask for confirmation yourself. If the driver didn't say what to write, ask instead.", {
    contact: text("Name as spoken, or 'latest' for whoever wrote last"), text: text("The message, written as the driver would send it"),
  }),
  tool("voice_note", "Open someone's WhatsApp chat so the driver can record a voice note.", { contact: text("Name as spoken") }),
  tool("call_person", "Phone someone.", { contact: text("Name as spoken") }),
  tool("answer_call", "Answer, decline or end the phone call shown now.", { accept: { type: "boolean", description: "true to answer" } }),
  tool("open_app", "Open an app on the phone.", { app: text("The app's name") }),
  tool("open_screen", "Open a screen on the car display.", { screen: { type: "string", enum: Object.keys(SCREENS) } }),
  tool("set_theme", "Change the car display's colours.", { theme: { type: "string", enum: themes } }),
  tool("set_brightness", "Set the car display's brightness.", { level: level("40 to 100") }),
];

/** Turns one call from the model into a safe action, or null if it is not exactly one of ours. */
export function readAction(name: string, args: unknown, themes: string[]): AssistantAction | null {
  const a = (typeof args === "object" && args !== null ? args : {}) as Record<string, unknown>;
  const str = (key: string, max: number) => (typeof a[key] === "string" ? (a[key] as string).replace(/\s+/g, " ").trim().slice(0, max) : "");
  const num = (low: number) => (Number.isFinite(Number(a.level)) && a.level !== null && a.level !== "" ? Math.round(Math.min(100, Math.max(low, Number(a.level)))) : null);
  switch (name) {
    case "clear_destination": case "pause_music": case "next_song": case "previous_song": case "read_messages": return { name };
    case "navigate": { const place = str("place", 120); return place ? { name, place, from: str("from", 120) } : null; }
    case "set_start": { const place = str("place", 120); return place ? { name, place } : null; }
    case "play_music": return { name, query: str("query", 80), kind: MUSIC_KINDS.find((k) => k === a.kind) ?? "any", app: str("app", 40) };
    case "set_volume": { const level = num(0); return level === null ? null : { name, level }; }
    case "set_speaker": return a.where === "car" || a.where === "phone" ? { name, where: a.where } : null;
    case "set_brightness": { const level = num(40); return level === null ? null : { name, level }; }
    case "send_message": { const said = str("text", 200); const contact = str("contact", 60); return said ? { name, contact: contact.toLowerCase() === "latest" ? "" : contact, text: said } : null; }
    case "voice_note": case "call_person": { const contact = str("contact", 60); return contact ? { name, contact } : null; }
    case "answer_call": return typeof a.accept === "boolean" ? { name, accept: a.accept } : null;
    case "open_app": { const app = str("app", 40); return app ? { name, app } : null; }
    case "open_screen": { const screen = str("screen", 20).toLowerCase(); return Object.prototype.hasOwnProperty.call(SCREENS, screen) ? { name, screen: screen as keyof typeof SCREENS } : null; }
    case "set_theme": { const theme = themes.find((t) => t.toLowerCase() === str("theme", 40).toLowerCase()); return theme ? { name, theme } : null; }
    default: return null;
  }
}
