import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, BackHandler, KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Overpass_400Regular, Overpass_600SemiBold, Overpass_700Bold, Overpass_800ExtraBold, useFonts } from "@expo-google-fonts/overpass";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as Updates from "expo-updates";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { Cover, Icon, PlacePin, TurnSign, type IconName } from "./src/art";
import { NovaFace, type FaceMood } from "./src/nova";
import { LINK_TEXT, useCar, type DisplayCommand, type Found, type Target } from "./src/ble/client";
import { usePhoneLink, type Shared } from "./src/phonelink";
import { C } from "./src/theme";
import { Button, Feel, Input, LinkRow, Press, Settle, T, Toggle, useReduceMotion } from "./src/ui";

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

type Tab = "route" | "music" | "settings";
type Page = "car" | "phone" | "message" | null;
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: "route", label: "Route", icon: "route" },
  { id: "music", label: "Music", icon: "music" },
  { id: "settings", label: "Settings", icon: "settings" },
];

interface Saved { target: Target | null; code: string; haptics: boolean; message: string; destination: string; shared: Shared }
const DEFAULTS: Saved = { target: null, code: "", haptics: true, message: "I'm driving. I'll call you back soon.", destination: "", shared: { maps: true, music: true, messages: true, calls: true } };
const STORE = "car-display/v3";

