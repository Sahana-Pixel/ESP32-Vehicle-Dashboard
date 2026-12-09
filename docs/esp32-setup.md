# ESP32 — complete setup guide

Two firmwares live in this repo:

- **Legacy (preserved, root):** `vehicle_dashboard.ino` — standalone SSD1306
  OLED sketch from the original submission. Runs in Wokwi today.
- **Modular node (`embedded/esp32/`):** sensor abstraction + filtering + BLE
  GATT server feeding the Pi/phone. This is the path forward.

## 1. Toolchain options

### Arduino IDE (simplest for a first flash)

1. Install Arduino IDE 2.x.
2. *File → Preferences → Additional boards manager URLs:*
   `https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json`
   then install **esp32 by Espressif** (≥ 2.0.x) from Boards Manager.
3. The modular firmware uses only the core's built-in `BLEDevice` library —
   no extra installs. (GLib/ESP-IDF is deliberately not required.)

### PlatformIO (optional, nicer for CI-style builds)

```bash
pio project init --board esp32dev --framework arduino
# or copy embedded/esp32/*.ino/.h/.cpp into a PlatformIO src/ layout
pio run -t upload && pio device monitor -b 115200
```

### arduino-cli (scripted)

```bash
arduino-cli core update-index
arduino-cli core install esp32:esp32
arduino-cli board list                                # find your COM/USB port
arduino-cli compile --fqbn esp32:esp32:esp32 embedded/esp32
arduino-cli upload -p COM5 --fqbn esp32:esp32:esp32 embedded/esp32   # Linux/Pi: /dev/ttyUSB0
arduino-cli monitor -p COM5 -b esp32:esp32:esp32 --config baudrate=115200
```

## 2. Wiring (bench, sensors pending final spec)

| Signal | ESP32 pin | Notes |
|---|---|---|
| Fuel sensor (analog in) | GPIO34 | ADC1; input-only pin, fine for ADC |
| Battery sense (analog in) | GPIO35 | Through a **voltage divider** (see §4) |
| Speed input (placeholder) | GPIO32 | No real speed sensor yet |
| Debug serial | USB | 115200 baud |

Legacy OLED (only for the root sketch): SDA GPIO21, SCL GPIO22, addr `0x3C`.

## 3. First bench run (mock mode — do this before wiring any sensor)

1. In `embedded/esp32/config.h` keep `USE_MOCK_SENSORS = true`.
2. Compile + flash (§1), open Serial Monitor @115200. Expect
   `[ble] advertising as SmartCluster` and periodic `[sensors]` lines with
   slowly-varying demo values.
3. Install any BLE advertisement scanner on your phone (e.g. nRF Connect).
   You should discover **SmartCluster** advertising service `…A001…`.
   Connect and subscribe to characteristic `…A101…` to see the JSON
   VehicleState notifications (`dataSource:"simulated"`).
4. Only now set `USE_MOCK_SENSORS = false` and wire sensors (§4).

## 4. Real sensors & calibration (values intentionally not invented)

- **Battery:** vehicle rails are ~12 V. ESP32 ADC sees ≲3.1 V (11 dB
  attenuation) — **never** connect the rail directly. Use a divider
  (e.g. 30 kΩ / 10 kΩ ≈ ×0.25 → 12 V ↦ 3.0 V) with a 100 nF cap to ground,
  then measure: ADC counts at known voltages (bench supply/multimeter) and
  fill `BATTERY_CALIBRATION` (raw counts ↔ volts, `calibrated=true`).
- **Fuel:** depends on the chosen sender (resistive float sender is typical).
  Measure counts at empty and full (or at several known levels for a curve),
  fill `FUEL_CALIBRATION`. If the sender needs a pull-up/pull-down or a
  constant-current excitation, add that circuitry first — document it here.
- Reflash after each calibration change; verify in Serial Monitor and via a
  BLE subscriber that percentages/voltages track the bench references.
- Filtering is a simple exponential smoother (`SENSOR_FILTER_ALPHA`) — raise
  it if readings feel laggy, lower it if they jitter. Rail-stuck counts
  (≤2) already flag `sensor-fault`.

## 5. Communication testing checklist

- [ ] Serial logs at expected cadence, no brownout resets (`rst:0x…` loops ⇒ power/USB issue)
- [ ] BLE advertises, connects from phone scanner, notifies ~1 Hz JSON
- [ ] Pi/phone central receives identical values to Serial Monitor
- [ ] Disconnect central → board re-advertises; reconnect works without reboot
- [ ] Mock vs real mode reflected in payload `dataSource`

## 6. Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| Garbage in Serial Monitor | Baud mismatch — set 115200 everywhere |
| `rst:0x1 (POWERON)` loops | Weak USB supply/port; use a powered hub or charge-only-safe cable data pins |
| No `SmartCluster` in scanner | Upload failed silently (wrong port/board), or BLE init crashed — check serial from boot |
| Values pinned at 0/4095 | Floating/unconnected ADC (mock mode off) or divider math wrong; check with a multimeter at the pin (power off, measure resistance paths) |
| Connects, then drops | Phone-side permission (Android 12+ location/BLE perms), or interpretation: security — ESP32 BLE server needs no pairing for our open characteristics |

Simulator limits (Wokwi BLE etc.) are documented in `docs/simulation.md` —
do not claim simulator BLE coverage that was not verified there.
