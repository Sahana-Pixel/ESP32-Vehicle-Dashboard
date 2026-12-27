import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { VehicleSimulator } from "@cluster/vehicle-core";
import { MANEUVER_GLYPHS, NavigationSimulator } from "@cluster/navigation";
import { ASSISTANT_NAME, handleLocalIntent, type AssistantResponse } from "@cluster/ai-assistant";
import Nova3D, { type NovaMood } from "./components/Nova3D";
import Icon from "./components/Icons";
import NightScene, { type SceneMode } from "./components/NightScene";
import {
  WARNING_LABELS,
  type AssistantMessage,
  type AssistantMood,
  type DataSource,
  type InfotainmentState,
  type VehicleState,
} from "@cluster/shared";

type Screen = "cluster" | "navigation" | "media" | "vehicle" | "assistant" | "bluetooth" | "settings";
type DataMode = "simulated" | "esp32" | "raspberry-pi" | "unavailable";

const TRACKS = [
  { trackTitle: "Midnight Drive (Demo Track)", artist: "Cluster Tapes" },
  { trackTitle: "Konkan Coastline (Demo Track)", artist: "Sunset Loops" },
  { trackTitle: "Goa Highway Mix (Demo Track)", artist: "Roadside Radio" },
];

interface ThemePreset {
  id: string;
  name: string;
  mode: "dark" | "light";
  accent: string;
  vars: Record<string, string>;
}

const THEMES: ThemePreset[] = [
  {
    id: "graphite", name: "Graphite", mode: "dark", accent: "#4cc2ff",
    vars: { "--bg": "#0d0f14", "--panel": "#161920", "--panel-2": "#1d2129", "--line": "#2a2f3a", "--ink": "#eceff4", "--muted": "#8a92a3" },
  },
  {
    id: "midnight", name: "Midnight Onyx", mode: "dark", accent: "#f2b33d",
    vars: { "--bg": "#07090c", "--panel": "#0d1116", "--panel-2": "#12181f", "--line": "#222b33", "--ink": "#eef3f6", "--muted": "#93a3ad" },
  },
  {
    id: "glacier", name: "Glacier Light", mode: "light", accent: "#2563eb",
    vars: { "--bg": "#e9edf1", "--panel": "#ffffff", "--panel-2": "#dfe6ec", "--line": "#b9c4ce", "--ink": "#10171d", "--muted": "#5a6a76" },
  },
  {
    id: "crimson", name: "Crimson Sport", mode: "dark", accent: "#e5533d",
    vars: { "--bg": "#0c0708", "--panel": "#140d0f", "--panel-2": "#1d1214", "--line": "#332024", "--ink": "#f7ecec", "--muted": "#a88f93" },
  },
  {
    id: "ocean", name: "Ocean Deep", mode: "dark", accent: "#38bdf8",
    vars: { "--bg": "#050b10", "--panel": "#0a141b", "--panel-2": "#102029", "--line": "#1d333f", "--ink": "#e8f3f8", "--muted": "#8aa7b5" },
  },
  {
    id: "paper", name: "Paper Daylight", mode: "light", accent: "#b45309",
    vars: { "--bg": "#f3efe6", "--panel": "#fffdf6", "--panel-2": "#ece5d3", "--line": "#cfc4a6", "--ink": "#211a0d", "--muted": "#776c52" },
  },
];

const ACCENT_SWATCHES = ["#4cc2ff", "#f2b33d", "#43d6b5", "#38bdf8", "#e5533d", "#a3e635", "#fb7185"];

const NAV_ITEMS: { id: Screen; label: string; icon: string }[] = [
  { id: "cluster", label: "Home", icon: "homeF" },
  { id: "navigation", label: "Navigate", icon: "navF" },
  { id: "media", label: "Music", icon: "musicF" },
  { id: "vehicle", label: "Vehicle", icon: "appsF" },
  { id: "assistant", label: ASSISTANT_NAME, icon: "nova" },
  { id: "settings", label: "Settings", icon: "gearF" },
];

const TRACK_LEN = 212;

interface SimMessage {
  speedTargetKmh?: number;
  fuelPercent?: number;
  batteryPercent?: number;
  ignitionOn?: boolean;
  sensorFailure?: boolean;
  bleDisconnected?: boolean;
  advanceNavigation?: boolean;
  resetNavigation?: boolean;
}

