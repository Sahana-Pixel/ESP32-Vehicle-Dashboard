import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { NavigationSimulator, placeIn, readMapsNotification } from "@cluster/navigation";
import { ASSISTANT_NAME, assistantTools, buildGroqMessages, handleLocalIntent, readAction, SCREENS, namedPerson, wantsAction, yesOrNo, type AssistantAction, type AssistantResponse } from "@cluster/ai-assistant";
import { Cover, NovaFace, PlacePin, TurnSign, type FaceMood } from "./components/Art";
import { Glide, Segmented, Switch } from "./components/Controls";
import { Gauges } from "./components/Gauges";
import Icon from "./components/Icons";
import { Keyboard } from "./components/Keyboard";
import { CallBanner, MapsArrow, MessageBanner, type PhoneApps, type PhoneMessage } from "./components/Phone";
import {
  BATTERY_LOW,
  FUEL_LOW,
  fuelLeft,
  type AssistantMessage,
  type AssistantMood,
  type CarInputs,
  type ClusterCommand,
  type InfotainmentState,
  type NavigationState,
} from "@cluster/shared";

type Screen = "cluster" | "navigation" | "media" | "assistant" | "settings";

/** The demo only runs when asked for: Settings, Data, or the simulator app. */
const TRACKS = [
  { trackTitle: "Midnight Drive", artist: "Cluster Tapes" },
  { trackTitle: "Konkan Coastline", artist: "Sunset Loops" },
  { trackTitle: "Goa Highway Mix", artist: "Roadside Radio" },
];

