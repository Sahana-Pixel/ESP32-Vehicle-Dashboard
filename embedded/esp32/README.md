# ESP32 firmware (sensor + BLE node)

Modular Arduino firmware. The original standalone OLED sketch stays at the repo
root (`vehicle_dashboard.ino`); this folder is the production-shaped node that
feeds the Pi dashboard / phone over BLE.

| File | Purpose |
|---|---|
| `vehicle_dashboard.ino` | Main loop: sample → filter → notify |
| `config.h` | Pins, periods, **calibration placeholders** (no invented sensor values) |
| `sensors.h/.cpp` | ADC reads + exponential filter + mock mode |
| `ble_gatt.h/.cpp` | BLE GATT server; UUIDs mirror `packages/ble-protocol` |

## Build & flash

Full steps in [`docs/esp32-setup.md`](../../docs/esp32-setup.md). Short version:

1. Arduino IDE (ESP32 core ≥2.0) or PlatformIO; built-in `BLEDevice` library is
   enough — no extra BLE dependency needed.
2. In `config.h`, keep `USE_MOCK_SENSORS = true` for the first bench run.
3. Select board "ESP32 Dev Module", correct COM port, Upload.
4. Serial Monitor @ **115200** baud. You should see `[ble] advertising as SmartCluster`.
5. With a phone BLE-scanner app, confirm the `A001` vehicle service is visible.

## Pins (legacy defaults — confirm against your board/revision)

Fuel GPIO34 · Battery GPIO35 · Speed GPIO32 (all ADC1). ADC is 12-bit;
with 11 dB attenuation the input window is roughly 0–3.1 V.

**Safety:** never feed 12 V vehicle rails into ESP32 pins. Battery sensing needs
a voltage divider sized so worst-case pack voltage stays inside the ADC window,
with measured calibration points entered in `config.h` (`calibrated = true`
only after bench measurement). Fuel sender characteristics likewise.

## Status

Written, structured against the shared protocol, **not yet compiled/flashed on a
physical board in this repo's history** — first bench task is in
`docs/esp32-setup.md` §"First bench run". Wokwi runs the legacy root sketch;
this firmware targets real hardware (and Wokwi ESP32 where BLE is limited —
see `docs/simulation.md` for the honest simulator matrix).
