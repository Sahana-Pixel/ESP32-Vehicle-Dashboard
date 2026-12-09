import { useMemo, useState } from "react";
import {
  Button,
  Linking,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import type {
  ClusterCommand,
  InfotainmentCommand,
  VehicleState,
} from "@cluster/shared";
import { MockBleClient, type BleDeviceInfo } from "./src/ble/client";
import {
  MockReplyBridge,
  requestBlePermissions,
  type PermissionReport,
} from "./src/ble/permissions";

/**
 * Android companion app (Expo) — premium car-mode controller for the cluster.
 *
 * Tabs: Vehicle (live state) · Devices (BLE scan/connect + permissions) ·
 * Navigate (destination → Google Maps + push instructions to the display,
 * WhatsApp reply bridge) · Settings (connection defaults).
 *
 * Real BLE + WhatsApp notification reply need a development build
 * (react-native-ble-plx + a NotificationListenerService); MockBleClient and
 * MockReplyBridge exercise every flow until then. See src/ble/*.ts.
 */
type Tab = "vehicle" | "devices" | "navigate" | "settings";

function signalBars(rssi: number): string {
  if (rssi >= -55) return "▂▄▆█";
  if (rssi >= -70) return "▂▄▆_";
  if (rssi >= -85) return "▂▄__";
  return "▂___";
}

export default function App() {
  const [client] = useState(() => new MockBleClient());
  const [bridge] = useState(() => new MockReplyBridge());
  const [tab, setTab] = useState<Tab>("devices");
  const [devices, setDevices] = useState<BleDeviceInfo[]>([]);
  const [scanning, setScanning] = useState(false);
  const [connectedId, setConnectedId] = useState<string | null>(null);
  const [vehicle, setVehicle] = useState<VehicleState | null>(null);
  const [perms, setPerms] = useState<PermissionReport | null>(null);
  const [destination, setDestination] = useState("Visteon Regional Office, Goa");
  const [instruction, setInstruction] = useState("Turn right onto MG Road");
  const [waContact, setWaContact] = useState("Sara");
  const [waMessage, setWaMessage] = useState("I'm driving, will call you back soon");
  const [backendUrl, setBackendUrl] = useState("http://localhost:8080");
  const [autoReconnect, setAutoReconnect] = useState(true);
  const [autoNavOnCluster, setAutoNavOnCluster] = useState(true);
  const [log, setLog] = useState<string[]>([
    "Welcome. Grant permissions, scan, then connect to SmartCluster (mock BLE in Expo Go).",
  ]);

  const say = (line: string) => setLog((l) => [line, ...l].slice(0, 10));
  const connected = connectedId !== null;

  const ensurePermissions = async () => {
    const report = await requestBlePermissions();
    setPerms(report);
    say(
      `Permissions — scan:${report.bluetoothScan ? " ✓" : " ✗"} connect:${report.bluetoothConnect ? " ✓" : " ✗"} location:${report.location ? " ✓" : " ✗"}`,
    );
    return report;
  };

  const scan = async () => {
    const report = perms ?? (await ensurePermissions());
    if (!report.bluetoothScan && !report.location) {
      say("Bluetooth/location permission missing — grant permissions first (Devices tab).");
      setTab("devices");
      return;
    }
    setScanning(true);
    say("Scanning for SmartCluster…");
    const found: BleDeviceInfo[] = [];
    await client.scan((d) => { found.push(d); setDevices([...found]); });
    setScanning(false);
    say(`Scan complete: ${found.length} device(s).`);
  };

  const connect = async (d: BleDeviceInfo) => {
    client.onVehicleState((v) => setVehicle(v));
    await client.connect(d.id);
    setConnectedId(d.id);
    say(`Connected to ${d.name}. Live vehicle data incoming.`);
    setTab("vehicle");
  };

  const disconnect = async () => {
    await client.disconnect();
    setConnectedId(null);
    say(autoReconnect ? "Disconnected — auto-reconnect armed for SmartCluster." : "Disconnected.");
  };

  const send = (cmd: ClusterCommand, label: string) => {
    client.sendCommand(cmd);
    say(`Sent to cluster: ${label}`);
  };

  const media = (command: InfotainmentCommand) =>
    send({ type: "infotainment", command }, `media ${command}`);

  const pushNavigation = () => {
    send(
      { type: "navigation", instruction, distanceM: 350, etaMinutes: 14, destination },
      `navigation → "${instruction}" (${destination})`,
    );
    if (autoNavOnCluster) say("Cluster will glide into its navigation view (car mode).");
  };

  const openGoogleMaps = () => {
    const url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
    void Linking.openURL(url).catch(() => say("Could not open Google Maps on this device."));
  };

  const sendWhatsApp = async () => {
    const res = await bridge.sendWhatsAppReply(waContact, waMessage);
    say(res.note);
  };

  const tabs: [Tab, string][] = useMemo(() => [
    ["vehicle", "Vehicle"],
    ["devices", "Devices"],
    ["navigate", "Navigate"],
    ["settings", "Settings"],
  ], []);

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.wrap}>
        <Text style={styles.title}>Smart Cluster Companion</Text>
        <Text style={styles.sub}>
          {connected ? "● Connected to cluster (mock BLE)" : "○ Not connected — open Devices to pair SmartCluster"}
        </Text>

        {tab === "vehicle" && (
          <>
            <View style={styles.card}>
              <Text style={styles.h}>Live vehicle</Text>
              {vehicle ? (
                <>
                  <Text style={styles.big}>{vehicle.speedKmh}<Text style={styles.unit}> km/h</Text></Text>
                  <Text style={styles.body}>
                    Fuel {vehicle.fuelPercent ?? "—"}% · Battery {vehicle.batteryPercent ?? "—"}% (
                    {vehicle.batteryVoltage ?? "—"} V) · {vehicle.odometerKm.toFixed(1)} km · Gear {vehicle.gear}
                  </Text>
                  <Text style={styles.body}>Data source: {vehicle.dataSource} · BLE: {vehicle.bleConnected ? "connected" : "offline"}</Text>
                  {vehicle.warnings.length > 0 && (
                    <Text style={styles.warn}>Warnings: {vehicle.warnings.join(", ")}</Text>
                  )}
                </>
              ) : (
                <Text style={styles.body}>No vehicle data yet — connect in the Devices tab.</Text>
              )}
            </View>
            <View style={styles.card}>
              <Text style={styles.h}>Media (cluster controls)</Text>
              <View style={styles.row}>
                <Button title="⏮" onPress={() => media("previous")} />
                <Button title="Play/Pause" onPress={() => media("toggle")} />
                <Button title="Next ⏭" onPress={() => media("next")} />
              </View>
              <Text style={styles.body}>Audio plays from the Pi to the Bluetooth speaker (A2DP) — BLE only sends these controls.</Text>
            </View>
          </>
        )}

        {tab === "devices" && (
          <>
            <View style={styles.card}>
              <Text style={styles.h}>Permissions</Text>
              <Text style={styles.body}>
                BLE scanning needs Bluetooth + Location permissions on Android.{" "}
                {perms
                  ? `Scan ${perms.bluetoothScan ? "✓" : "✗"} · Connect ${perms.bluetoothConnect ? "✓" : "✗"} · Location ${perms.location ? "✓" : "✗"}`
                  : "Not requested yet."}
              </Text>
              <View style={styles.spacer} />
              <Button title="Grant Bluetooth & location permissions" onPress={() => void ensurePermissions()} />
            </View>

            <View style={styles.card}>
              <Text style={styles.h}>Scan &amp; connect</Text>
              <Button title={scanning ? "Scanning…" : "Scan for SmartCluster"} disabled={scanning} onPress={() => void scan()} />
              <View style={styles.spacer} />
              {devices.length === 0 ? (
                <Text style={styles.body}>No devices yet. The ESP32 advertises as “SmartCluster”; in Expo Go you&apos;ll see mock devices.</Text>
              ) : (
                devices.map((d) => (
                  <View key={d.id} style={styles.deviceRow}>
                    <View>
                      <Text style={styles.deviceName}>{d.name}</Text>
                      <Text style={styles.body}>{signalBars(d.rssi)} {d.rssi} dBm · {d.id}</Text>
                    </View>
                    {connectedId === d.id ? (
                      <Button title="Disconnect" color="#8a3324" onPress={() => void disconnect()} />
                    ) : (
                      <Button title="Connect" onPress={() => void connect(d)} />
                    )}
                  </View>
                ))
              )}
              {connected && <Button title="Disconnect cluster" color="#8a3324" onPress={() => void disconnect()} />}
            </View>

            <View style={styles.card}>
              <Text style={styles.h}>Phone features for the car</Text>
              <Text style={styles.body}>
                WhatsApp voice replies use Android&apos;s notification-reply bridge (dev-build native
                listener). Grant notification access so Nova can send your spoken replies hands-free:
              </Text>
              <View style={styles.spacer} />
              <Button title="Open notification-access settings" onPress={() => void Linking.openSettings()} />
              <Text style={styles.small}>
                Then allow this app under Notification access. In Expo Go the bridge is mocked and logs what it would send.
              </Text>
            </View>
          </>
        )}

        {tab === "navigate" && (
          <>
            <View style={styles.card}>
              <Text style={styles.h}>Destination (Google Maps)</Text>
              <Text style={styles.label}>Destination</Text>
              <TextInput style={styles.input} value={destination} onChangeText={setDestination} placeholder="Visteon Regional Office, Goa" placeholderTextColor="#5a6a76" />
              <View style={styles.row}>
                <Button title="Open in Google Maps" onPress={openGoogleMaps} />
                <Button title="Push to cluster display" onPress={pushNavigation} />
              </View>
              <Text style={styles.small}>
                Google Maps itself doesn&apos;t stream turn-by-turn data to other apps, so this companion
                forwards the current instruction + ETA to the cluster over BLE (and opens Maps for full nav on the phone).
              </Text>
              <Text style={styles.label}>Next instruction to display</Text>
              <TextInput style={styles.input} value={instruction} onChangeText={setInstruction} placeholderTextColor="#5a6a76" />
              <Button title="Send instruction to cluster" onPress={pushNavigation} />
            </View>

            <View style={styles.card}>
              <Text style={styles.h}>WhatsApp reply (voice-ready)</Text>
              <Text style={styles.label}>Contact</Text>
              <TextInput style={styles.input} value={waContact} onChangeText={setWaContact} placeholderTextColor="#5a6a76" />
              <Text style={styles.label}>Message</Text>
              <TextInput style={styles.input} value={waMessage} onChangeText={setWaMessage} placeholderTextColor="#5a6a76" />
              <Button title="Send reply via phone bridge" onPress={() => void sendWhatsApp()} />
              <Text style={styles.small}>On the real dev build this fires WhatsApp&apos;s notification reply action — no need to touch the phone while driving.</Text>
            </View>
          </>
        )}

        {tab === "settings" && (
          <View style={styles.card}>
            <Text style={styles.h}>Connection settings</Text>
            <Text style={styles.label}>Backend URL (Next.js API / Groq)</Text>
            <TextInput style={styles.input} value={backendUrl} onChangeText={setBackendUrl} autoCapitalize="none" placeholderTextColor="#5a6a76" />
            <Text style={styles.small}>Local dev: http://localhost:8080 · Deployed: your Vercel URL. The Groq key stays on the backend only.</Text>

            <View style={styles.settingRow}>
              <Text style={styles.body}>Auto-reconnect to SmartCluster</Text>
              <Switch value={autoReconnect} onValueChange={setAutoReconnect} />
            </View>
            <View style={styles.settingRow}>
              <Text style={styles.body}>Cluster opens navigation view on route start</Text>
              <Switch value={autoNavOnCluster} onValueChange={setAutoNavOnCluster} />
            </View>

            <Text style={styles.h}>Troubleshooting shortcuts</Text>
            <Text style={styles.body}>• No devices? Check permissions above, Bluetooth is on, and the ESP32 is advertising.</Text>
            <Text style={styles.body}>• Weak signal (◂ bars)? Move the phone closer to the cluster.</Text>
            <Text style={styles.body}>• Real BLE missing in Expo Go? Expected — use the dev build (`npx expo run:android`).</Text>
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.h}>Log</Text>
          {log.map((l, i) => (
            <Text key={`${l}-${i}`} style={styles.log}>{l}</Text>
          ))}
        </View>
      </ScrollView>

      <View style={styles.tabbar}>
        {tabs.map(([id, label]) => (
          <TouchableOpacity
            key={id}
            style={[styles.tab, tab === id && styles.tabActive]}
            onPress={() => setTab(id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === id }}
          >
            <Text style={[styles.tabText, tab === id && styles.tabTextActive]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#07090c" },
  wrap: { padding: 20, paddingBottom: 40, backgroundColor: "#07090c", flexGrow: 1 },
  title: { color: "#eef3f6", fontSize: 25, fontWeight: "800", marginTop: 28 },
  sub: { color: "#93a3ad", marginVertical: 10, fontSize: 14 },
  card: { backgroundColor: "#0d1116", borderColor: "#222b33", borderWidth: 1, borderRadius: 16, padding: 16, marginVertical: 8 },
  h: { color: "#f2b33d", fontSize: 17, fontWeight: "700", marginBottom: 10 },
  body: { color: "#dbe5ec", lineHeight: 21, fontSize: 14.5 },
  small: { color: "#93a3ad", fontSize: 12.5, lineHeight: 18, marginTop: 8 },
  big: { color: "#eef3f6", fontSize: 44, fontWeight: "800" },
  unit: { fontSize: 16, color: "#93a3ad", fontWeight: "600" },
  warn: { color: "#ff8a70", marginTop: 8, fontWeight: "600" },
  label: { color: "#93a3ad", marginTop: 10, marginBottom: 5, fontSize: 13 },
  input: { backgroundColor: "#07090c", color: "#eef3f6", borderColor: "#2a3540", borderWidth: 1, borderRadius: 10, padding: 12, marginBottom: 10, fontSize: 15 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginVertical: 6, flexWrap: "wrap" },
  spacer: { height: 8 },
  deviceRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#12181f", borderColor: "#222b33", borderWidth: 1, borderRadius: 12, padding: 12, marginVertical: 5 },
  deviceName: { color: "#eef3f6", fontWeight: "700", fontSize: 15 },
  settingRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginVertical: 12, gap: 12 },
  log: { color: "#93a3ad", fontSize: 12.5, marginVertical: 2, lineHeight: 17 },
  tabbar: { flexDirection: "row", borderTopColor: "#222b33", borderTopWidth: 1, backgroundColor: "#0a0e12" },
  tab: { flex: 1, paddingVertical: 15, alignItems: "center" },
  tabActive: { borderTopColor: "#f2b33d", borderTopWidth: 3 },
  tabText: { color: "#93a3ad", fontWeight: "700", fontSize: 13.5 },
  tabTextActive: { color: "#f2b33d" },
});