/** Nova — the in-car companion character. Pure SVG/CSS, state-driven. */
function AssistantAvatar({ mood, size = 120 }: { mood: AssistantMood; size?: number }) {
  const mouth =
    mood === "speaking" ? "M62 74 q18 14 36 0" :
    mood === "happy" ? "M60 70 q20 20 40 0" :
    mood === "warning" ? "M62 82 q18 -10 36 0" :
    mood === "listening" ? "M70 76 q10 6 20 0" :
    "M66 74 q14 8 28 0";
  const eyes = mood === "thinking" ? "M52 52 h18 M90 52 h18" : mood === "warning" ? "M50 48 l18 8 M112 48 l-18 8" : "";
  return (
    <div className={`avatar mood-${mood}`} style={{ width: size, height: size }} aria-label={`${ASSISTANT_NAME} is ${mood}`}>
      <svg viewBox="0 0 160 160">
        <circle cx="80" cy="80" r="66" className="avatar-face" />
        <circle cx="58" cy="56" r="6" className="avatar-eye" />
        <circle cx="102" cy="56" r="6" className="avatar-eye" />
        {eyes && <path d={eyes} className="avatar-brow" fill="none" />}
        <path d={mouth} className="avatar-mouth" fill="none" />
        <circle cx="80" cy="22" r="5" className="avatar-antenna" />
        <path d="M80 27 v14" className="avatar-stem" fill="none" />
      </svg>
      {mood === "listening" && <span className="pulse-ring" />}
      {mood === "speaking" && <span className="pulse-ring slow" />}
    </div>
  );
}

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
interface CustomColors { bg: string; panel: string; ink: string; accent: string }
const DEFAULT_CUSTOM: CustomColors = { bg: "#0d0f14", panel: "#161920", ink: "#eceff4", accent: "#4cc2ff" };
function buildCustomTheme(c: CustomColors): ThemePreset {
  const [r, g, b] = hexToRgb(c.bg);
  const light = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.5;
  return {
    id: "custom", name: "My Theme", mode: light ? "light" : "dark", accent: c.accent,
    vars: {
      "--bg": c.bg, "--panel": c.panel, "--panel-2": mixHex(c.panel, c.ink, 0.1),
      "--line": mixHex(c.panel, c.ink, 0.22), "--ink": c.ink, "--muted": mixHex(c.ink, c.bg, 0.38),
    },
  };
}
const readJson = <T,>(key: string, fallback: T): T => {
  try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
};

