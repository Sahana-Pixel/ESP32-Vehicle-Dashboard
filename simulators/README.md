# Simulators

| Simulator | Location | What it proves | Honest limits |
|---|---|---|---|
| Browser cluster sim | `apps/simulator` (:5174) → dashboard (:5173) | Full UI, vehicle/nav engines, warnings, faults, assistant flows | No radio/audio/touch hardware behaviour |
| Mock BLE transport | `packages/ble-protocol` (`MockBleTransport`) | Packet encode/decode + listener/fault paths identical to real BLE | Not on-air RF |
| Wokwi ESP32 | https://wokwi.com/projects/482565479326669825 | Legacy OLED sketch logic with potentiometer inputs | Wireless (BLE) end-to-end from Wokwi to a physical phone is **not** claimed — prove BLE on the real board |
| QEMU (Pi OS install rehearsal only) | manual | OS install steps only | GPIO/SPI touch, panel timing, BT audio/BLE not faithfully emulated — never cite as hardware evidence |
| Renode | — | Not used: no verified Pi 4 + Waveshare machine model assumed | — |

Unified switching: dashboard **Settings → Data mode**
(`Simulation | ESP32 | Raspberry Pi | Unavailable`) + backend `.env` location
(local Pi vs Vercel) are the only switches; data shapes never change between
modes. Full matrix in `docs/simulation.md`.