function hexToRgb(h: string): [number, number, number] {
  const m = h.replace("#", "");
  const n = parseInt(m.length === 3 ? m.split("").map((c) => c + c).join("") : m, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mixHex(a: string, b: string, t: number): string {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("");
}
function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const metres = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`);
const percent = (v: number | null) => (v === null ? "No sensor" : `${Math.round(v)}%`);

interface Theme {
  id: string;
  name: string;
  vars: Record<string, string>;
}

// Each theme takes its colour from a class of Indian road sign.
const theme = (id: string, name: string, c: { bg: string; panel: string; ink: string; field: string; mark?: string }): Theme => {
  const fieldInk = luminance(c.field) > 0.36 ? "#14181a" : "#ffffff";
  return {
    id, name,
    vars: {
      "--bg": c.bg, "--panel": c.panel, "--ink": c.ink,
      "--line": mixHex(c.bg, c.ink, 0.18), "--muted": mixHex(c.ink, c.bg, 0.3),
      "--field": c.field, "--field-ink": fieldInk,
      "--deep": mixHex(c.field, "#000000", 0.42), "--mark": c.mark ?? "#ffffff",
    },
  };
};
const THEMES: Theme[] = [
  theme("highway", "Highway green", { bg: "#17191b", panel: "#25282b", ink: "#f4f5f2", field: "#0a6148", mark: "#ffcf33" }),
  theme("daylight", "Daylight", { bg: "#f3f4f0", panel: "#e2e5de", ink: "#15181a", field: "#0a6148", mark: "#ffcf33" }),
  theme("city", "City blue", { bg: "#15181d", panel: "#23272e", ink: "#f3f5f7", field: "#1c4f94", mark: "#ffcf33" }),
  theme("heritage", "Heritage brown", { bg: "#1b1816", panel: "#2b2623", ink: "#f7f3ee", field: "#70391d", mark: "#ffd98c" }),
];

type SettingsTab = "theme" | "display" | "connections" | "data";
const SETTINGS_TABS: [SettingsTab, string][] = [
  ["theme", "Theme"], ["display", "Display"], ["connections", "Connections"], ["data", "Data"],
];

const NAV_ITEMS: { id: Screen; label: string; icon: string }[] = [
  { id: "cluster", label: "Home", icon: "homeF" },
  { id: "navigation", label: "Route", icon: "navF" },
  { id: "media", label: "Music", icon: "musicF" },
  { id: "assistant", label: ASSISTANT_NAME, icon: "nova" },
  { id: "settings", label: "Settings", icon: "gearF" },
];

const QUICK_ASKS: [string, string][] = [
  ["My route", "What's my route?"],
  ["My range", "How far can I go?"],
  ["Play music", "Play some music"],
  ["Next song", "Next song"],
  ["My messages", "Read my messages"],
];

/** Why the internet assistant could not answer, as the launcher reports it. */
const ASK_PROBLEMS: Record<string, string> = {
  key: "The internet assistant isn't set up on this display, or its key stopped working.",
  busy: "The internet assistant is busy. Try again in a minute.",
  offline: "I can't reach the internet right now.",
  failed: "The internet assistant couldn't answer that. Try again.",
};

const TRACK_LEN = 212;

/** What the phone says about something it was asked. Text holds what it heard. */
interface PhoneResult { ok: boolean; why: string; text?: string }

interface SimMessage {
  advanceNavigation?: boolean;
  resetNavigation?: boolean;
}

interface CustomColors { bg: string; panel: string; ink: string; accent: string }
const DEFAULT_CUSTOM: CustomColors = { bg: "#1a1a1c", panel: "#2a2a2d", ink: "#f5f5f5", accent: "#a3324a" };

const readJson = <T,>(key: string, fallback: T): T => {
  try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
};

/** A message read out to the driver, not sent yet. "to" is missing when the person hasn't written lately. */
interface PendingMessage { to: PhoneMessage | null; name: string; text: string }

export default function App() {
  const navRef = useRef<NavigationSimulator | undefined>(undefined);
  if (!navRef.current) navRef.current = new NavigationSimulator();

  const [now, setNow] = useState(() => new Date());
  const [screen, setScreen] = useState<Screen>("cluster");
  const [demo, setDemo] = useState(() => new URLSearchParams(window.location.search).has("demo"));
  const [brightness, setBrightness] = useState(100);
  const [trackIdx, setTrackIdx] = useState(0);
  const [demoInfo, setInfo] = useState<InfotainmentState>({
    trackTitle: "", artist: "",
    isPlaying: false,
    volume: 60,
    source: "none",
    audioDeviceName: null,
    audioConnected: false,
  });
  const [mood, setMood] = useState<AssistantMood>("idle");
  const [messages, setMessages] = useState<AssistantMessage[]>([
    { role: "assistant", text: `Hi, I'm ${ASSISTANT_NAME}. Tell me what to do, or ask me anything.`, source: "local", at: Date.now() },
  ]);
  const [draft, setDraft] = useState("");
  const [backendUrl, setBackendUrl] = useState(
    () => localStorage.getItem("backendUrl") || import.meta.env.VITE_BACKEND_URL || "http://localhost:8080",
  );
  const [backendState, setBackendState] = useState<"unknown" | "online" | "offline">("unknown");
  // v4: road-sign themes. Older theme ids no longer exist, so start from the default.
  const [themeId, setThemeId] = useState(() => (localStorage.getItem("clusterThemeV") === "4" && localStorage.getItem("clusterTheme")) || "highway");
  const [customColors, setCustomColors] = useState<CustomColors>(() => readJson("clusterCustomTheme4", DEFAULT_CUSTOM));
  const allThemes = useMemo(
    () => [...THEMES, theme("custom", "My theme", { ...customColors, field: customColors.accent })],
    [customColors],
  );
  const themeNames = allThemes.map((t) => t.name);
  const active = allThemes.find((t) => t.id === themeId) ?? THEMES[0];
  const [usePhoto, setUsePhoto] = useState(() => localStorage.getItem("clusterPhoto") === "1");
  const [sceneImage, setSceneImage] = useState<string | null>(() => localStorage.getItem("clusterSceneImage"));
  const [sceneMsg, setSceneMsg] = useState("");
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("theme");
  const [routeView, setRouteView] = useState<"steps" | "map">("steps");
  const chatRef = useRef<HTMLDivElement>(null);
  // Fixed 800x480 design canvas, scaled uniformly to whatever screen it runs on.
  // On the Pi (?fill) each direction scales separately, so no edge is left empty.
  const fitScale = () => {
    const x = window.innerWidth / 800;
    const y = window.innerHeight / 480;
    return new URLSearchParams(window.location.search).has("fill") ? `${x}, ${y}` : String(Math.min(x, y));
  };
  const [uiScale, setUiScale] = useState(fitScale);
  useEffect(() => {
    const onResize = () => setUiScale(fitScale());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  useEffect(() => { localStorage.setItem("clusterThemeV", "4"); }, []);
  useEffect(() => { localStorage.setItem("clusterCustomTheme4", JSON.stringify(customColors)); }, [customColors]);
  useEffect(() => { localStorage.setItem("clusterPhoto", usePhoto ? "1" : "0"); }, [usePhoto]);
  const onSceneUpload = (file: File | undefined) => {
    if (!file) return;
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      // Downscale so it fits in localStorage and stays light on the Pi.
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      const data = c.toDataURL("image/jpeg", 0.85);
      URL.revokeObjectURL(url);
      setSceneImage(data);
      setUsePhoto(true);
      try { localStorage.setItem("clusterSceneImage", data); setSceneMsg("Saved."); }
      catch { setSceneMsg("This picture is too large to keep after a restart."); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); setSceneMsg("Could not read that image."); };
    img.src = url;
  };
  const [autoNavView, setAutoNavView] = useState(() => localStorage.getItem("clusterAutoNav") !== "0");
  const [trackPos, setTrackPos] = useState(0);
  useEffect(() => { setTrackPos(0); }, [trackIdx]);
  useEffect(() => {
    if (!demoInfo.isPlaying) return;
    const id = window.setInterval(() => setTrackPos((p) => (p + 1) % TRACK_LEN), 1000);
    return () => window.clearInterval(id);
  }, [demoInfo.isPlaying]);
  const [mapDest, setMapDest] = useState("");
  const [mapDraft, setMapDraft] = useState(mapDest);

  useEffect(() => { localStorage.setItem("clusterTheme", themeId); }, [themeId]);
  useEffect(() => { localStorage.setItem("clusterAutoNav", autoNavView ? "1" : "0"); }, [autoNavView]);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  // The demo route moves along as if driving at 42 km/h.
  useEffect(() => {
    setInfo((p) => ({ ...p, ...(demo ? TRACKS[0] : { trackTitle: "", artist: "" }), isPlaying: false }));
    setTrackIdx(0);
    if (!demo) return;
    const id = setInterval(() => navRef.current!.tick(1, 42), 1000);
    return () => clearInterval(id);
  }, [demo]);

  // Simulator app (apps/simulator) drives this dashboard over BroadcastChannel.
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel("vehicle-sim");
    ch.onmessage = (ev: MessageEvent<SimMessage>) => {
      const m = ev.data ?? {};
      setDemo(true);
      if (m.advanceNavigation) navRef.current!.advance();
      if (m.resetNavigation) navRef.current!.reset();
    };
    return () => ch.close();
  }, []);

  // Answers to spoken questions are read aloud by the phone.
  const [aloud, setAloud] = useState(() => localStorage.getItem("clusterAloud") !== "0");
  useEffect(() => { localStorage.setItem("clusterAloud", aloud ? "1" : "0"); }, [aloud]);
  const [link, setLink] = useState<{ bluetooth: boolean; phone: boolean; inputs?: CarInputs; sound?: { state: "none" | "pairing" | "paired" | "on"; name: string }; apps?: PhoneApps | null }>({ bluetooth: false, phone: false });
  const linkNow = useRef(link);
  linkNow.current = link;
  const apps = demo ? null : link.apps ?? null;
  // The display has no GPS. The route starts where the phone is, or else from a place the driver gives, kept for next time.
  const [mapFrom, setMapFrom] = useState(() => localStorage.getItem("clusterMapFrom") ?? "");
  const [fromDraft, setFromDraft] = useState(mapFrom);
  const [editFrom, setEditFrom] = useState(false);
  // True when the driver chose a start for this trip, which then wins over the phone's own place.
  const [fromPicked, setFromPicked] = useState(false);
  const here = apps?.where ?? null;
  const [drawnFrom, setDrawnFrom] = useState<{ lat: number; lng: number; at: number } | null>(null);
  // Drawing the map again takes a moment, so it waits for a real move.
  useEffect(() => {
    if (!here) { setDrawnFrom(null); return; }
    setDrawnFrom((old) => {
      if (!old) return { ...here, at: Date.now() };
      const north = (here.lat - old.lat) * 111;
      const east = (here.lng - old.lng) * 111 * Math.cos((here.lat * Math.PI) / 180);
      return Math.hypot(north, east) > 0.3 && Date.now() - old.at > 30000 ? { ...here, at: Date.now() } : old;
    });
  }, [here?.lat, here?.lng]);
  const live = drawnFrom && !fromPicked ? `${drawnFrom.lat},${drawnFrom.lng}` : "";
  const mapStart = live || mapFrom;
  useEffect(() => { localStorage.setItem("clusterMapFrom", mapFrom); }, [mapFrom]);
  const routeMap = mapStart
    ? `https://maps.google.com/maps?saddr=${encodeURIComponent(mapStart)}&daddr=${encodeURIComponent(mapDest)}&output=embed`
    : `https://maps.google.com/maps?q=${encodeURIComponent(mapDest)}&output=embed`;
  // Turns come from Google Maps on the phone. Without it only the destination is known.
  const guide = useMemo(() => (apps?.nav ? readMapsNotification(apps.nav) : null), [apps?.nav?.title, apps?.nav?.text, apps?.nav?.sub]);
  const navigation: NavigationState = demo ? navRef.current!.snapshot() : guide ? {
    status: guide.arrived ? "arrived" : "active", currentInstruction: guide.instruction, maneuver: guide.maneuver ?? "straight", roadName: null,
    distanceToNextManeuver: guide.distanceM, etaMinutes: guide.etaMinutes, destination: mapDest, remainingDistanceM: guide.remainingM, dataSource: "mobile",
  } : {
    status: "idle", currentInstruction: "", maneuver: "straight", roadName: null, distanceToNextManeuver: null,
    etaMinutes: null, destination: mapDest, remainingDistanceM: null, dataSource: "unavailable",
  };

  // Music plays on the phone. The position is worked out here between updates.
  const media = apps?.media ?? null;
  const info: InfotainmentState = media ? { ...demoInfo, trackTitle: media.title, artist: media.artist, isPlaying: media.playing, volume: media.volume ?? 0 } : demoInfo;
  const length = media ? media.dur ?? 0 : TRACK_LEN;
  const position = media ? Math.min(length, Math.max(0, Math.round((media.pos ?? 0) + (media.playing ? now.getTime() / 1000 - media.at : 0)))) : trackPos;
  const cover = media ? [...media.title].reduce((n, c) => n + c.charCodeAt(0), 0) % TRACKS.length : trackIdx;

  // On the Pi, the local launcher (deploy/pi) can close the full-screen display.
  const [isKiosk, setIsKiosk] = useState(false);
  const [phoneCode, setPhoneCode] = useState("");
  const [hasAssistant, setHasAssistant] = useState(false);
  const [exitError, setExitError] = useState("");
  const [confirmExit, setConfirmExit] = useState(false);
  useEffect(() => {
    if (!confirmExit) return;
    const t = window.setTimeout(() => setConfirmExit(false), 4000);
    return () => window.clearTimeout(t);
  }, [confirmExit]);
  // Shown once per session, over a dashboard that is already running underneath.
  const [splash, setSplash] = useState(() => sessionStorage.getItem("clusterSplash") !== "1");
  useEffect(() => { sessionStorage.setItem("clusterSplash", "1"); }, []);
  const [netOn, setNetOn] = useState(() => navigator.onLine);
  const showRoute = Boolean(mapDest && mapStart && !editFrom && netOn);
  useEffect(() => {
    const sync = () => setNetOn(navigator.onLine);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => { window.removeEventListener("online", sync); window.removeEventListener("offline", sync); };
  }, []);
  useEffect(() => {
    fetch("/__cluster/status")
      .then((r) => r.json())
      .then((d: { kiosk?: boolean; phoneCode?: string; assistant?: boolean }) => {
        setIsKiosk(d.kiosk === true);
        setPhoneCode(d.phoneCode ?? "");
        setHasAssistant(d.assistant === true);
      })
      .catch(() => setIsKiosk(false));
  }, []);
  const [soundError, setSoundError] = useState("");
  const phoneSound = async (action: "pair" | "stop" | "forget" | "car" | "phone") => {
    try {
      const r = await fetch("/__cluster/sound", { method: "POST", headers: { "Content-Type": "application/json", "X-Cluster": "1" }, body: JSON.stringify({ do: action }) });
      setSoundError(r.ok && !((await r.json()) as { error?: string }).error ? "" : "That didn't work. Check that Bluetooth is on.");
    } catch {
      setSoundError("That didn't work. Try again.");
    }
  };
  const exitKiosk = async () => {
    try {
      const r = await fetch("/__cluster/exit", { method: "POST", headers: { "X-Cluster": "1" } });
      setExitError(r.ok ? "" : "Could not close the display.");
    } catch {
      setExitError("Could not close the display.");
    }
  };

  useEffect(() => { chatRef.current?.scrollTo(0, chatRef.current.scrollHeight); }, [messages, screen]);

  const clock = now.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
  const date = now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
  const fmtDur = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const distance = navigation.distanceToNextManeuver;
  const arrived = navigation.status === "arrived";

  const [pendingReply, setPendingReply] = useState<PendingMessage | null>(null);
  // What is waiting right now, so an answer that comes late can't send something else.
  const pendingNow = useRef(pendingReply);
  pendingNow.current = pendingReply;

  // Asks the phone to do something and waits until it says whether that worked.
  const waiting = useRef(new Map<number, (r: PhoneResult) => void>());
  const askPhone = async (body: { do: string; [key: string]: string | number }, patience = 15000): Promise<PhoneResult> => {
    try {
      const res = await fetch("/__cluster/phone", { method: "POST", headers: { "Content-Type": "application/json", "X-Cluster": "1" }, body: JSON.stringify(body) });
      const { id, error } = (await res.json()) as { id?: number; error?: string };
      if (id === undefined) return { ok: false, why: error === "phone" ? "Your phone isn't connected." : "The car display couldn't ask your phone." };
      return await new Promise((done) => {
        const finish = (r: PhoneResult) => { window.clearTimeout(timer); waiting.current.delete(id); done(r); };
        const timer = window.setTimeout(() => finish({ ok: false, why: "Your phone didn't answer." }), patience);
        waiting.current.set(id, finish);
      });
    } catch {
      return { ok: false, why: "The car display couldn't ask your phone." };
    }
  };
  useEffect(() => { for (const x of link.apps?.results ?? []) if (x.id !== null) waiting.current.get(x.id)?.(x); }, [link.apps?.results]);

  // Buttons act at once, so only a failure needs words.
  const [phoneNote, setPhoneNote] = useState("");
  useEffect(() => {
    if (!phoneNote) return;
    const t = window.setTimeout(() => setPhoneNote(""), 5000);
    return () => window.clearTimeout(t);
  }, [phoneNote]);
  const tell = async (body: Parameters<typeof askPhone>[0], done = "") => {
    const { ok, why } = await askPhone(body);
    setPhoneNote(ok ? done : why || "That didn't work on your phone.");
    return ok;
  };
  /** Starts a music app on the phone, even a closed one. Waking it can take some seconds. */
  const players = apps?.players ?? [];
  const [starting, setStarting] = useState<string | null>(null);
  const startMusic = async (app = "") => {
    if (starting !== null) return;
    setStarting(app);
    await tell({ do: "play", app });
    setStarting(null);
  };
  /** Moves the phone's sound between its own speaker and the one on this display, and waits until it really moved. */
  const [moving, setMoving] = useState<"car" | "phone" | null>(null);
  const speaker = link.sound?.state === "on" ? "car" : "phone";
  const switchSound = async (to: "car" | "phone"): Promise<{ ok: boolean; text: string }> => {
    const there = () => (linkNow.current.sound?.state === "on" ? "car" : "phone") === to;
    const name = to === "car" ? "the car speaker" : "your phone";
    if (there()) return { ok: true, text: `Sound is already on ${name}.` };
    if (to === "car" && linkNow.current.sound?.state !== "paired") {
      setSettingsTab("connections");
      setScreen("settings");
      return { ok: false, text: "The car speaker isn't set up yet. Tap Pair phone sound here first." };
    }
    if (moving) return { ok: false, text: "The sound is still switching." };
    const playing = linkNow.current.apps?.media?.playing === true;
    const pause = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
    setMoving(to);
    await phoneSound(to);
    for (let i = 0; i < 24 && !there(); i++) await pause(500);
    setMoving(null);
    if (!there()) return { ok: false, text: to === "car" ? "The sound didn't move. Keep your phone close, with Bluetooth on, and try again." : "The sound didn't move. Try again." };
    // Android pauses the music when a speaker goes away, so start it again.
    if (to === "phone" && playing) {
      await pause(1500);
      if (linkNow.current.apps?.media?.playing === false) await askPhone({ do: "play" });
    }
    return { ok: true, text: `Sound is on ${name}.` };
  };
  /** Sends the message that was read out, and only after a yes. */
  const sendPending = async (m: PendingMessage) => {
    if (pendingNow.current !== m) return { ok: false, text: "That message is no longer waiting." };
    pendingNow.current = null;
    setPendingReply(null);
    if (m.to) setSeen(m.to.at);
    // Nobody by that name has written, so WhatsApp opens with the words filled in.
    const { ok, why } = await askPhone(m.to ? { do: "reply", to: m.to.id, text: m.text } : { do: "chat", name: m.name, text: m.text });
    if (!ok) return { ok, text: `I couldn't send it to ${m.name}. ${why}`.trim() };
    return { ok, text: m.to ? `Sent to ${m.name}.` : `It's ready in ${m.name}'s WhatsApp chat. Tap send on your phone.` };
  };
  const askToSend = (m: PendingMessage) => {
    pendingNow.current = m;
    setPendingReply(m);
    setScreen("assistant");
    return `To ${m.name}: "${m.text}". Shall I send it?`;
  };
  const answerPending = async (m: PendingMessage, send: boolean) => {
    if (!send) setPendingReply(null);
    const done = send ? await sendPending(m) : { ok: true, text: "Okay, I didn't send it." };
    setMessages((list) => [...list, { role: "assistant", text: done.text, source: "local", at: Date.now() }]);
    return done.text;
  };
  const readOut = (text: string) => askPhone({ do: "say", text: text.replace(/NAVIX/g, "Navix") });
  /** A tapped quick reply is read out too, and waits for Send. */
  const offerReply = (to: PhoneMessage, text: string) => {
    setSeen(to.at);
    const question = askToSend({ to, name: to.from, text });
    setMessages((list) => [...list, { role: "assistant", text: question, source: "local", isPrivate: true, at: Date.now() }]);
    void readOut(question);
  };
  // Said once each time a level drops to low, not all the while it stays there.
  const fuelLow = (link.inputs?.fuel ?? 100) <= FUEL_LOW;
  const batteryLow = (link.inputs?.battery ?? 99) < BATTERY_LOW;
  useEffect(() => {
    const low = [fuelLow && `Fuel is low, about ${fuelLeft(link.inputs!.fuel!).km} km left.`, batteryLow && `Battery is low, ${link.inputs!.battery!.toFixed(1)} V.`].filter(Boolean);
    if (low.length) setPhoneNote(low.join(" "));
  }, [fuelLow, batteryLow]);
  const [seen, setSeen] = useState(0);
  const newest = apps?.messages[apps.messages.length - 1];
  // Never over a reply waiting to be sent: a tap on Send must not land on something new.
  const banner = newest && !(pendingReply && screen === "assistant") && newest.at > seen && now.getTime() / 1000 - newest.at < 15 ? newest : null;
  const volumeTimer = useRef(0);
  const [volumeDraft, setVolumeDraft] = useState<number | null>(null);
  const setVolume = (level: number) => {
    if (demo) { setInfo((p) => ({ ...p, volume: level })); return; }
    setVolumeDraft(level);
    window.clearTimeout(volumeTimer.current);
    volumeTimer.current = window.setTimeout(() => { void tell({ do: "volume", level }).then(() => setVolumeDraft(null)); }, 250);
  };

  /** Carries out one checked action and says what really happened. */
  const runAction = async (a: AssistantAction): Promise<{ text: string; ok: boolean; isPrivate?: boolean }> => {
    const onPhone = async (body: Parameters<typeof askPhone>[0], done: string, failed: string) => {
      const { ok, why } = await askPhone(body);
      return { ok, text: ok ? done : `${failed} ${why}`.trim() };
    };
    switch (a.name) {
      case "navigate":
        setMapDest(a.place);
        setMapDraft(a.place);
        if (a.from) { setMapFrom(a.from); setFromDraft(a.from); }
        setFromPicked(Boolean(a.from));
        setEditFrom(false);
        setScreen("navigation");
        return onPhone({ do: "navigate", place: a.place }, `Google Maps is starting directions to ${a.place} on your phone.`, `${a.place} is on the Route screen, but Google Maps didn't start.`);
      case "set_start":
        setMapFrom(a.place);
        setFromPicked(true);
        setFromDraft(a.place);
        setEditFrom(false);
        setScreen("navigation");
        return { ok: true, text: `The route map now starts from ${a.place}.` };
      case "clear_destination":
        setMapDest("");
        setMapDraft("");
        return { ok: true, text: guide ? "Cleared here. Google Maps is still giving directions, so stop it on your phone." : "Destination cleared." };
      case "play_music": return a.query
        ? onPhone({ do: "search", query: a.query, kind: a.kind, app: a.app }, `${a.app || "Your music app"} is playing. I asked for ${a.query}.`, `I couldn't play ${a.query}.`)
        : onPhone({ do: "play", app: a.app }, a.app ? `${a.app} is playing.` : "Playing.", "I couldn't start the music.");
      case "pause_music": return onPhone({ do: "pause" }, "Paused.", "I couldn't pause the music.");
      case "next_song": return onPhone({ do: "next" }, "Next song.", "I couldn't skip the song.");
      case "previous_song": return onPhone({ do: "previous" }, "Previous song.", "I couldn't go back.");
      case "set_volume": return onPhone({ do: "volume", level: a.level }, `Volume is at ${a.level}%.`, "I couldn't change the volume.");
      case "set_speaker": return switchSound(a.where);
      case "open_app": return onPhone({ do: "open", app: a.app }, `${a.app} is open on your phone.`, `I couldn't open ${a.app}.`);
      case "read_messages": {
        const list = apps?.messages ?? [];
        if (list.length === 0) return { ok: link.phone, text: link.phone ? "No new messages." : "Your phone isn't connected, so I can't see your messages." };
        return { ok: true, isPrivate: true, text: list.slice(-3).map((m) => `${m.from}: ${m.text}`).join("\n") };
      }
      case "voice_note": return onPhone({ do: "chat", name: a.contact }, `${a.contact}'s chat is open on your phone. Hold the microphone there to record.`, `I couldn't open ${a.contact}'s chat.`);
      case "call_person": return onPhone({ do: "dial", name: a.contact }, `Calling ${a.contact} on your phone.`, `I couldn't call ${a.contact}.`);
      case "answer_call": {
        const call = apps?.call;
        const choice = call ? call.actions.findIndex((x) => (a.accept ? /answer|accept/i : /decline|reject|hang|end/i).test(x)) : -1;
        if (!call || choice < 0) return { ok: false, text: "There's no call I can do that with." };
        return onPhone({ do: "call", to: call.id, choice }, a.accept ? "Answered." : "Call ended.", "That didn't work.");
      }
      case "send_message": {
        const who = a.contact.toLowerCase();
        const to = [...(apps?.messages ?? [])].reverse().find((m) => m.reply && m.from.toLowerCase().includes(who));
        if (!to && !a.contact) return { ok: false, text: link.phone ? "There's no message to reply to. Who is it for?" : "Your phone isn't connected, so I can't send that." };
        if (!link.phone) return { ok: false, text: "Your phone isn't connected, so I can't send that." };
        return { ok: true, isPrivate: true, text: askToSend({ to: to ?? null, name: to?.from ?? a.contact, text: a.text }) };
      }
      case "open_screen": setScreen(SCREENS[a.screen]); return { ok: true, text: `Opened ${a.screen}.` };
      case "set_theme": setThemeId(allThemes.find((t) => t.name === a.theme)!.id); return { ok: true, text: `Changed to ${a.theme}.` };
      case "set_brightness": setBrightness(a.level); return { ok: true, text: `Brightness is at ${a.level}%.` };
    }
  };
  /** The quick local answers name their action in an older form. */
  const localAction = (action: NonNullable<AssistantResponse["action"]>): AssistantAction | null => {
    if (action === "play" || action === "toggle") return { name: "play_music", query: "", kind: "any", app: "" };
    if (action === "pause") return { name: "pause_music" };
    if (action === "next") return { name: "next_song" };
    if (action === "previous") return { name: "previous_song" };
    if (action.type === "volume") return { name: "set_volume", level: action.volume };
    if (action.type === "whatsapp-reply") return { name: "send_message", contact: action.contact, text: action.message };
    return action.label === "Google Maps" ? { name: "navigate", place: mapDest } : { name: "open_app", app: action.label };
  };

  const applyInfoAction = (action: AssistantResponse["action"]) => {
    if (!action) return;
    if (typeof action === "object" && action.type === "whatsapp-reply") return; // needs the phone, so only on the Pi
    if (typeof action === "object" && action.type === "open-url") {
      // A new window in the full-screen display could not be closed by touch.
      if (isKiosk) { setRouteView("map"); setScreen("navigation"); }
      else window.open(action.url, "_blank", "noopener,noreferrer");
      return;
    }
    if (!demo) return; // nothing real to play yet
    setInfo((prev) => {
      if (action === "play" || action === "pause") return { ...prev, isPlaying: action === "play", source: prev.audioConnected ? "bluetooth-audio" : prev.source };
      if (action === "toggle") return { ...prev, isPlaying: !prev.isPlaying };
      if (action === "next" || action === "previous") {
        const nextIdx = (trackIdx + (action === "next" ? 1 : TRACKS.length - 1)) % TRACKS.length;
        setTrackIdx(nextIdx);
        return { ...prev, ...TRACKS[nextIdx], isPlaying: true };
      }
      return { ...prev, volume: action.volume };
    });
  };

  /** Listens for yes or no once the phone has had time to finish reading. Anything unclear sends nothing. */
  const hearAnswer = async (m: PendingMessage, question: string) => {
    await new Promise((done) => window.setTimeout(done, 1200 + question.length * 80));
    if (pendingNow.current !== m) return;
    setMood("listening");
    const heard = await askPhone({ do: "listen" }, 30000);
    setMood("idle");
    if (pendingNow.current !== m) return;
    if (heard.ok && heard.text) void sendNow.current(heard.text, true);
    else setPhoneNote("Not sent yet. Tap Send if it's right.");
  };

  const sendAssistant = async (rawText: string, spoken = false) => {
    const text = rawText.trim();
    if (!text) return;
    setMessages((m) => [...m, { role: "user", text, at: Date.now() }]);
    setDraft("");
    const waitingMessage = pendingNow.current;
    const verdict = waitingMessage && yesOrNo(text);
    if (waitingMessage && verdict) {
      const said = await answerPending(waitingMessage, verdict === "yes");
      if (spoken && aloud) void readOut(said);
      return;
    }
    setMood("thinking");
    // A connected phone can start its music even when no song is showing yet.
    const ctx = { navigation, inputs: link.inputs, infotainment: { ...info, trackTitle: info.trackTitle || (link.phone ? "music" : "") } };
    const facts = { ...ctx, infotainment: info };
    const local = isKiosk && !demo ? handleLocalIntent(text, ctx) : isKiosk ? handleLocalIntent(text, facts) : null;
    // Anything to be done is understood better by the internet assistant, with the local reading as a back-up.
    let response = hasAssistant && !demo && wantsAction(text) ? null : local;
    const answers: { text: string; ok: boolean; isPrivate?: boolean }[] = [];
    let problem = "offline";

    if (isKiosk && !response) {
      const history = messages.filter((m) => m.source !== "fallback" && !m.isPrivate).slice(-8).map(({ role, text: content }) => ({ role, content }));
      try {
        const res = await fetch("/__cluster/ask", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Cluster": "1" },
          body: JSON.stringify({ messages: buildGroqMessages(text, facts, history, true), tools: assistantTools(themeNames) }),
        });
        const reply = (await res.json()) as { text?: string; error?: string; calls?: { name: string; args: unknown }[] };
        if (reply.calls?.length) {
          let asking = false;
          let start = "";
          for (const call of reply.calls) {
            const action = readAction(call.name, call.args, themeNames);
            if (action?.name === "set_start") start = action.place;
            // A start and a destination can come as two steps of one trip.
            else if (action?.name === "navigate") action.from ||= start;
            if (action?.name === "send_message") {
              if (asking) { answers.push({ ok: false, text: "I'll do one message at a time. Ask me for the next one after this." }); continue; }
              asking = true;
            }
            if (action?.name === "send_message" && !action.contact) action.contact = namedPerson(text);
            answers.push(action ? await runAction(action) : { ok: false, text: "I can't do that from here." });
          }
          response = { text: "", source: "groq", mood: answers.every((x) => x.ok) ? "happy" : "warning" };
        } else if (reply.text) response = { text: reply.text, source: "groq", mood: "happy" };
        else problem = reply.error ?? "failed";
      } catch {
        problem = "failed";
      }
      setBackendState(response ? "online" : "offline");
    } else if (!isKiosk) try {
      const res = await fetch(`${backendUrl.replace(/\/$/, "")}/api/assistant/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, context: ctx }),
      });
      if (res.ok) {
        response = (await res.json()) as AssistantResponse;
        setBackendState("online");
      } else {
        setBackendState("offline");
      }
    } catch {
      setBackendState("offline");
    }
    if (!response) response = handleLocalIntent(text, ctx);
    if (!response) response = local;
    if (!response) {
      response = {
        text: `${ASK_PROBLEMS[problem] ?? ASK_PROBLEMS.failed} I can still help with your route, music, fuel and battery.`,
        source: "fallback",
        mood: "warning",
      };
    }
    const r = response;
    const action = isKiosk && !demo && r.action ? localAction(r.action) : null;
    if (action) {
      answers.push(await runAction(action));
      if (!answers[0].ok) r.mood = "warning";
    } else applyInfoAction(r.action);
    if (answers.length === 0) answers.push({ ok: true, text: r.text });
    const waits = pendingNow.current;
    const aloudText = answers.map((x) => x.text).join(" ");
    // A message is always read out before it can be sent. After talking, the answer can be spoken too.
    const isNewMessage = waits !== null && waits !== waitingMessage;
    if (isNewMessage) void readOut(aloudText).then((r) => { if (spoken && r.ok) void hearAnswer(waits, aloudText); });
    else if (spoken && aloud) void readOut(aloudText);
    setMood(r.mood === "warning" ? "warning" : "speaking");
    setMessages((m) => [...m, ...answers.map((x) => ({ role: "assistant" as const, text: x.text, source: r.source, isPrivate: x.isPrivate, at: Date.now() }))]);
    window.setTimeout(() => setMood((cur) => (cur === "thinking" ? "idle" : cur === "speaking" || cur === "warning" ? "idle" : cur)), 2600);
  };

  const cannotListen = (text: string) => {
    setMood("idle");
    setMessages((m) => [...m, { role: "assistant", text, source: "fallback", at: Date.now() }]);
  };
  // Listening takes a while, so the question is answered with what is true by then.
  const sendNow = useRef(sendAssistant);
  sendNow.current = sendAssistant;
  const startListening = async () => {
    if (isKiosk) {
      // This display has no microphone, so the phone listens and sends back the words.
      if (mood === "listening") { void askPhone({ do: "hush" }); return; }
      if (mood === "thinking") return;
      if (!link.phone) { cannotListen("Connect your phone to talk to me. I listen through its microphone."); return; }
      setMood("listening");
      const heard = await askPhone({ do: "listen" }, 30000);
      if (heard.ok && heard.text) void sendNow.current(heard.text, true);
      else if (heard.why) cannotListen(heard.why);
      else setMood("idle");
      return;
    }
    setMood("listening");
    const devices = await navigator.mediaDevices?.enumerateDevices().catch(() => null);
    if (devices && !devices.some((d) => d.kind === "audioinput")) {
      cannotListen("There's no microphone connected to this display. Type your question, or tap one of the suggestions.");
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string; interimResults: boolean;
        onresult: ((e: { results: { 0: { 0: { transcript: string } } } }) => void) | null;
        onerror: (() => void) | null; onend: (() => void) | null; start: () => void;
      };
      webkitSpeechRecognition?: new () => never;
    };
    const Ctor = w.SpeechRecognition ?? (w.webkitSpeechRecognition as typeof w.SpeechRecognition | undefined);
    if (!Ctor) {
      cannotListen("Voice isn't available on this device yet. Type your question or tap one of the suggestions.");
      return;
    }
    const rec = new Ctor();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.onresult = (e) => { void sendAssistant(e.results[0][0].transcript); };
    rec.onerror = () => cannotListen("I couldn't hear that. You can type your question instead.");
    rec.onend = () => setMood((cur) => (cur === "listening" ? "idle" : cur));
    try { rec.start(); } catch { setMood("idle"); }
  };

  /** The Route screen's microphone. It takes a place said on its own, or a sentence such as "map me to Goa". */
  const sayPlace = async () => {
    if (mood === "listening") { void askPhone({ do: "hush" }); return; }
    if (mood === "thinking") return;
    setMood("listening");
    const heard = await askPhone({ do: "listen" }, 30000);
    setMood("idle");
    const said = heard.ok ? (heard.text ?? "").trim() : "";
    const place = placeIn(said);
    if (!place) { if (heard.why) setPhoneNote(heard.why); return; }
    // More than a place, such as "Goa from Nitte" or "start from Udupi", is NAVIX's to work out.
    if (hasAssistant && (wantsAction(said) || /\b(from|start|clear|cancel|stop)\b/i.test(said))) { void sendNow.current(said, true); return; }
    const went = await runAction({ name: "navigate", place });
    if (!went.ok) setPhoneNote(went.text);
  };

  const cycleTrack = (dir: 1 | -1) => {
    if (!demo) { void tell({ do: dir === 1 ? "next" : "previous" }); return; }
    const nextIdx = (trackIdx + dir + TRACKS.length) % TRACKS.length;
    setTrackIdx(nextIdx);
    setInfo((p) => ({ ...p, ...TRACKS[nextIdx], isPlaying: true }));
  };

  // Phone app link: hand the launcher our state, collect what the phone asked for.
  const syncRef = useRef<() => Promise<void>>(async () => {});
  syncRef.current = async () => {
    const res = await fetch("/__cluster/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Cluster": "1" },
      body: JSON.stringify({
        demo,
        maneuver: demo || guide ? navigation.maneuver : null, distance, instruction: navigation.currentInstruction,
        destination: navigation.destination, arrived,
        track: info.trackTitle, artist: info.artist, trackIndex: cover, playing: info.isPlaying,
        fuel: link.inputs?.fuel ?? null, range: link.inputs?.fuel != null ? fuelLeft(link.inputs.fuel).km : null, battery: link.inputs?.battery ?? null,
      }),
    });
    if (!res.ok) return;
    const { commands, ...now } = (await res.json()) as typeof link & { commands: Partial<Extract<ClusterCommand, { type: "navigation" }> & { command: string }>[] };
    setLink((p) => (JSON.stringify(p) === JSON.stringify(now) ? p : now));
    for (const c of commands) {
      if (typeof c.destination === "string" && c.destination.trim()) {
        const dest = c.destination.trim().slice(0, 120);
        navRef.current!.reset();
        navRef.current!.destination = dest;
        setMapDest(dest);
        setMapDraft(dest);
        if (autoNavView) setScreen("navigation");
      } else if (!demo && !media) continue; // no music to control
      else if (c.command === "toggle") togglePlay();
      else if (c.command === "next") cycleTrack(1);
      else if (c.command === "previous") cycleTrack(-1);
    }
  };
  useEffect(() => {
    if (!isKiosk) return;
    let busy = false;
    const id = window.setInterval(() => {
      if (busy) return;
      busy = true;
      syncRef.current().catch(() => undefined).finally(() => { busy = false; });
    }, 700);
    return () => window.clearInterval(id);
  }, [isKiosk]);

  const togglePlay = () => !demo ? void tell({ do: info.isPlaying ? "pause" : "play" }) : setInfo((p) => ({ ...p, isPlaying: !p.isPlaying }));
  const transport = (size: number) => (
    <div className="transport">
      <button onClick={() => cycleTrack(-1)} aria-label="Previous track"><Icon name="prev" size={size} /></button>
      <button className="play" onClick={togglePlay} aria-label={info.isPlaying ? "Pause" : "Play"}>
        <Icon name={info.isPlaying ? "pause" : "play"} size={size} stroke={2.8} />
      </button>
      <button onClick={() => cycleTrack(1)} aria-label="Next track"><Icon name="next" size={size} /></button>
    </div>
  );
  const soundButton = (
    <button
      disabled={moving !== null}
      onClick={() => void switchSound(speaker === "car" ? "phone" : "car").then((r) => setPhoneNote(r.text))}
      aria-label={`Sound plays on the ${speaker === "car" ? "car speaker" : "phone"}. Tap to switch.`}
    >
      <Icon name={speaker === "car" ? "speaker" : "phone"} size={24} stroke={2.2} />
      <span><small>Sound on</small><strong>{moving ? "Moving" : speaker === "car" ? "Car" : "Phone"}</strong></span>
    </button>
  );
  const sign = guide && !guide.maneuver && apps?.icon ? <MapsArrow icon={apps.icon} /> : <TurnSign key={navigation.maneuver} maneuver={navigation.maneuver} />;
  const photo = usePhoto && sceneImage;
  const face: FaceMood = mood;

  return (
    <div className="viewport" style={{ background: active.vars["--bg"] }}>
      <div className="kiosk" style={{ transform: `translate(-50%, -50%) scale(${uiScale})`, ...active.vars } as CSSProperties}>
        <nav className="rail" aria-label="Screens">
          <Glide className="rail-tab" index={NAV_ITEMS.findIndex((n) => n.id === screen)} step={96} axis="Y" />
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              className={screen === item.id ? "active" : ""}
              onClick={() => setScreen(item.id)}
              aria-current={screen === item.id ? "page" : undefined}
            >
              {item.icon === "nova" ? <NovaFace mood={face} size={38} bust /> : <Icon name={item.icon} size={26} />}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <main className={`screen on-${screen}`}>
          {photo && <div className="photo" style={{ backgroundImage: `url(${sceneImage})` }} />}

          {screen === "cluster" && (
            <>
              {demo || guide ? (
                <button className="field turn" onClick={() => setScreen("navigation")} aria-label="Open route">
                  {sign}
                  <span className="turn-copy">
                    <strong>{arrived ? "Arrived" : distance !== null ? metres(distance) : guide ? "Now" : "No route"}</strong>
                    <span>{navigation.currentInstruction}</span>
                  </span>
                </button>
              ) : (
                <button className="field turn idle" onClick={() => { setRouteView("map"); setScreen("navigation"); }} aria-label="Open route">
                  <NovaFace mood={mapDest ? "happy" : face} size={232} />
                  <span className="turn-copy">
                    <strong>{mapDest || "Where to?"}</strong>
                    <span>{mapDest ? "Tap to see it on the map" : "Tap to choose a place, or send one from your phone"}</span>
                  </span>
                </button>
              )}
              <section className="side">
                <header className="clock">
                  <div>
                    <strong>{clock}</strong>
                    <span>{date}</span>
                  </div>
                  <button
                    className={link.phone ? "" : "off"}
                    onClick={() => { setSettingsTab("connections"); setScreen("settings"); }}
                    aria-label={link.phone ? "Bluetooth connected" : "Bluetooth not connected"}
                  >
                    <Icon name="bluetooth" size={24} stroke={2.2} />
                  </button>
                </header>
                {!demo && !link.phone ? (
                  <button className="missing" onClick={() => { setSettingsTab("connections"); setScreen("settings"); }}>
                    <Icon name="phone" size={30} stroke={2} />
                    <span><strong>Phone</strong><small>Not connected</small></span>
                  </button>
                ) : !demo && !media && players.length > 0 ? (
                  <button className="missing" disabled={starting !== null} onClick={() => void startMusic(players[0])}>
                    <Icon name="musicF" size={30} />
                    <span><strong>{starting !== null ? "Starting" : "Play music"}</strong><small>{starting || players[0]}</small></span>
                  </button>
                ) : !demo && !media ? (
                  <button className="missing" onClick={() => setScreen("media")}>
                    <Icon name="musicF" size={30} />
                    <span><strong>Music</strong><small>Nothing playing</small></span>
                  </button>
                ) : <div className="now">
                  <button className="now-track" onClick={() => setScreen("media")} aria-label="Open music">
                    <Cover index={cover} />
                    <span><strong>{info.trackTitle}</strong><small>{info.artist}</small></span>
                  </button>
                  {transport(24)}
                </div>}
                {isKiosk && (
                  <div className="quick">
                    <button onClick={() => { setScreen("assistant"); void startListening(); }}>
                      <Icon name="mic" size={24} stroke={2.2} />
                      <span><small>NAVIX</small><strong>Talk</strong></span>
                    </button>
                    {soundButton}
                  </div>
                )}
                <Gauges inputs={link.inputs} />
              </section>
            </>
          )}

          {screen === "navigation" && !demo && (
            <>
              <section className="field route-next">
                {guide ? sign : <PlacePin />}
                <strong>{guide ? arrived ? "Arrived" : distance !== null ? metres(distance) : "Now" : mapDest ? "Going to" : "No route"}</strong>
                <span>{guide ? guide.instruction : mapDest || "Choose where you want to go"}</span>
              </section>
              <section className="side">
                {showRoute ? (
                  <div className="trip-from">
                    {isKiosk && link.phone && (
                      <button className={`mic ${mood === "listening" ? "live" : ""}`} onClick={() => void sayPlace()} aria-label="Say another place">
                        <Icon name="mic" size={26} stroke={2.2} />
                      </button>
                    )}
                    <p>
                      <strong>{mood === "listening" ? "Say a place" : mapDest}</strong>
                      <span>{guide?.summary || (live ? "From where you are" : `From ${mapFrom}`)}</span>
                    </p>
                    {drawnFrom && fromPicked
                      ? <button onClick={() => setFromPicked(false)}>From here</button>
                      : <button onClick={() => { setFromDraft(mapFrom); setEditFrom(true); }}>Change start</button>}
                  </div>
                ) : isKiosk ? link.phone && (
                  <button className={`talk wide ${mood === "listening" ? "live" : ""}`} onClick={() => void sayPlace()}>
                    <Icon name="mic" size={24} stroke={2.2} />
                    {mood === "listening" ? "Listening" : guide || mapDest ? "Say another place" : "Say a place"}
                  </button>
                ) : (
                  <form className="line-form" onSubmit={(e) => { e.preventDefault(); setMapDest(mapDraft.trim()); }}>
                    <input value={mapDraft} onChange={(e) => setMapDraft(e.target.value)} placeholder="Where to?" aria-label="Destination" data-enter="Find" />
                    <button type="submit">Find</button>
                  </form>
                )}
                {guide && !showRoute && <p className="summary">{guide.summary || "Directions from Google Maps"}</p>}
                {!mapDest || !netOn ? (
                  <div className="empty">
                    <NovaFace mood="sleepy" size={150} />
                    <p>{mapDest ? "The map needs internet." : guide ? "Following Google Maps on your phone. Say the place to see the route here." : link.phone ? "Say a place here, or start a route in Google Maps on your phone." : "Connect your phone to get directions."}</p>
                  </div>
                ) : (
                  <div className="map">
                    {!showRoute && (
                      <form className="line-form" onSubmit={(ev) => { ev.preventDefault(); setMapFrom(fromDraft.trim()); setFromPicked(Boolean(fromDraft.trim())); setEditFrom(false); }}>
                        <input value={fromDraft} onChange={(ev) => setFromDraft(ev.target.value)} placeholder="Starting from?" aria-label="Starting place" data-enter="Show" />
                        <button type="submit">Show</button>
                      </form>
                    )}
                    <iframe title={`Route to ${mapDest}`} src={routeMap} sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer-when-downgrade" />
                    {!guide && (link.phone
                      ? <button className="start" onClick={() => void tell({ do: "navigate", place: mapDest }, "Google Maps is starting on your phone.")}>Start the trip</button>
                      : <p className="hint">Connect your phone for turn-by-turn directions.</p>)}
                  </div>
                )}
              </section>
            </>
          )}

          {screen === "navigation" && demo && (
            <>
              <section className="field route-next">
                <TurnSign maneuver={navigation.maneuver} />
                <strong>{arrived ? "Arrived" : distance !== null ? metres(distance) : "No route"}</strong>
                <span>{navigation.currentInstruction}</span>
              </section>
              <section className="side">
                <header className="head">
                  <h1>{navigation.destination}</h1>
                  <p>
                    {arrived ? "You have arrived" : `${navigation.etaMinutes ?? 0} min, ${metres(navigation.remainingDistanceM ?? 0)} to go`}
                    {navigation.dataSource === "simulated" ? ". Demo route." : ""}
                  </p>
                </header>
                <Segmented label="Route view" width={364} value={routeView} onChange={setRouteView} options={[["steps", "Turns"], ["map", "Map"]]} />
                {routeView === "steps" && arrived ? (
                  <div className="empty">
                    <NovaFace mood="sleepy" size={120} />
                    <p>You're here. No more turns.</p>
                    <button onClick={() => navRef.current!.reset()}>Run the demo route again</button>
                  </div>
                ) : routeView === "map" && !netOn ? (
                  <div className="empty">
                    <NovaFace mood="sleepy" size={120} />
                    <p>The map needs internet.</p>
                    <button onClick={() => setRouteView("steps")}>Show the turns</button>
                  </div>
                ) : routeView === "steps" ? (
                  <ol className="steps">
                    {navRef.current!.upcoming(6).slice(1).map((leg) => (
                      <li key={leg.instruction}>{leg.instruction}</li>
                    ))}
                  </ol>
                ) : (
                  <div className="map">
                    <iframe
                      title={`Map of ${mapDest}`}
                      src={`https://maps.google.com/maps?q=${encodeURIComponent(mapDest)}&output=embed`}
                      loading="lazy"
                      referrerPolicy="no-referrer-when-downgrade"
                    />
                    <form
                      className="line-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (mapDraft.trim()) {
                          setMapDest(mapDraft.trim());
                          navRef.current!.destination = mapDraft.trim();
                        }
                      }}
                    >
                      <input value={mapDraft} onChange={(e) => setMapDraft(e.target.value)} aria-label="Destination" data-enter="Find" />
                      <button type="submit">Find</button>
                    </form>
                    {!isKiosk && (
                      <a href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(mapDest)}`} target="_blank" rel="noreferrer">
                        Directions in Google Maps
                      </a>
                    )}
                  </div>
                )}
              </section>
            </>
          )}

          {screen === "media" && !demo && !media && (
            <>
              <section className="field nova"><NovaFace mood="sleepy" size={256} /></section>
              <section className="side plain">
                <h1>{link.phone ? "Nothing playing" : "No music connected"}</h1>
                <p>{players.length > 0 ? "Pick an app and it starts on your phone." : link.phone ? "Start music in any app on your phone and it shows up here." : "Connect your phone with the phone app to control its music here."}</p>
                {link.phone && players.length === 0 && <button className="start" disabled={starting !== null} onClick={() => void startMusic()}>{starting !== null ? "Starting" : "Play music"}</button>}
                {link.phone && players.length > 0 && (
                  <div className="players">
                    {players.map((name) => (
                      <button key={name} disabled={starting !== null} onClick={() => void startMusic(name)}>{starting === name ? "Starting" : name}</button>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}

          {screen === "media" && (demo || media) && (
            <>
              <section className="field poster"><Cover index={cover} /></section>
              <section className="side player">
                <header className="head">
                  <h1>{info.trackTitle}</h1>
                  <p>{info.artist}</p>
                </header>
                <div className="progress">
                  <i><b style={{ width: `${length ? (position / length) * 100 : 0}%` }} /></i>
                  <span>{fmtDur(position)}</span><span>{length ? fmtDur(length) : ""}</span>
                </div>
                {transport(34)}
                <label className="slider">
                  <span>Volume</span>
                  <input
                    type="range" min={0} max={100} value={volumeDraft ?? info.volume}
                    style={{ "--v": `${volumeDraft ?? info.volume}%` } as CSSProperties}
                    onChange={(e) => setVolume(Number(e.target.value))}
                  />
                </label>
                {media && <div className="quick one">{soundButton}</div>}
                <p className="hint">{media ? `${media.app || "Music"} on your phone` : info.audioConnected ? `Playing on ${info.audioDeviceName ?? "Bluetooth speaker"}` : "Demo track. No speaker connected."}</p>
              </section>
            </>
          )}

          {screen === "assistant" && (
            <>
              <section className="field nova">
                <NovaFace mood={face} size={256} />
                <button className={`talk ${mood === "listening" ? "live" : ""}`} onClick={() => void startListening()}>
                  <Icon name="mic" size={24} stroke={2.2} />
                  {mood === "listening" ? isKiosk ? "Stop" : "Listening" : mood === "thinking" ? "Thinking" : "Talk"}
                </button>
              </section>
              <section className="side">
                {pendingReply && (
                  <div className="reply" role="status">
                    <p>To {pendingReply.name}: “{pendingReply.text}”</p>
                    <button className="main" onClick={() => void answerPending(pendingReply, true)}>Send</button>
                    <button onClick={() => void answerPending(pendingReply, false)}>Cancel</button>
                  </div>
                )}
                <div className="chat" ref={chatRef} aria-live="polite">
                  {messages.map((m, i) => <p key={i} className={m.role}>{m.text}</p>)}
                  {mood === "thinking" && <p className="dots" aria-label="Thinking"><i /><i /><i /></p>}
                </div>
                <div className="asks">
                  {QUICK_ASKS.map(([label, q]) => <button key={label} onClick={() => void sendAssistant(q)}>{label}</button>)}
                </div>
                <form className="line-form" onSubmit={(e) => { e.preventDefault(); void sendAssistant(draft); }}>
                  <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={`Ask ${ASSISTANT_NAME}`} aria-label={`Message ${ASSISTANT_NAME}`} data-enter="Send" />
                  <button type="submit">Send</button>
                </form>
              </section>
            </>
          )}

          {screen === "settings" && (
            <>
              <section className="field menu">
                {SETTINGS_TABS.map(([id, label]) => (
                  <button key={id} aria-pressed={settingsTab === id} onClick={() => setSettingsTab(id)}>{label}</button>
                ))}
                {isKiosk && (
                  <button className="exit" onClick={() => (confirmExit ? void exitKiosk() : setConfirmExit(true))}>
                    {confirmExit ? "Tap to close" : "Exit to desktop"}
                  </button>
                )}
                {exitError && <span role="alert">{exitError}</span>}
              </section>
              <section className="side settings">
                {settingsTab === "theme" && (
                  <>
                    <div className="themes" role="radiogroup" aria-label="Theme">
                      {allThemes.map((t) => (
                        <button key={t.id} role="radio" aria-checked={active.id === t.id} onClick={() => setThemeId(t.id)}>
                          <i style={{ background: t.vars["--bg"] }}>
                            <b style={{ background: t.vars["--field"] }} /><u style={{ background: t.vars["--mark"] }} />
                          </i>
                          {t.name}
                        </button>
                      ))}
                    </div>
                    <h2>My theme colours</h2>
                    <div className="colours">
                      {([["accent", "Main"], ["bg", "Background"], ["panel", "Buttons"], ["ink", "Text"]] as [keyof CustomColors, string][]).map(([k, label]) => (
                        <label key={k}>
                          <input
                            type="color" value={customColors[k]}
                            onChange={(e) => { setCustomColors((c) => ({ ...c, [k]: e.target.value })); setThemeId("custom"); }}
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                  </>
                )}

                {settingsTab === "display" && (
                  <>
                    <label className="slider">
                      <span>Brightness</span>
                      <input
                        type="range" min={40} max={100} value={brightness}
                        style={{ "--v": `${((brightness - 40) / 60) * 100}%` } as CSSProperties}
                        onChange={(e) => setBrightness(Number(e.target.value))}
                      />
                    </label>
                    <h2>Background</h2>
                    <div className="choices">
                      <button aria-pressed={!photo} onClick={() => setUsePhoto(false)}>Plain colour</button>
                      {sceneImage && <button aria-pressed={!!photo} onClick={() => setUsePhoto(true)}>My picture</button>}
                      <label className="file">
                        {sceneImage ? "Change picture" : "Choose a picture"}
                        <input type="file" accept="image/*" onChange={(e) => onSceneUpload(e.target.files?.[0])} />
                      </label>
                    </div>
                    {sceneMsg && <p className="hint">{sceneMsg}</p>}
                    <Switch checked={autoNavView} onChange={setAutoNavView}>Open the route when navigation starts</Switch>
                  </>
                )}

                {settingsTab === "connections" && (
                  <>
                    <dl className="facts">
                      <div><dt>Bluetooth</dt><dd>{link.bluetooth ? "On" : "Off"}</dd></div>
                      <div><dt>Phone app</dt><dd>{link.phone ? "Connected" : "Not connected"}</dd></div>
                      <div><dt>Fuel and battery box</dt><dd>{link.inputs?.board ? "Connected" : "Not connected"}</dd></div>
                      <div><dt>Internet assistant</dt><dd>{backendState === "unknown" ? isKiosk ? hasAssistant ? "Ready" : "Not set up" : "Not checked" : backendState === "online" ? "Online" : "Offline"}</dd></div>
                      {phoneCode && <div><dt>Phone app code</dt><dd className="code">{phoneCode}</dd></div>}
                    </dl>
                    {phoneCode && <p className="hint">In the phone app, tap Connect, pick Car Display and type this code.</p>}
                    {isKiosk && <Switch checked={aloud} onChange={setAloud}>Read NAVIX's answers aloud after you talk</Switch>}
                    {isKiosk && link.sound && (
                      <>
                        <dl className="facts">
                          <div><dt>Phone sound</dt><dd>{{ none: "Not set up", pairing: "Waiting for your phone", paired: `${link.sound.name}, not connected`, on: link.sound.name }[link.sound.state]}</dd></div>
                        </dl>
                        <p className="hint">{{
                          none: "Play your phone's music and map voice through a speaker plugged into this display.",
                          pairing: "On your phone, open Bluetooth settings and pick Car Display. This closes after 2 minutes.",
                          paired: "Your phone's sound plays on your phone. Tap Sound on the Home screen to move it here.",
                          on: "Your phone's sound plays through the speaker here. Calls stay on your phone.",
                        }[link.sound.state]}</p>
                        <div className="asks"><button onClick={() => void phoneSound(link.sound!.state === "none" ? "pair" : link.sound!.state === "pairing" ? "stop" : "forget")}>
                          {link.sound.state === "none" ? "Pair phone sound" : link.sound.state === "pairing" ? "Cancel" : "Forget this phone"}
                        </button></div>
                        {soundError && <p className="hint">{soundError}</p>}
                      </>
                    )}
                  </>
                )}

                {settingsTab === "data" && (
                  <>
                    <Switch checked={demo} onChange={setDemo}>Demo mode</Switch>
                    <p className="hint">{demo ? "Showing a made-up route and music. Fuel and battery stay real." : "Off. Only real readings and what your phone sends are shown."}</p>
                    {!isKiosk && <label className="text-field">
                      Assistant server address
                      <input type="url" autoCapitalize="none" value={backendUrl} onChange={(e) => setBackendUrl(e.target.value)} onBlur={() => localStorage.setItem("backendUrl", backendUrl)} />
                    </label>}
                  </>
                )}
              </section>
            </>
          )}
        </main>
        {splash && (
          <div className="splash" onAnimationEnd={(e) => { if (e.target === e.currentTarget) setSplash(false); }} aria-hidden>
            <NovaFace mood="happy" size={256} />
            <strong>{ASSISTANT_NAME}</strong>
          </div>
        )}
        {apps?.call ? <CallBanner call={apps.call} onChoice={(choice) => void tell({ do: "call", to: apps.call!.id, choice })} />
          : banner ? <MessageBanner key={banner.id + banner.at} message={banner} onReply={(text) => offerReply(banner, text)} onClose={() => setSeen(banner.at)} />
          : phoneNote ? <div className="banner note" role="status"><p>{phoneNote}</p></div> : null}
        {isKiosk && <Keyboard />}
        <div className="dimmer" style={{ opacity: (100 - brightness) / 100 }} />
      </div>
    </div>
  );
}