export default function App() {
  const simRef = useRef<VehicleSimulator | undefined>(undefined);
  if (!simRef.current) {
    simRef.current = new VehicleSimulator();
    simRef.current.setTargetSpeed(42);
  }
  const navRef = useRef<NavigationSimulator | undefined>(undefined);
  if (!navRef.current) navRef.current = new NavigationSimulator();

  const [vehicle, setVehicle] = useState<VehicleState>(() => simRef.current!.snapshot());
  const [navTick, setNavTick] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const [screen, setScreen] = useState<Screen>("cluster");
  const [dataMode, setDataMode] = useState<DataMode>("simulated");
  const [brightness, setBrightness] = useState(100);
  const [trackIdx, setTrackIdx] = useState(0);
  const [info, setInfo] = useState<InfotainmentState>({
    ...TRACKS[0],
    isPlaying: false,
    volume: 60,
    source: "none",
    audioDeviceName: null,
    audioConnected: false,
  });
  const [mood, setMood] = useState<AssistantMood>("idle");
  const [messages, setMessages] = useState<AssistantMessage[]>([
    { role: "assistant", text: `Hi, I'm ${ASSISTANT_NAME}. Ask me about fuel, battery, the next turn, or music.`, source: "local", at: Date.now() },
  ]);
  const [draft, setDraft] = useState("");
  const [backendUrl, setBackendUrl] = useState(
    () => localStorage.getItem("backendUrl") || import.meta.env.VITE_BACKEND_URL || "http://localhost:8080",
  );
  const [backendState, setBackendState] = useState<"unknown" | "online" | "offline">("unknown");
  // v3 (simplified look): move everyone onto Graphite + plain background once.
  const themeV2 = localStorage.getItem("clusterThemeV") === "3";
  const [themeId, setThemeId] = useState(() => (themeV2 && localStorage.getItem("clusterTheme")) || "graphite");
  const [customColors, setCustomColors] = useState<CustomColors>(() => readJson("clusterCustomTheme", DEFAULT_CUSTOM));
  const allThemes = useMemo(() => [...THEMES, buildCustomTheme(customColors)], [customColors]);
  const theme = allThemes.find((t) => t.id === themeId) ?? THEMES[0];
  const [accent, setAccent] = useState(() => (themeV2 && localStorage.getItem("clusterAccent")) || "");
  const [sceneMode, setSceneMode] = useState<SceneMode>(() => (themeV2 && (localStorage.getItem("clusterScene") as SceneMode)) || "plain");
  const [sceneImage, setSceneImage] = useState<string | null>(() => localStorage.getItem("clusterSceneImage"));
  const [sceneMsg, setSceneMsg] = useState("");
  // Fixed 800x480 design canvas, scaled uniformly to whatever screen it runs on.
  const fitScale = () => Math.min(window.innerWidth / 800, window.innerHeight / 480);
  const [uiScale, setUiScale] = useState(fitScale);
  useEffect(() => {
    const onResize = () => setUiScale(fitScale());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  useEffect(() => { localStorage.setItem("clusterThemeV", "3"); }, []);
  useEffect(() => { localStorage.setItem("clusterCustomTheme", JSON.stringify(customColors)); }, [customColors]);
  useEffect(() => { localStorage.setItem("clusterScene", sceneMode); }, [sceneMode]);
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
      setSceneMode("image");
      try { localStorage.setItem("clusterSceneImage", data); setSceneMsg("Saved."); }
      catch { setSceneMsg("Image is too large to remember after a reload — it will show until you restart."); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); setSceneMsg("Could not read that image."); };
    img.src = url;
  };
  const effectiveAccent = accent || theme.accent;
  const [autoNavView, setAutoNavView] = useState(() => localStorage.getItem("clusterAutoNav") !== "0");
  const [trackPos, setTrackPos] = useState(0);
  const [fav, setFav] = useState(false);
  useEffect(() => { setTrackPos(0); }, [trackIdx]);
  useEffect(() => {
    if (!info.isPlaying) return;
    const id = window.setInterval(() => setTrackPos((p) => (p + 1) % TRACK_LEN), 1000);
    return () => window.clearInterval(id);
  }, [info.isPlaying]);
  const [mapDest, setMapDest] = useState("Visteon Regional Office, Goa");
  const [mapDraft, setMapDraft] = useState(mapDest);

  useEffect(() => { localStorage.setItem("clusterTheme", themeId); }, [themeId]);
  useEffect(() => { localStorage.setItem("clusterAccent", accent); }, [accent]);
  useEffect(() => { localStorage.setItem("clusterAutoNav", autoNavView ? "1" : "0"); }, [autoNavView]);

  // Simulation engine tick (~10 Hz) + clock.
  useEffect(() => {
    const id = setInterval(() => {
      simRef.current!.tick(0.1);
      navRef.current!.tick(0.1, simRef.current!.snapshot().speedKmh);
      setVehicle(simRef.current!.snapshot());
      setNavTick((n) => n + 1);
      setNow(new Date());
    }, 100);
    return () => clearInterval(id);
  }, []);

  // Simulator app (apps/simulator) drives this dashboard over BroadcastChannel.
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel("vehicle-sim");
    ch.onmessage = (ev: MessageEvent<SimMessage>) => {
      const m = ev.data ?? {};
      const sim = simRef.current!;
      if (typeof m.speedTargetKmh === "number") sim.setTargetSpeed(m.speedTargetKmh);
      if (typeof m.fuelPercent === "number" || typeof m.batteryPercent === "number") {
        sim.setOverrides({ fuelPercent: m.fuelPercent, batteryPercent: m.batteryPercent });
      }
      if (typeof m.ignitionOn === "boolean") sim.ignitionOn = m.ignitionOn;
      if (typeof m.sensorFailure === "boolean" || typeof m.bleDisconnected === "boolean") {
        sim.setFaults({ sensorFailure: m.sensorFailure, bleDisconnected: m.bleDisconnected });
      }
      if (m.advanceNavigation) navRef.current!.advance();
      if (m.resetNavigation) navRef.current!.reset();
      setVehicle(sim.snapshot());
    };
    return () => ch.close();
  }, []);

  const effective: VehicleState = useMemo(() => {
    void navTick;
    if (dataMode === "unavailable") {
      return {
        ...vehicle,
        speedKmh: 0,
        fuelPercent: null,
        batteryPercent: null,
        batteryVoltage: null,
        bleConnected: false,
        dataSource: "unavailable" as DataSource,
        warnings: vehicle.warnings.includes("sensor-fault") ? vehicle.warnings : (["sensor-fault"] as VehicleState["warnings"]),
      };
    }
    return { ...vehicle, dataSource: (dataMode === "simulated" ? "simulated" : dataMode) as DataSource };
  }, [vehicle, dataMode, navTick]);

  const navigation = navRef.current!.snapshot();
  // Car-mode behaviour: when a route becomes active (e.g. pushed from the
  // phone over BLE/backend), glide straight into the navigation view.
  const prevNavStatusRef = useRef(navigation.status);
  useEffect(() => {
    if (autoNavView && prevNavStatusRef.current !== "active" && navigation.status === "active") {
      setScreen("navigation");
    }
    prevNavStatusRef.current = navigation.status;
  }, [navigation.status, autoNavView]);

  // Floating Nova: peeks in on warnings, hides when idle, tappable.
  const novaDownX = useRef(0);
  const [novaVisible, setNovaVisible] = useState(true);
  useEffect(() => {
    if (screen === "assistant" || effective.warnings.length > 0) { setNovaVisible(true); return; }
    const t = window.setTimeout(() => setNovaVisible(false), 14000);
    return () => window.clearTimeout(t);
  }, [screen, mood, effective.warnings.length]);

  const unavailable = dataMode === "unavailable";
  const clock = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const bigClock = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const bigDate = now.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
  const hourNow = now.getHours();
  const greeting = hourNow < 12 ? "Good morning!" : hourNow < 17 ? "Good afternoon!" : "Good evening!";
  const greetingSub = effective.warnings.length > 0
    ? "There's a warning to check — tap Vehicle."
    : effective.fuelPercent !== null && effective.fuelPercent <= 20
      ? "Fuel is low — let's plan a stop."
      : info.isPlaying
        ? "Music's on — enjoy the drive."
        : "Let's hit the road!";
  const rangeKm = effective.fuelPercent === null ? null : Math.round(effective.fuelPercent * 6.2);
  const fmtDur = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  // Nova's on-stage mood: assistant state wins, otherwise vehicle context
  // (concerned on low fuel/battery, resting when ignition is off,
  // navigating while a route is active).
  const sceneMood: NovaMood = mood !== "idle"
    ? mood
    : effective.warnings.some((w) => w === "low-fuel" || w === "low-battery")
      ? "concerned"
      : !effective.ignitionOn
        ? "resting"
        : navigation.status === "active"
          ? "navigating"
          : "idle";

  const [pendingReply, setPendingReply] = useState<{ contact: string; message: string } | null>(null);

  const applyInfoAction = (action: AssistantResponse["action"]) => {
    if (!action) return;
    if (typeof action === "object" && action.type === "whatsapp-reply") {
      // The companion phone's notification-reply bridge performs the actual
      // send; here we surface the prepared reply honestly in the UI.
      setPendingReply({ contact: action.contact, message: action.message });
      return;
    }
    if (typeof action === "object" && action.type === "open-url") {
      window.open(action.url, "_blank", "noopener,noreferrer");
      return;
    }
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

  const sendAssistant = async (rawText: string) => {
    const text = rawText.trim();
    if (!text) return;
    setMessages((m) => [...m, { role: "user", text, at: Date.now() }]);
    setDraft("");
    setMood("thinking");
    const ctx = { vehicle: effective, navigation, infotainment: info };
    let response: AssistantResponse | null = null;

    try {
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
    if (!response) {
      response = {
        text: "I can answer vehicle questions locally — try fuel, battery, speed, next turn, or music. For general questions, start the backend with a Groq key configured.",
        source: "fallback",
        mood: "warning",
        dataSource: effective.dataSource,
      };
    }
    const r = response;
    applyInfoAction(r.action);
    setMood(r.mood === "warning" ? "warning" : "speaking");
    setMessages((m) => [...m, { role: "assistant", text: r.text, source: r.source, at: Date.now() }]);
    window.setTimeout(() => setMood((cur) => (cur === "thinking" ? "idle" : cur === "speaking" || cur === "warning" ? "idle" : cur)), 2600);
  };

  const startListening = () => {
    setMood("listening");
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
      window.setTimeout(() => {
        setMood("idle");
        setMessages((m) => [...m, {
          role: "assistant",
          text: "Voice recognition isn't available in this browser/engine. Type your question below — on the Pi this button will use the configured STT provider (see docs).",
          source: "fallback", at: Date.now(),
        }]);
      }, 900);
      return;
    }
    const rec = new Ctor();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.onresult = (e) => { void sendAssistant(e.results[0][0].transcript); };
    rec.onerror = () => setMood("idle");
    rec.onend = () => setMood((cur) => (cur === "listening" ? "idle" : cur));
    try { rec.start(); } catch { setMood("idle"); }
  };

  const cycleTrack = (dir: 1 | -1) => {
    const nextIdx = (trackIdx + dir + TRACKS.length) % TRACKS.length;
    setTrackIdx(nextIdx);
    setInfo((p) => ({ ...p, ...TRACKS[nextIdx], isPlaying: true }));
  };

  const warnings = effective.warnings;

  return (
    <div className="viewport" style={{ background: theme.vars["--bg"] }}>
    <div
      className="kiosk"
      data-theme={theme.mode}
      style={{
        filter: `brightness(${brightness / 100})`,
        transform: `scale(${uiScale})`,
        ...theme.vars,
        "--amber": effectiveAccent,
      } as CSSProperties}
    >
      <NightScene mode={sceneMode} imageUrl={sceneImage} dim={screen !== "cluster"} />
      <aside className="rail" aria-label="Cluster screens">
        <div className="brand" aria-hidden>
          <Icon name="carF" size={28} />
        </div>
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            className={`rail-btn ${screen === item.id ? "active" : ""}`}
            onClick={() => setScreen(item.id)}
            aria-pressed={screen === item.id}
          >
            <Icon name={item.icon} size={22} />
            <span>{item.label}</span>
            {item.id === "vehicle" && warnings.length > 0 && <span className="rail-dot" />}
          </button>
        ))}
      </aside>

      <div className="main-col">
        <header className="topbar">
          <span className="ts-clock">{clock}<small>{bigDate}</small></span>
          <div className="head-warnings">
            {warnings.map((w) => (
              <span key={w} className="warn-chip">▲ {WARNING_LABELS[w]}</span>
            ))}
          </div>
          <div className="top-status">
            <button
              className={`ts-icon ${effective.bleConnected ? "on" : "off"}`}
              onClick={() => setScreen("bluetooth")}
              aria-label={`Bluetooth — ${effective.bleConnected ? "connected" : "offline"}`}
            >
              <Icon name="bluetooth" size={18} />
            </button>
            <span className={`ts-icon ${backendState === "online" ? "on" : "off"}`} title={`Backend ${backendState}`}>
              <Icon name="wifi" size={18} />
            </span>
          </div>
        </header>

        <main className="stage">
          {screen === "cluster" && (
            <section className="screen home">
              <div className="drive-col">
                <div className="meter">
                  <div className="meter-head">
                    <span>Fuel</span>
                    <strong>{unavailable || effective.fuelPercent === null ? "—" : `${effective.fuelPercent}%`}</strong>
                  </div>
                  <span className={`bar ${effective.fuelPercent !== null && effective.fuelPercent <= 20 ? "low" : ""}`}>
                    <i style={{ width: `${unavailable ? 0 : effective.fuelPercent ?? 0}%` }} />
                  </span>
                </div>
                <div className="meter">
                  <div className="meter-head">
                    <span>Battery</span>
                    <strong>{unavailable || effective.batteryPercent === null ? "—" : `${effective.batteryPercent}%`}</strong>
                  </div>
                  <span className={`bar ${effective.batteryPercent !== null && effective.batteryPercent <= 20 ? "low" : ""}`}>
                    <i style={{ width: `${unavailable ? 0 : effective.batteryPercent ?? 0}%` }} />
                  </span>
                  <small className="muted">{effective.batteryVoltage === null ? "" : `${effective.batteryVoltage.toFixed(1)} V`}</small>
                </div>
                <span className="muted source-line">From ESP32 · {effective.dataSource}</span>
              </div>

              <div
                className="nova-cell"
                role="button"
                tabIndex={0}
                aria-label={`Talk to ${ASSISTANT_NAME}`}
                title="Tap to talk · drag to spin"
                onPointerDown={(e) => { novaDownX.current = e.clientX; }}
                onClick={(e) => { if (Math.abs(e.clientX - novaDownX.current) < 6) setScreen("assistant"); }}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setScreen("assistant"); }}
              >
                <Nova3D
                  mood={sceneMood}
                  accent={effectiveAccent}
                  size={320}
                  pixelScale={uiScale}
                  pointing={navigation.status === "active"}
                  fallback={<AssistantAvatar mood={mood} size={160} />}
                />
                <button
                  className={`ask-nova ${mood === "listening" ? "live" : ""}`}
                  onClick={(e) => { e.stopPropagation(); setScreen("assistant"); startListening(); }}
                >
                  <Icon name="mic" size={16} /> {mood === "listening" ? "Listening…" : `Ask ${ASSISTANT_NAME}`}
                </button>
              </div>

              <div className="side-col">
                <div className="card music-card">
                  <div className="music-meta">
                    <strong>{info.trackTitle.replace(/\s*\(Demo Track\)/, "")}</strong>
                    <small title="Demo track">{info.artist}</small>
                  </div>
                  <div className="track-progress" aria-hidden>
                    <span style={{ width: `${(trackPos / TRACK_LEN) * 100}%` }} />
                  </div>
                  <div className="music-controls">
                    <button onClick={() => cycleTrack(-1)} aria-label="Previous track"><Icon name="prev" size={20} /></button>
                    <button
                      className="mini-play"
                      onClick={() => setInfo((p) => ({ ...p, isPlaying: !p.isPlaying }))}
                      aria-label={info.isPlaying ? "Pause" : "Play"}
                    >
                      <Icon name={info.isPlaying ? "pause" : "play"} size={20} stroke={2.6} />
                    </button>
                    <button onClick={() => cycleTrack(1)} aria-label="Next track"><Icon name="next" size={20} /></button>
                  </div>
                </div>

                <button className="card turn-card" onClick={() => setScreen("navigation")}>
                  <span className="turn-glyph">{MANEUVER_GLYPHS[navigation.maneuver]}</span>
                  <span className="turn-text">
                    <strong>{navigation.distanceToNextManeuver !== null ? `${navigation.distanceToNextManeuver} m` : "No route"}</strong>
                    <small>{navigation.currentInstruction}</small>
                  </span>
                </button>
              </div>
            </section>
          )}

