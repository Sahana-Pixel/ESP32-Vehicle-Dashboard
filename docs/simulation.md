# Simulation environment

Goal: develop and demo the **entire system with no physical hardware**, using
the *same* data interfaces (`VehicleState`, `NavigationState`,
`packages/ble-protocol` packets) that real ESP32/phone hardware will use.
Three layers, honestly labelled:

## 1. Browser simulation (primary — works today)

| Piece | URL | Role |
|---|---|---|
| Dashboard | http://localhost:5173 | The real cluster UI |
| Simulator panel | http://localhost:5174 | Sliders/buttons: speed, fuel, battery, ignition, sensor failure, BLE drop, low-fuel/low-battery scenarios, navigation advance/reset |
| Backend | http://localhost:8080 | Next.js API + Groq proxy (NAVIX) |

Run everything: `pnpm dev` (or individually: `pnpm dev:dashboard`,
`pnpm dev:simulator`, `pnpm dev:backend`).

How it flows: the simulator app broadcasts control state on the
`vehicle-sim` **BroadcastChannel**; the dashboard applies it to the
`VehicleSimulator` engine (`packages/vehicle-core`) and `NavigationSimulator`
(`packages/navigation`), which produce the same snapshots real hardware will.
Open both in the same browser/machine. Assistant general questions additionally
exercise the backend; vehicle questions stay local-deterministic.

**Mock BLE transport:** `MockBleTransport` (`packages/ble-protocol`) runs the
identical encode/decode + listener path as real BLE, used by the mobile mock
client and available for tests/fault injection (`simulateDrop()`).
Mode switching is in-dashboard (Settings → Data mode): **Simulation / ESP32 /
Raspberry Pi / Unavailable** — ESP32/Pi modes change the labelled source;
Unavailable blanks readings and NAVIX reports them unavailable.

## 2. ESP32 simulation — Wokwi

- Existing project: https://wokwi.com/projects/482565479326669825
  (legacy root sketch + OLED + potentiometers as fake fuel/battery/speed).
  Edit `diagram.json` pins to match `embedded/esp32/config.h` when testing
  the modular firmware there.
- **Honest limits:** Wokwi ESP32 simulates CPU + common peripherals well, but
  wireless behaviour is constrained — do **not** claim phone↔Wokwi BLE
  end-to-end from the simulator alone. Where BLE cannot be exercised, the
  mock transport (§1) is the documented substitute, and on-air BLE is proven
  on the physical board (docs/esp32-setup.md §3).

## 3. Raspberry Pi simulation — options & reality check

- **Browser mode is the Pi simulation:** the dashboard is a web app; viewing
  it at 800×480 in a browser window *is* the Pi UI simulation (same code,
  same layout — use the Pi deployment doc for the kiosk/systemd differences).
- **QEMU** can boot Raspberry Pi OS images, but GPIO/SPI touch, the exact
  HDMI panel timing and Bluetooth audio/BLE behaviour are emulated poorly or
  not at all; it is useful only for OS-install rehearsal, not peripheral
  verification. Do not present QEMU results as hardware results.
- **Renode** targets specific boards/peripherals; no maintained Pi 4 +
  Waveshare HDMI/XPT2046 model is assumed here — evaluating/claims would need
  a verified machine model, which we do not have. Not used.
- **Conclusion:** browser sim for software, bare-metal Pi for everything
  physical (touch `evtest`, `bluetoothctl` audio, timing). The guide's
  "Done when" criteria are written so each claim is tested in the right layer.

## 4. Testing AI interactions in simulation

1. Simulator: set fuel 15% → ask NAVIX "How much fuel?" → expects low-fuel phrasing.
2. Toggle sensor failure → ask again → expects "unavailable (source: simulated)", never a number.
3. Kill backend (or remove key) → general question → graceful offline fallback text.
4. Restore backend + key + internet → general question → answer labelled `groq`;
   vehicle-context questions still answered locally with correct values.

## 5. Switching simulation ↔ hardware

| Layer | Simulation | Hardware | Switch point |
|---|---|---|---|
| Vehicle data | `VehicleSimulator` (vehicle-core) | ESP32 ADC → BLE notify | Dashboard transport behind `VehicleState`; Settings data-mode label |
| BLE | `MockBleTransport` / BroadcastChannel | ESP32 GATT + phone centrals | `packages/ble-protocol` packet shapes (identical) |
| Navigation | `NavigationSimulator` | Phone app pushes `NavigationState` | Backend `/api/navigation` + BLE A201 |
| Audio | UI state only | Pi A2DP → BT speaker | Pi OS audio routing (docs §8) |
| Assistant AI | Backend + Groq (or local intents offline) | Same backend on Pi or Vercel | `GROQ_API_KEY` location only |