const metres = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`);

export default function App() {
  const [fonts, fontError] = useFonts({ Overpass_400Regular, Overpass_600SemiBold, Overpass_700Bold, Overpass_800ExtraBold });
  const [saved, setSaved] = useState<Saved | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(STORE)
      .then((v) => setSaved({ ...DEFAULTS, ...(v ? (JSON.parse(v) as Partial<Saved>) : {}) }))
      .catch(() => setSaved(DEFAULTS));
  }, []);
  const ready = (fonts || fontError !== null) && saved !== null;
  useEffect(() => { if (ready) void SplashScreen.hideAsync().catch(() => undefined); }, [ready]);
  if (!ready) return null;
  return <SafeAreaProvider><Main initial={saved} /></SafeAreaProvider>;
}

function Main({ initial }: { initial: Saved }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [saved, setSaved] = useState(initial);
  const [tab, setTab] = useState<Tab>("route");
  const [page, setPage] = useState<Page>(null);
  const [still, setStill] = useState(false);
  const [notice, setNotice] = useState("");
  useReduceMotion(setStill);
  const feel = useMemo(() => ({ haptics: saved.haptics, still }), [saved.haptics, still]);
  const save = useCallback((patch: Partial<Saved>) => setSaved((s) => ({ ...s, ...patch })), []);
  useEffect(() => { void AsyncStorage.setItem(STORE, JSON.stringify(saved)).catch(() => undefined); }, [saved]);

  const link = useCar(saved.target, saved.code);
  const phone = usePhoneLink(saved.target?.id ?? "", saved.code, saved.shared);
  const shownOn = link.display;

  const slide = useRef(new Animated.Value(0)).current;
  const stretch = useRef(new Animated.Value(1)).current;
  const tabW = width / TABS.length;
  const tabIndex = TABS.findIndex((t) => t.id === tab);
  useEffect(() => {
    if (still) slide.setValue(tabIndex * tabW);
    else {
      Animated.spring(slide, { toValue: tabIndex * tabW, useNativeDriver: true, speed: 16, bounciness: 7 }).start();
      Animated.sequence([
        Animated.timing(stretch, { toValue: 1.3, duration: 120, useNativeDriver: true }),
        Animated.spring(stretch, { toValue: 1, speed: 16, bounciness: 10, useNativeDriver: true }),
      ]).start();
    }
  }, [slide, stretch, tabIndex, tabW, still]);

  const go = (t: Tab, p: Page = null) => { setNotice(""); setTab(t); setPage(p); };
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (page) { setPage(null); return true; }
      if (tab !== "route") { setTab("route"); return true; }
      return false;
    });
    return () => sub.remove();
  }, [page, tab]);

  const command = async (cmd: DisplayCommand) => {
    const ok = await link.send(cmd);
    if (!ok) setNotice("That didn't reach the car display. Try again.");
    return ok;
  };
  // A destination counts as sent only when the car display reports it back.
  const [pending, setPending] = useState<string | null>(null);
  const shown = shownOn?.destination;
  useEffect(() => {
    if (pending === null) return;
    if (shown === pending) { setPending(null); setNotice("The car display is showing it."); return; }
    const t = setTimeout(() => { setPending(null); setNotice("The car display hasn't confirmed it. Check the screen, then try again."); }, 7000);
    return () => clearTimeout(t);
  }, [pending, shown]);
  const sendDestination = async (dest: string) => {
    setNotice("");
    setPending(dest);
    if (!(await command({ type: "navigation", destination: dest }))) setPending(null);
  };
  const open = (url: string, failed: string) => { void Linking.openURL(url).catch(() => setNotice(failed)); };

  const fieldH = Math.min(height * 0.44, 380);
  const field = (children: ReactNode, key: string, h = fieldH) => (
    <View style={[s.field, { height: h + insets.top, paddingTop: insets.top }]}>
      <Settle key={key} style={{ flex: 1 }}>{children}</Settle>
    </View>
  );

  const connectFirst = (what: string) => {
    const st = link.status;
    const mood: FaceMood = st === "connecting" ? "thinking" : st === "wrong-code" ? "warning" : st === "unset" ? "idle" : "sleepy";
    return (
      <>
        {field(<View style={s.centre}><NovaFace mood={mood} size={Math.min(fieldH * 0.78, 256)} /></View>, "face")}
        <Settle key={`need-${tab}`} delay={40} style={s.body}>
          <T size="title" weight="bold">{LINK_TEXT[st]}</T>
          <T color={C.muted}>
            {link.problem !== "" ? link.problem
              : st === "connecting" ? "Keep the phone near the car display, with it switched on."
              : st === "closed" ? "Open it on the Raspberry Pi and it will show up here."
              : st === "wrong-code" ? "Check the code on the car display, in Settings, Connections."
              : what}
          </T>
          <Button title={st === "unset" ? "Connect" : "Connection settings"} kind={st === "connecting" || st === "closed" ? "quiet" : undefined} onPress={() => go("settings", "car")} />
        </Settle>
      </>
    );
  };

  const screens: Record<Tab, () => ReactNode> = {
    route: () => {
      const r = shownOn;
      if (!r) return connectFirst("Then you can send a destination to the car display from here.");
      const dest = saved.destination.trim();
      return (
        <>
          {field(
            <View style={{ flex: 1, paddingBottom: 18 }}>
              <View style={{ flex: 1, minHeight: 0, paddingTop: 28 }}>{r.maneuver ? <TurnSign maneuver={r.maneuver} /> : <PlacePin />}</View>
              <View style={{ paddingHorizontal: 24, paddingTop: 10 }}>
                <T size={r.maneuver ? "huge" : "title"} weight="heavy" numberOfLines={2}>
                  {r.maneuver ? (r.arrived ? "Arrived" : metres(r.distance ?? 0)) : r.destination || "Where to?"}
                </T>
                <T size="lead" weight="semi" numberOfLines={2}>{r.maneuver ? r.instruction : r.destination ? "On the car display" : "Send a place to the car display"}</T>
              </View>
            </View>, `turn-${r.maneuver ?? r.destination}`)}
          <Settle key="route-body" delay={40} style={s.body}>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Level name={r.fuel != null && r.range != null ? `Fuel ${r.fuel}%` : "Fuel"} text={r.fuel == null ? null : r.range != null ? `~${r.range} km` : `${r.fuel}%`} low={r.fuel != null && r.fuel <= 15} />
              <Level name="Battery" text={r.battery == null ? null : `${r.battery.toFixed(1)} V`} low={r.battery != null && r.battery < 11.8} />
            </View>
            {r.demo && <T color={C.muted}>{`Going to ${r.destination}. Demo route.`}</T>}
            <Input label="Destination" value={saved.destination} onChangeText={(destination) => save({ destination })} placeholder="Panaji bus stand" returnKeyType="done" maxLength={80} />
            <Button
              title={pending !== null ? "Waiting for the car" : "Show in the car"} disabled={!dest || pending !== null}
              onPress={() => void sendDestination(dest)}
            />
            <Button
              title="Start in Google Maps" kind="quiet" disabled={!dest}
              onPress={() => open(Platform.OS === "android" ? `google.navigation:q=${encodeURIComponent(dest)}` : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`, "Couldn't open Google Maps.")}
            />
          </Settle>
        </>
      );
    },

    music: () => {
      const m = shownOn;
      if (!m) return connectFirst("Then you can control the car's music from here.");
      if (!m.track) return (
        <>
          {field(<View style={s.centre}><NovaFace mood="sleepy" size={Math.min(fieldH * 0.78, 256)} /></View>, "no-music")}
          <Settle key="no-music" delay={40} style={s.body}>
            <T size="title" weight="bold">Nothing playing</T>
            <T color={C.muted}>Start music in any app on this phone. It shows up here and on the car display.</T>
          </Settle>
        </>
      );
      const media = (cmd: "toggle" | "next" | "previous") => void command({ type: "infotainment", command: cmd });
      return (
        <>
          {field(<View style={{ flex: 1, marginTop: -insets.top }}><Cover index={m.trackIndex} /></View>, `cover-${m.trackIndex}`, fieldH + 40)}
          <Settle key="music-body" delay={40} style={s.body}>
            <View>
              <T size="title" weight="heavy">{m.track}</T>
              <T size="lead" color={C.muted}>{m.artist}</T>
            </View>
            <View style={s.transport}>
              <View style={{ flex: 1 }}><Press label="Previous track" onPress={() => media("previous")} style={s.media}><Icon name="prev" size={34} /></Press></View>
              <View style={{ flex: 1 }}>
                <Press label={m.playing ? "Pause" : "Play"} onPress={() => media("toggle")} style={[s.media, { backgroundColor: C.ink }]}>
                  <Icon name={m.playing ? "pause" : "play"} size={38} color={C.bg} />
                </Press>
              </View>
              <View style={{ flex: 1 }}><Press label="Next track" onPress={() => media("next")} style={s.media}><Icon name="next" size={34} /></Press></View>
            </View>
            <T size="small" color={C.muted}>{m.demo ? "Demo track on the car display." : "Playing on your phone."}</T>
          </Settle>
        </>
      );
    },

    settings: () => page === null ? (
      <Settle key="settings" style={[s.body, { paddingTop: insets.top + 24 }]}>
        <T size="title" weight="heavy">Settings</T>
        <View>
          <LinkRow title="Car display" note={link.status === "online" ? `Connected to ${saved.target?.name ?? "the display"}` : LINK_TEXT[link.status]} onPress={() => setPage("car")} />
          <LinkRow title="Phone apps" note={!phone.status ? "Not available on this phone" : !phone.status.allowed ? "Not allowed yet" : phone.status.link === "online" ? "Shared with the car" : "Waiting for the car"} onPress={() => setPage("phone")} />
          <LinkRow title="Driving message" note={saved.message || "Not written yet"} onPress={() => setPage("message")} />
          <Toggle label="Vibrate on touch" value={saved.haptics} onChange={(haptics) => save({ haptics })} />
          <UpdateRow />
        </View>
      </Settle>
    ) : (
      <Settle key={page} from="right" style={[s.body, { paddingTop: insets.top + 12 }]}>
        <View style={{ alignSelf: "flex-start" }}>
          <Press label="Back to settings" onPress={() => { setNotice(""); setPage(null); }} style={s.back}><Icon name="back" size={24} /><T weight="semi">Settings</T></Press>
        </View>
        {page === "car" && <CarPage saved={saved} link={link} save={save} />}
        {page === "phone" && <PhonePage phone={phone} connected={saved.target !== null} shared={saved.shared} save={save} />}
        {page === "message" && (
          <>
            <T size="title" weight="heavy">Driving message</T>
            <T color={C.muted}>WhatsApp opens with this message ready. You pick who gets it and press send.</T>
            <Input label="Message" value={saved.message} onChangeText={(message) => save({ message })} maxLength={300} />
            <Button title="Open in WhatsApp" disabled={!saved.message.trim()} onPress={() => open(`https://wa.me/?text=${encodeURIComponent(saved.message.trim())}`, "Couldn't open WhatsApp.")} />
          </>
        )}
      </Settle>
    ),
  };

  return (
    <Feel.Provider value={feel}>
      <View style={s.root}>
        <StatusBar style="light" />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
          <ScrollView key={`${tab}-${page}`} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 28 }}>
            {screens[tab]()}
            {notice !== "" && <View style={s.notice} accessibilityLiveRegion="polite"><T weight="semi">{notice}</T></View>}
          </ScrollView>
        </KeyboardAvoidingView>
        <View style={{ height: 72 + insets.bottom, flexDirection: "row" }} accessibilityRole="tablist">
          <Animated.View style={[s.tabBlock, { width: tabW, transform: [{ translateX: slide }, { scaleX: stretch }] }]} />
          {TABS.map((t) => (
            <View key={t.id} style={{ width: tabW }}>
              <Press role="tab" selected={tab === t.id} label={t.label} onPress={() => go(t.id)} style={s.tab}>
                <Icon name={t.icon} color={tab === t.id ? C.fieldInk : C.muted} />
                <T size="small" weight="semi" color={tab === t.id ? C.fieldInk : C.muted}>{t.label}</T>
              </Press>
            </View>
          ))}
        </View>
      </View>
    </Feel.Provider>
  );
}

