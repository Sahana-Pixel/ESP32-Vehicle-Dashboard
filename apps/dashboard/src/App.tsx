import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { VehicleSimulator } from "@cluster/vehicle-core";
import { MANEUVER_GLYPHS, NavigationSimulator } from "@cluster/navigation";
import { ASSISTANT_NAME, handleLocalIntent, type AssistantResponse } from "@cluster/ai-assistant";
import Nova3D, { type NovaMood } from "./components/Nova3D";
import Icon from "./components/Icons";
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
    id: "nova", name: "Nova Night", mode: "dark", accent: "#3ec9ff",
    vars: { "--bg": "#050818", "--panel": "#0b1237", "--panel-2": "#141d52", "--line": "#27388a", "--ink": "#f2f5ff", "--muted": "#9aa8de" },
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

const ACCENT_SWATCHES = ["#3ec9ff", "#a78bfa", "#f2b33d", "#43d6b5", "#38bdf8", "#e5533d", "#a3e635", "#fb7185"];

const NAV_ITEMS: { id: Screen; label: string; icon: string }[] = [
  { id: "cluster", label: "Home", icon: "home" },
  { id: "navigation", label: "Navigate", icon: "nav" },
  { id: "media", label: "Music", icon: "music" },
  { id: "bluetooth", label: "Phone", icon: "phone" },
  { id: "vehicle", label: "Vehicle", icon: "vehicle" },
  { id: "assistant", label: ASSISTANT_NAME, icon: "nova" },
  { id: "settings", label: "Settings", icon: "settings" },
];