{screen === "navigation" && (
          <section className="screen scroll-screen">
            <h2>Navigation</h2>
            <div className="nav-hero">
              <span className="nav-glyph">{MANEUVER_GLYPHS[navigation.maneuver]}</span>
              <div>
                <p className="nav-instruction">{navigation.currentInstruction}</p>
                <p className="nav-sub">
                  {navigation.status}
                  {navigation.distanceToNextManeuver !== null ? ` · in ${navigation.distanceToNextManeuver} m` : ""}
                  {navigation.roadName ? ` · ${navigation.roadName}` : ""}
                </p>
              </div>
            </div>
            <div className="stat-row">
              <div className="stat"><span>Destination</span><strong>{navigation.destination}</strong></div>
              <div className="stat"><span>ETA</span><strong>{navigation.etaMinutes ?? "—"} min</strong></div>
              <div className="stat"><span>Remaining</span><strong>{navigation.remainingDistanceM !== null ? `${(navigation.remainingDistanceM / 1000).toFixed(1)} km` : "—"}</strong></div>
              <div className="stat"><span>Source</span><strong>{navigation.dataSource}</strong></div>
            </div>
            <div className="map-panel">
              <iframe
                title={`Map preview for ${mapDest}`}
                src={`https://maps.google.com/maps?q=${encodeURIComponent(mapDest)}&z=14&output=embed`}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
              <form
                className="map-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (mapDraft.trim()) {
                    setMapDest(mapDraft.trim());
                    navRef.current!.destination = mapDraft.trim();
                  }
                }}
              >
                <input
                  value={mapDraft}
                  onChange={(e) => setMapDraft(e.target.value)}
                  aria-label="Destination for map preview"
                  placeholder="Destination, e.g. Visteon Regional Office, Goa"
                />
                <button type="submit">Show destination</button>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(mapDest)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open directions in Google Maps ↗
                </a>
              </form>
              <p className="note" style={{ marginBottom: 0 }}>
                Map preview (Google Maps embed) shows the destination area when online.
                The live turn instructions above come from the companion app over BLE/backend —
                Android does not expose a system-wide turn-by-turn feed, so the phone forwards
                them (see docs/simulation.md).
              </p>
            </div>
            <p className="note">
              Simulated route for now. In the vehicle build the Android companion app pushes live
              instructions here (see docs/ble-protocol.md) — Android does not expose a universal
              turn-by-turn feed, so the app must create/forward its own instruction stream.
            </p>
          </section>
        )}

        {screen === "media" && (
          <section className="screen scroll-screen">
            <h2>Infotainment</h2>
            <div className="media-hero">
              <div className={`artwork ${info.isPlaying ? "playing" : ""}`} aria-hidden>
                <span /><span /><span /><span /><span />
              </div>
              <div>
                <p className="track-title">{info.trackTitle}</p>
                <p className="track-artist">{info.artist}</p>
                <p className="nav-sub">
                  {info.audioConnected ? `Bluetooth speaker: ${info.audioDeviceName ?? "connected"}` : "No Bluetooth audio device connected (simulated playback state)"}
                </p>
              </div>
            </div>
            <div className="transport">
              <button onClick={() => cycleTrack(-1)} aria-label="Previous track">⏮</button>
              <button className="play-btn" onClick={() => setInfo((p) => ({ ...p, isPlaying: !p.isPlaying }))} aria-label={info.isPlaying ? "Pause" : "Play"}>
                {info.isPlaying ? "⏸" : "▶"}
              </button>
              <button onClick={() => cycleTrack(1)} aria-label="Next track">⏭</button>
            </div>
            <label className="volume-row">
              Volume {info.volume}%
              <input
                type="range" min={0} max={100} value={info.volume}
                onChange={(e) => setInfo((p) => ({ ...p, volume: Number(e.target.value) }))}
              />
            </label>
            <p className="note">
              Controls are real state here; actual audio output is Bluetooth Classic A2DP from the
              Raspberry Pi to the external speaker (BLE is never used for audio). Track metadata is
              demo/simulated until a media source is wired on the Pi.
            </p>
          </section>
        )}

        {screen === "vehicle" && (
          <section className="screen scroll-screen">
            <h2>Vehicle</h2>
            <div className="stat-row">
              <div className="stat"><span>Fuel</span><strong>{effective.fuelPercent === null ? "Unavailable" : `${effective.fuelPercent}%`}</strong></div>
              <div className="stat"><span>Battery</span><strong>{effective.batteryPercent === null ? "Unavailable" : `${effective.batteryPercent}%`}</strong></div>
              <div className="stat"><span>System voltage</span><strong>{effective.batteryVoltage === null ? "Unavailable" : `${effective.batteryVoltage.toFixed(1)} V`}</strong></div>
              <div className="stat"><span>Odometer</span><strong>{effective.odometerKm.toFixed(1)} km</strong></div>
              <div className="stat"><span>Gear</span><strong>{effective.gear}</strong></div>
              <div className="stat"><span>Data source</span><strong>{effective.dataSource}</strong></div>
            </div>
            <h3>Warnings</h3>
            {warnings.length === 0 ? (
              <p className="note">No active warnings.</p>
            ) : (
              <ul className="warn-list">
                {warnings.map((w) => <li key={w}>▲ {WARNING_LABELS[w]}</li>)}
              </ul>
            )}
            <h3>Sensors</h3>
            <ul className="sensor-list">
              <li>Fuel level sensor — {effective.fuelPercent === null ? "unavailable" : "reporting"}</li>
              <li>Battery sensor — {effective.batteryPercent === null ? "unavailable" : "reporting"}</li>
              <li>Speed input — {unavailable ? "unavailable" : "reporting"}</li>
              <li>BLE link — {effective.bleConnected ? "connected" : "disconnected"}</li>
            </ul>
            <p className="note">On real hardware these values come from the ESP32 ADC inputs (calibration pending — see docs/esp32-setup.md). Unavailable readings are shown as unavailable, never estimated.</p>
          </section>
        )}

        {screen === "assistant" && (
          <section className="screen assistant-screen">
            <div className="assistant-head">
              <Nova3D
                mood={mood}
                accent={effectiveAccent}
                size={150}
                fallback={<AssistantAvatar mood={mood} size={104} />}
              />
              <div>
                <h2>{ASSISTANT_NAME}</h2>
                <p className="nav-sub">Vehicle companion · status: {mood} · data: {effective.dataSource}</p>
                <div className="quick-prompts">
                  {["How much fuel do I have?", "What's my battery level?", "What's the next turn?", "Play some music", "Any warnings?", "Reply to Sara on WhatsApp saying I'm driving, will call soon", "Open Google Maps"].map((q) => (
                    <button key={q} onClick={() => void sendAssistant(q)}>{q}</button>
                  ))}
                </div>
              </div>
            </div>
            {pendingReply && (
              <div className="reply-banner" role="status">
                <span>💬 WhatsApp reply prepared for <strong>{pendingReply.contact}</strong>: “{pendingReply.message}”</span>
                <small>Sent via the companion phone&apos;s notification-reply bridge when WhatsApp shows the reply action — tap the notification on the phone to confirm.</small>
                <button onClick={() => setPendingReply(null)} aria-label="Dismiss">×</button>
              </div>
            )}
            <div className="chat-log" aria-live="polite">
              {messages.map((m, i) => (
                <div key={i} className={`bubble ${m.role}`}>
                  <p>{m.text}</p>
                  {m.source && <small>{m.source}</small>}
                </div>
              ))}
            </div>
            <form
              className="chat-form"
              onSubmit={(e) => { e.preventDefault(); void sendAssistant(draft); }}
            >
              <button type="button" className={`mic-btn ${mood === "listening" ? "live" : ""}`} onClick={startListening} aria-label="Talk to Nova">
                🎙
              </button>
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Ask Nova about fuel, battery, navigation…"
                aria-label="Message Nova"
              />
              <button type="submit" className="send-btn">Send</button>
            </form>
          </section>
        )}

        {screen === "bluetooth" && (
          <section className="screen scroll-screen">
            <h2>Bluetooth</h2>
            <div className="stat-row">
              <div className="stat"><span>BLE (vehicle data)</span><strong>{effective.bleConnected ? "Connected" : "Disconnected"}</strong></div>
              <div className="stat"><span>Peer</span><strong>{dataMode === "esp32" ? "ESP32 (pending transport)" : dataMode === "simulated" ? "Browser simulator" : "—"}</strong></div>
              <div className="stat"><span>BT audio (A2DP)</span><strong>{info.audioConnected ? (info.audioDeviceName ?? "Connected") : "Not connected"}</strong></div>
              <div className="stat"><span>Backend</span><strong>{backendState}</strong></div>
            </div>
            <div className="btn-row">
              <button onClick={() => simRef.current!.setFaults({ bleDisconnected: effective.bleConnected })}>
                {effective.bleConnected ? "Simulate disconnect" : "Reconnect (simulated)"}
              </button>
              <button onClick={() => setInfo((p) => ({
                ...p,
                audioConnected: !p.audioConnected,
                audioDeviceName: !p.audioConnected ? "BT Speaker (simulated)" : null,
                source: !p.audioConnected ? "bluetooth-audio" : "none",
              }))}>
                {info.audioConnected ? "Disconnect BT speaker (sim)" : "Connect BT speaker (sim)"}
              </button>
            </div>
            <div className="btn-row">
              <button
                onClick={() => {
                  navRef.current!.advance();
                  setScreen("navigation");
                }}
              >
                Receive navigation from phone (simulated push)
              </button>
            </div>
            <p className="note">
              BLE carries vehicle/navigation/control data only. Audio uses Bluetooth Classic A2DP
              from the Pi. The Pi's single radio must time-share BLE + A2DP — if that proves
              unreliable, use a second USB Bluetooth dongle for A2DP (see docs/raspberry-pi-setup.md).
              Real BLE pairing is implemented in the ESP32 firmware and Android app; this screen
              reflects the simulated transport until then.
            </p>
          </section>
        )}

        {screen === "settings" && (
          <section className="screen scroll-screen">
            <h2>Settings</h2>
            <h3>Appearance — theme &amp; colour</h3>
            <div className="mode-grid" role="radiogroup" aria-label="Theme">
              {allThemes.map((t) => (
                <button
                  key={t.id}
                  role="radio"
                  aria-checked={themeId === t.id}
                  className={`mode-card ${themeId === t.id ? "active" : ""}`}
                  onClick={() => { setThemeId(t.id); setAccent(""); }}
                >
                  <strong>{t.name} <small>· {t.mode}</small></strong>
                  <span className="theme-swatches" aria-hidden>
                    <i style={{ background: t.vars["--bg"] }} />
                    <i style={{ background: t.vars["--panel-2"] }} />
                    <i style={{ background: t.accent }} />
                    <i style={{ background: t.vars["--ink"] }} />
                  </span>
                </button>
              ))}
            </div>
            <div className="accent-row">
              <span>Accent colour</span>
              {ACCENT_SWATCHES.map((c) => (
                <button
                  key={c}
                  className={`accent-dot ${effectiveAccent === c ? "chosen" : ""}`}
                  style={{ background: c }}
                  aria-label={`Accent ${c}`}
                  onClick={() => setAccent(c)}
                />
              ))}
              <label className="custom-accent">
                Custom
                <input
                  type="color"
                  value={effectiveAccent}
                  onChange={(e) => setAccent(e.target.value)}
                  aria-label="Custom accent colour"
                />
              </label>
              <button className="mini-btn" onClick={() => setAccent("")}>Reset to theme accent</button>
            </div>
            <h3>Custom theme</h3>
            <div className="custom-theme">
              {([
                ["bg", "Background"],
                ["panel", "Cards & panels"],
                ["ink", "Text"],
                ["accent", "Glow / accent"],
              ] as [keyof CustomColors, string][]).map(([k, label]) => (
                <label key={k} className="color-field">
                  <input
                    type="color"
                    value={customColors[k]}
                    onChange={(e) => { setCustomColors((c) => ({ ...c, [k]: e.target.value })); setThemeId("custom"); setAccent(""); }}
                  />
                  <span>{label}</span>
                </label>
              ))}
              <button className="mini-btn" onClick={() => { setCustomColors(DEFAULT_CUSTOM); }}>Reset custom colours</button>
            </div>
            <h3>Background</h3>
            <div className="mode-grid" role="radiogroup" aria-label="Background">
              {([
                ["plain", "Plain", "Solid theme colour (default)"],
                ["landscape", "Night landscape (3D)", "Layered mountains and lake with depth parallax"],
                ["image", "My image", sceneImage ? "Your uploaded picture" : "Upload a picture below"],
              ] as [SceneMode, string, string][]).map(([m, label, desc]) => (
                <button
                  key={m}
                  role="radio"
                  aria-checked={sceneMode === m}
                  className={`mode-card ${sceneMode === m ? "active" : ""}`}
                  onClick={() => setSceneMode(m)}
                  disabled={m === "image" && !sceneImage}
                >
                  <strong>{label}</strong>
                  <small>{desc}</small>
                </button>
              ))}
            </div>
            <div className="accent-row">
              <label className="mini-btn upload-btn">
                Upload background image…
                <input type="file" accept="image/*" onChange={(e) => onSceneUpload(e.target.files?.[0])} />
              </label>
              {sceneImage && (
                <button className="mini-btn" onClick={() => {
                  setSceneImage(null);
                  localStorage.removeItem("clusterSceneImage");
                  if (sceneMode === "image") setSceneMode("landscape");
                  setSceneMsg("");
                }}>Remove image</button>
              )}
              {sceneMsg && <span>{sceneMsg}</span>}
            </div>
            <h3>Driving behaviour</h3>
            <label className="check-row">
              <input
                type="checkbox"
                checked={autoNavView}
                onChange={(e) => setAutoNavView(e.target.checked)}
              />
              Glide into navigation view automatically when a route becomes active (phone push)
            </label>
            <h3>Data mode</h3>
            <div className="mode-grid" role="radiogroup" aria-label="Data mode">
              {([
                ["simulated", "Simulation", "Browser vehicle engine + simulator app"],
                ["esp32", "ESP32", "Awaiting BLE transport from ESP32 firmware"],
                ["raspberry-pi", "Raspberry Pi", "Pi services (backend + BT audio)"],
                ["unavailable", "Unavailable", "All readings blanked; assistant reports unavailable"],
              ] as [DataMode, string, string][]).map(([mode, label, desc]) => (
                <button
                  key={mode}
                  role="radio"
                  aria-checked={dataMode === mode}
                  className={`mode-card ${dataMode === mode ? "active" : ""}`}
                  onClick={() => setDataMode(mode)}
                >
                  <strong>{label}</strong>
                  <small>{desc}</small>
                </button>
              ))}
            </div>
            <h3>Display</h3>
            <label className="volume-row">
              Brightness {brightness}%
              <input type="range" min={40} max={100} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} />
            </label>
            <h3>Backend (Next.js API)</h3>
            <label className="field">
              Backend URL
              <input
                value={backendUrl}
                onChange={(e) => setBackendUrl(e.target.value)}
                onBlur={() => localStorage.setItem("backendUrl", backendUrl)}
              />
            </label>
            <p className="note">
              Local dev default: http://localhost:8080. Deployed backend (Vercel) URL can be pasted
              here. The Groq key never lives in this app — only the backend holds it.
              Cluster build 0.1.0 · 800×480 kiosk layout · touch targets ≥ 44px.
            </p>
          </section>
        )}
        </main>
      </div>

      {/* Floating Nova companion — wanders in, hides when idle, reacts to touch */}
      {screen !== "assistant" && screen !== "cluster" && (
        novaVisible ? (
          <div className={`nova-float mood-${mood}`} aria-label={`${ASSISTANT_NAME} companion`}>
            <button
              className="nova-float-btn"
              onPointerDown={() => {
                setMood("happy");
                window.setTimeout(() => setMood((cur) => (cur === "happy" ? "idle" : cur)), 1400);
              }}
              onClick={() => setScreen("assistant")}
              aria-label={`Talk to ${ASSISTANT_NAME}`}
            >
              <Nova3D
                mood={mood}
                accent={effectiveAccent}
                size={84}
                fallback={<AssistantAvatar mood={mood} size={62} />}
              />
            </button>
            <div className="nova-float-label">
              <strong>{ASSISTANT_NAME}</strong>
              <small>{warnings.length > 0 ? "⚠ something needs you" : mood === "idle" ? "tap me to talk" : mood}</small>
            </div>
            <button className="nova-hide" onClick={() => setNovaVisible(false)} aria-label={`Hide ${ASSISTANT_NAME}`}>×</button>
          </div>
        ) : (
          <button
            className="nova-orb"
            onClick={() => setNovaVisible(true)}
            aria-label={`Show ${ASSISTANT_NAME}`}
            title={ASSISTANT_NAME}
          >
            ✦
          </button>
        )
      )}
    </div>
    </div>
  );
}