/** One reading from the car. Low levels turn red, and a missing one says so. */
function Level({ name, text, low }: { name: string; text: string | null; low: boolean }) {
  return (
    <View accessible style={[s.level, low && { backgroundColor: C.alert }]}>
      <T size="small" weight="semi" color={low ? "#ffffff" : C.muted}>{low ? `${name} low` : name}</T>
      <T size={text === null ? "body" : "title"} weight="bold" color={text === null ? C.muted : C.ink}>{text ?? "Not connected"}</T>
    </View>
  );
}

/** New versions download by themselves when the app opens. This row shows that, and can start one early. */
function UpdateRow() {
  const { isUpdatePending, isChecking, isDownloading } = Updates.useUpdates();
  const [result, setResult] = useState("");
  const updated = !Updates.isEmbeddedLaunch && Updates.createdAt ? `, updated ${Updates.createdAt.getDate()}/${Updates.createdAt.getMonth() + 1}` : "";
  const version = `Version ${Updates.runtimeVersion ?? ""}${updated}`;
  if (!Updates.isEnabled) return null;
  const press = async () => {
    if (isChecking || isDownloading) return;
    try {
      if (isUpdatePending) return await Updates.reloadAsync();
      setResult("");
      const found = await Updates.checkForUpdateAsync();
      if (found.isAvailable) await Updates.fetchUpdateAsync();
      else setResult("You have the latest version");
    } catch {
      setResult("Couldn't check. Is the phone online?");
    }
  };
  const note = isUpdatePending ? "Ready. Tap to restart the app" : isDownloading ? "Downloading" : isChecking ? "Checking" : result || `${version}. Tap to check`;
  return <LinkRow title="App update" note={note} onPress={() => void press()} />;
}