// Demo weather until a weather source is wired (shown with a "demo" tag).
const DEMO_WEATHER = { tempC: 24, label: "Partly Cloudy" };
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
  const [themeId, setThemeId] = useState(() => localStorage.getItem("clusterTheme") || "nova");
  const theme = THEMES.find((t) => t.id === themeId) ?? THEMES[0];
  const [accent, setAccent] = useState(() => localStorage.getItem("clusterAccent") || "");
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
    <div
      className="kiosk"
      data-theme={theme.mode}
      style={{
        filter: `brightness(${brightness / 100})`,
        ...theme.vars,
        "--amber": effectiveAccent,
      } as CSSProperties}
    >
      <aside className="rail" aria-label="Cluster screens">
        <div className="brand" aria-hidden>
          <Icon name="car" size={34} stroke={1.6} />
        </div>
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            className={`rail-btn ${screen === item.id ? "active" : ""}`}
            onClick={() => setScreen(item.id)}
            aria-pressed={screen === item.id}
          >
            <Icon name={item.icon} size={24} />
            <span>{item.label}</span>
            {item.id === "vehicle" && warnings.length > 0 && <span className="rail-dot" />}
          </button>
        ))}
      </aside>

      <div className="main-col">
        <header className="topbar">
          <span className="tagline">Drive Smart <i aria-hidden>•</i> Stay Ahead</span>
          <div className="head-warnings">
            {warnings.map((w) => (
              <span key={w} className="warn-chip">▲ {WARNING_LABELS[w]}</span>
            ))}
          </div>
          <div className="top-status">
            <span className={`ts-icon ${effective.bleConnected ? "on" : "off"}`} title={effective.bleConnected ? "BLE connected" : "BLE offline"}>
              <Icon name="bluetooth" size={20} />
            </span>
            <span className={`ts-icon ${backendState === "online" ? "on" : "off"}`} title={`Backend ${backendState}`}>
              <Icon name="wifi" size={20} />
            </span>
            <span className="ts-icon on" title={`Data: ${effective.dataSource}`}>
              <Icon name="signal" size={20} />
            </span>
            <span className="ts-temp" title="Demo weather">{DEMO_WEATHER.tempC}°C</span>
            <span className="ts-clock">{clock}</span>
          </div>
        </header>

        <main className="stage">
          {screen === "cluster" && (
            <section className="screen home">
              <div className="hero">
                <svg className="hero-bg" viewBox="0 0 450 350" preserveAspectRatio="xMidYMax slice" aria-hidden>
                  <defs>
                    <radialGradient id="planet" cx="30%" cy="35%" r="75%">
                      <stop offset="0" stopColor="var(--amber)" stopOpacity="0.05" />
                      <stop offset="0.7" stopColor="#6d4bd8" stopOpacity="0.14" />
                      <stop offset="1" stopColor="var(--amber)" stopOpacity="0.55" />
                    </radialGradient>
                    <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" stopColor="#0a1442" />
                      <stop offset="1" stopColor="#120a36" />
                    </linearGradient>
                    <linearGradient id="ridge" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" stopColor="#1a2a6e" />
                      <stop offset="1" stopColor="#0a1238" />
                    </linearGradient>
                  </defs>
                  <circle cx="395" cy="130" r="130" fill="url(#planet)" />
                  <circle cx="395" cy="130" r="130" fill="none" stroke="var(--amber)" strokeOpacity="0.35" strokeWidth="1.5" />
                  {[[40, 30], [90, 70], [150, 22], [210, 48], [262, 20], [318, 56], [120, 110], [30, 140], [230, 100], [350, 18]].map(([x, y], i) => (
                    <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 1.6 : 1} fill="#cfe0ff" className="star" style={{ animationDelay: `${i * 0.37}s` }} />
                  ))}
                  <path d="M0 232 L52 188 L96 214 L158 160 L214 208 L262 176 L318 214 L372 184 L450 226 L450 350 L0 350 Z" fill="url(#ridge)" opacity="0.9" />
                  <path d="M0 246 L70 222 L140 242 L220 214 L300 244 L380 222 L450 244 L450 350 L0 350 Z" fill="#0b1240" opacity="0.95" />
                  <rect x="0" y="238" width="450" height="112" fill="url(#ground)" />
                  <rect x="0" y="238" width="450" height="2" fill="var(--amber)" opacity="0.5" />
                  <g stroke="var(--amber)" strokeOpacity="0.22" strokeWidth="1">
                    {[-200, -120, -50, 20, 90, 160, 230, 300, 370, 450, 530, 650].map((x, i) => (
                      <line key={i} x1={225 + (x - 225) * 0.12} y1="240" x2={x} y2="350" />
                    ))}
                    {[256, 276, 300, 330].map((y) => (
                      <line key={y} x1="0" y1={y} x2="450" y2={y} strokeOpacity="0.12" />
                    ))}
                  </g>
                </svg>

                <div className="hero-clock">
                  <div className="big-clock">
                    {bigClock.replace(/\s?[AP]M$/i, "")}
                    {/[AP]M$/i.test(bigClock) && <small>{bigClock.slice(-2).toUpperCase()}</small>}
                  </div>
                  <div className="big-date">{bigDate}</div>
                </div>

                <div className="speed-chip" aria-label={`Speed ${effective.speedKmh} kilometres per hour`}>
                  <strong>{unavailable ? "—" : effective.speedKmh}</strong>
                  <span>km/h</span>
                  <em>{unavailable ? "—" : effective.gear}</em>
                </div>

                <div
                  className="nova-hero"
                  role="button"
                  tabIndex={0}
                  aria-label={`Talk to ${ASSISTANT_NAME}`}
                  title="Drag to spin · tap to talk"
                  onPointerDown={(e) => { novaDownX.current = e.clientX; }}
                  onClick={(e) => { if (Math.abs(e.clientX - novaDownX.current) < 6) setScreen("assistant"); }}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setScreen("assistant"); }}
                >
                  <Nova3D
                    mood={sceneMood}
                    accent={effectiveAccent}
                    size={380}
                    pointing={navigation.status === "active"}
                    fallback={<AssistantAvatar mood={mood} size={180} />}
                  />
                  {info.isPlaying && <span className="float-note" aria-hidden>♪</span>}
                </div>

                <button className="greeting-bubble" onClick={() => setScreen("assistant")}>
                  <strong>{greeting} <span aria-hidden>👋</span></strong>
                  <small>{greetingSub}</small>
                </button>
              </div>

              <div className="side-col">
                <div className="music-card">
                  <div className="music-card-head">
                    <span className="art" aria-hidden><Icon name="music" size={30} stroke={2} /></span>
                    <div className="music-meta">
                      <strong>{info.trackTitle.replace(/\s*\(Demo Track\)/, "")}</strong>
                      <small title="Demo track">{info.artist}</small>
                    </div>
                    <button className={`fav-btn ${fav ? "on" : ""}`} onClick={() => setFav((f) => !f)} aria-label="Favourite track (demo)">
                      <Icon name="heart" size={22} style={fav ? { fill: "currentColor" } : undefined} />
                    </button>
                  </div>
                  <div className="track-row">
                    <div className="track-progress" aria-hidden>
                      <span style={{ width: `${(trackPos / TRACK_LEN) * 100}%` }} />
                      <i style={{ left: `${(trackPos / TRACK_LEN) * 100}%` }} />
                    </div>
                    <small>{fmtDur(trackPos)} / {fmtDur(TRACK_LEN)}</small>
                  </div>
                  <div className="music-controls">
                    <button onClick={() => cycleTrack(-1)} aria-label="Previous track"><Icon name="prev" size={24} /></button>
                    <button
                      className="mini-play"
                      onClick={() => setInfo((p) => ({ ...p, isPlaying: !p.isPlaying }))}
                      aria-label={info.isPlaying ? "Pause" : "Play"}
                    >
                      <Icon name={info.isPlaying ? "pause" : "play"} size={24} stroke={3} />
                    </button>
                    <button onClick={() => cycleTrack(1)} aria-label="Next track"><Icon name="next" size={24} /></button>
                  </div>
                </div>

                <button className="navmini-card" onClick={() => setScreen("navigation")}>
                  <svg className="map-bg" viewBox="0 0 236 130" preserveAspectRatio="xMidYMid slice" aria-hidden>
                    <g stroke="var(--line)" strokeWidth="1" fill="var(--panel-2)" opacity="0.8">
                      {[[8, 10], [64, 6], [8, 62], [70, 66], [128, 12], [140, 70], [196, 10], [190, 74]].map(([x, y], i) => (
                        <rect key={i} x={x} y={y} width="46" height="40" rx="3" />
                      ))}
                    </g>
                    <path d="M120 130 L132 80 L150 0" stroke="var(--amber)" strokeWidth="5" fill="none" strokeLinecap="round" opacity="0.9" />
                    <path d="M120 130 L132 80 L150 0" stroke="#fff" strokeWidth="1.5" fill="none" strokeOpacity="0.5" />
                    <path d="M101 104 L119 80 L134 104 L119 96 Z" fill="var(--amber)" />
                  </svg>
                  <span className="turn-chip">
                    <b>{MANEUVER_GLYPHS[navigation.maneuver]}</b>
                    <span>
                      <strong>{navigation.distanceToNextManeuver !== null ? `${navigation.distanceToNextManeuver} m` : "—"}</strong>
                      <small>{navigation.currentInstruction}</small>
                    </span>
                  </span>
                </button>
              </div>

              <div className="info-row">
                <div className="info-card">
                  <span className="info-icon fuel"><Icon name="fuel" size={34} stroke={1.7} /></span>
                  <div className="info-text">
                    <small>Fuel</small>
                    <strong>{unavailable || effective.fuelPercent === null ? "—" : `${effective.fuelPercent}%`}</strong>
                    <span className={`bar ${effective.fuelPercent !== null && effective.fuelPercent <= 20 ? "low" : ""}`}>
                      <i style={{ width: `${unavailable ? 0 : effective.fuelPercent ?? 0}%` }} />
                    </span>
                  </div>
                </div>
                <div className="info-card">
                  <span className="info-icon"><Icon name="road" size={36} stroke={1.7} /></span>
                  <div className="info-text">
                    <small>Range (est.)</small>
                    <strong>{unavailable || rangeKm === null ? "—" : `${rangeKm} km`}</strong>
                  </div>
                </div>
                <div className="info-card">
                  <span className="info-icon sun"><Icon name="cloud" size={36} stroke={1.7} /></span>
                  <div className="info-text">
                    <small>Weather <em>demo</em></small>
                    <strong>{DEMO_WEATHER.tempC}°C</strong>
                    <small>{DEMO_WEATHER.label}</small>
                  </div>
                </div>
                <button className="explore" onClick={() => setScreen("assistant")}>
                  <Icon name="star4" size={30} />
                  <strong>Explore More</strong>
                  <Icon name="chevron" size={22} stroke={2.4} />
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
              {THEMES.map((t) => (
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
  );
}
