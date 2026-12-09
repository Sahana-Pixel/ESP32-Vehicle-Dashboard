# Android companion app (Expo)

Companion controller for the cluster: BLE connect/scan, live vehicle summary,
sends navigation instructions + infotainment commands to the dashboard.

## Run (mock BLE, works in Expo Go)

This app is **excluded from the PNPM workspace install on purpose** (Expo owns its
native toolchain; a second PNPM tree for Expo causes peer/lockfile pain). Install standalone:

```bash
cd apps/mobile
npm install
npx expo start        # scan the QR with Expo Go — UI + mock BLE flows work
```

The mock client (`src/ble/client.ts`) simulates scan/connect/demo vehicle data so
every screen can be exercised with no hardware.

## Real BLE (needs a development build)

Expo Go only ships a fixed set of native modules — **react-native-ble-plx cannot
run inside Expo Go**. For real BLE:

```bash
cd apps/mobile
npm i react-native-ble-plx
npx expo run:android  # builds a dev client APK with native BLE (phone + USB debugging)
npx expo start --dev-client
```

Then implement `BleClient` in `src/ble/client.ts` with `BleManager`
(scan for `SmartCluster`, connect, subscribe to the A101/A201 characteristics,
write commands with `encodeCommand` from `@cluster/ble-protocol`). The marked seam
in that file describes exactly this. Android 12+ needs the
`BLUETOOTH_SCAN` / `BLUETOOTH_CONNECT` runtime permissions already declared in `app.json`.

## Navigation integration — honest limitations

Android does **not** broadcast a system turn-by-turn feed that other apps can read.
Google Maps navigation (in particular) exposes no public API for this. Practical options:

1. **Phone-side routing SDK** (e.g. a maps/navigation SDK you license): compute the
   route on the phone, forward the *next* instruction + distance + ETA to the
   cluster via `ClusterCommand {type:"navigation"}`. This is the intended path.
2. **Manual destination entry** (current UI): user types destination + next
   instruction; the app forwards it. Good enough for the demo and for testing.
3. Dead-reckoning from phone GPS + your own routing backend — largest scope, not planned.

The cluster side already consumes `NavigationState` identically either way.

## Status

Skeleton + mock transport written and typed against `@cluster/shared`.
Not yet run on a physical phone; real BLE untested. See `docs/ble-protocol.md`.