function PhonePage({ phone, connected, shared, save }: { phone: ReturnType<typeof usePhoneLink>; connected: boolean; shared: Shared; save: (p: Partial<Saved>) => void }) {
  const st = phone.status;
  const pick = (key: keyof Shared, label: string) => <Toggle label={label} value={shared[key]} onChange={(on) => save({ shared: { ...shared, [key]: on } })} />;
  return (
    <>
      <T size="title" weight="heavy">Phone apps</T>
      {!st ? (
        <T color={C.muted}>{Platform.OS === "ios" ? "iPhones don't let an app see other apps, so this works on Android only." : "Install the full app on this phone to share its apps with the car."}</T>
      ) : !st.allowed ? (
        <>
          <T color={C.muted}>The car display can show Google Maps directions, your music, messages and calls. Android calls this notification access. It goes only to your car display, over Bluetooth.</T>
          <Button title="Allow access" onPress={phone.allow} />
          <T size="small" color={C.muted}>Is Car Display greyed out in that list? Open the phone's Settings, Apps, Car Display, tap the three dots and choose Allow restricted settings. Then try again.</T>
        </>
      ) : (
        <>
          <T color={C.muted}>{!connected ? "Connect to the car display first." : st.link === "online" ? "Shared with the car, even while this app is closed." : st.link === "wrong-code" ? "The car display refused the code. Connect to it again." : "It connects by itself when you're near the car."}</T>
          <View>
            {pick("maps", "Google Maps directions")}
            {pick("music", "Music")}
            {pick("messages", "Messages")}
            {pick("calls", "Calls")}
          </View>
          {!st.canOpenApps && (
            <>
              <T color={C.muted}>To let the car start Google Maps or open an app here, allow Car Display to appear on top of other apps.</T>
              <Button title="Allow opening apps" kind="quiet" onPress={phone.allowApps} />
            </>
          )}
          {!st.canListen && (
            <>
              <T color={C.muted}>To talk to NAVIX, allow the microphone. It listens only after you tap Talk on the car display, and a card on this phone shows while it does. Your phone's own speech service turns it into words.</T>
              <Button title="Allow microphone" kind="quiet" onPress={() => void phone.allowMic()} />
              {!st.canOpenApps && <T size="small" color={C.muted}>Talking also needs Allow opening apps, so the card can appear.</T>}
            </>
          )}
          {!st.canLocate && (
            <>
              <T color={C.muted}>To draw the route from where you are, allow location and choose Allow all the time, because Google Maps is on the screen while you drive. It is read only while Google Maps gives directions. The car display sends it to Google to draw the map.</T>
              <Button title="Allow location" kind="quiet" onPress={() => void phone.allowPlace()} />
            </>
          )}
          {!st.canReachPeople && (
            <>
              <T color={C.muted}>To ask NAVIX to message or call someone by name, allow contacts and calls. Your contacts stay on this phone.</T>
              <Button title="Allow contacts and calls" kind="quiet" onPress={() => void phone.allowPeople()} />
            </>
          )}
        </>
      )}
    </>
  );
}

const strength = (rssi: number) => (rssi >= -60 ? "Strong signal" : rssi >= -80 ? "Good signal" : "Weak signal");

function CarPage({ saved, link, save }: { saved: Saved; link: ReturnType<typeof useCar>; save: (p: Partial<Saved>) => void }) {
  const { status, scanning, stopScan } = link;
  // The display chosen from the list, or the saved one whose code was refused.
  const [picked, setPicked] = useState<Target | null>(null);
  const [code, setCode] = useState("");
  const asking = picked ?? (status === "wrong-code" ? saved.target : null);
  useEffect(() => stopScan, [stopScan]);
  const pick = (d: Found) => {
    stopScan();
    const target: Target = { id: d.id, name: d.name };
    setCode("");
    setPicked(target);
  };
  const busy = scanning || (status === "connecting" && !asking);
  return (
    <>
      <View style={s.status}>
        <NovaFace mood={status === "online" && !asking ? "happy" : busy ? "thinking" : status === "wrong-code" || link.problem ? "warning" : "idle"} size={96} />
        <View style={{ flex: 1 }}>
          <T size="title" weight="heavy">{asking?.name ?? saved.target?.name ?? "Car display"}</T>
          <T color={C.muted}>{picked ? "Needs its code" : scanning ? "Searching nearby" : LINK_TEXT[status]}</T>
        </View>
      </View>
      {!link.supported ? (
        <T color={C.muted}>This app talks to the car display over Bluetooth, which doesn't work inside Expo Go. Install the full app on this phone to connect.</T>
      ) : asking ? (
        <>
          <T color={C.muted}>On the car display, open Settings, then Connections. Type the code you see there.</T>
          <Input label="Code" value={code} onChangeText={(v) => setCode(v.replace(/\D/g, ""))} placeholder="6 digits" keyboardType="number-pad" maxLength={6} />
          <Button title="Connect" disabled={code.length !== 6} onPress={() => { save({ target: asking, code }); setPicked(null); link.retry(); }} />
          <Button title="Choose another" kind="quiet" onPress={() => { setPicked(null); save({ target: null, code: "" }); }} />
        </>
      ) : saved.target ? (
        <>
          {status === "connecting" && <T color={C.muted}>It connects by itself once the display is on and nearby.</T>}
          <Button title={status === "connecting" ? "Stop trying" : "Disconnect"} kind="quiet" onPress={() => save({ target: null, code: "" })} />
        </>
      ) : (
        <>
          <T color={C.muted}>Switch on the car display and stay close to it.</T>
          <Button title={scanning ? "Stop searching" : "Search for the display"} onPress={() => (scanning ? stopScan() : void link.scan())} />
          {link.found.map((d) => <Settle key={d.id}><LinkRow title={d.name} note={strength(d.rssi)} onPress={() => pick(d)} /></Settle>)}
          {scanning && link.found.length === 0 && <T color={C.muted}>Nothing found yet.</T>}
        </>
      )}
      {link.problem !== "" && <View style={s.alert} accessibilityLiveRegion="polite"><T weight="semi" color="#ffffff">{link.problem}</T></View>}
    </>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  field: { backgroundColor: C.field, overflow: "hidden" },
  centre: { flex: 1, alignItems: "center", justifyContent: "center" },
  body: { padding: 24, gap: 18 },
  alert: { backgroundColor: C.alert, borderRadius: 18, paddingHorizontal: 18, paddingVertical: 14 },
  notice: { marginHorizontal: 24, backgroundColor: C.panel, borderRadius: 18, paddingHorizontal: 18, paddingVertical: 14 },
  level: { flex: 1, minHeight: 84, justifyContent: "center", backgroundColor: C.panel, borderRadius: 18, paddingHorizontal: 18, paddingVertical: 12 },
  transport: { flexDirection: "row", gap: 10 },
  media: { height: 84, borderRadius: 22, backgroundColor: C.panel, alignItems: "center", justifyContent: "center" },
  status: { flexDirection: "row", alignItems: "center", gap: 18, marginBottom: 4 },
  back: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 48, paddingRight: 16 },
  tabBlock: { position: "absolute", top: 0, bottom: 0, left: 0, backgroundColor: C.field },
  tab: { height: 72, alignItems: "center", justifyContent: "center", gap: 4 },
});
