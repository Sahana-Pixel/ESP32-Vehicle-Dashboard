# Test plan & reliability

Strategy: prove each layer in the cheapest environment that can actually
prove it (browser sim for software logic, bench hardware for radios/touch/
audio/sensors). **No result is claimed below until its "Evidence" column was
actually observed** — update this file (and the docs-site FAQ) as runs happen.

## Automated / scripted checks (run on laptop/Pi)

| Area | Check | Command | Pass evidence |
|---|---|---|---|
| Types | All packages/apps typecheck | `pnpm typecheck` | exit 0 |
| Backend alive | Health + key flag | `curl localhost:8080/api/health` | `ok:true`, `groqConfigured` matches env |
| Vehicle relay | Snapshot round-trip | `POST /api/vehicle` then `GET` | identical JSON returned |
| Navigation relay | Push from "phone" | `POST /api/navigation` then `GET` | instruction/distance/ETA stored |
| Media control | Command relay | `POST /api/infotainment/control {command:"play"}` | `isPlaying:true`, note re A2DP |
| Assistant local | Deterministic intents (fuel/battery/speed/nav/warnings) | dashboard UI or `POST /api/assistant/chat` | numbers equal simulator state; source=`local` |
| Assistant unavailable-data | Sensor-failure scenario (§ simulation) | simulator toggle + ask fuel | "unavailable (source: …)", no invented number |
| Assistant offline | Backend stopped / key removed / Wi-Fi off | same prompts | graceful fallback; cluster functions continue |

## Simulation-driven scenario tests (browser)

1. **Driving loop:** cruise 42 km/h → fuel/battery drain slowly, odometer advances, route distance counts down, arrival at final leg.
2. **Warnings:** low-fuel (≤20%) and low-battery scenarios raise chips + Vehicle-screen entries; NAVIX explains them.
3. **Faults:** sensor failure nulls fuel/battery everywhere (cluster, diagnostics, assistant); BLE disconnect flips pill + warning; clearing faults restores.
4. **Overspeed:** target 140 ⇒ `overspeed` warning.
5. **Navigation advance/reset** from simulator panel moves instructions deterministically.

## Hardware verification (bench — evidence required before ticking Guide steps)

| Area | Procedure | Pass evidence |
|---|---|---|
| Pi power | `vcgencmd get_throttled` | `0x0` sustained under load |
| Display | 800×480 desktop/cluster, no scaling | photo + `xdpyinfo`/screenshot dims |
| Touch | `evtest` taps + calibrator | EV_ABS/BTN_TOUCH events; taps land on targets |
| BT audio | Pair speaker, play tone + track, change volume from UI | audible output; default-sink verified (`pactl`) |
| BLE+A2DP coexistence | Play audio while phone/sim BLE session active ≥5 min | no audible dropouts, no BLE drops (else USB-dongle fallback recorded) |
| ESP32 boot/logs | Flash mock firmware, serial @115200 | `[ble] advertising as SmartCluster`, sane filtered logs |
| ESP32 sensors | Bench supply/sender substitution vs multimeter | ADC-derived values within agreed tolerance **after calibration recorded in config.h** |
| Phone BLE | Dev-build app connects to SmartCluster, subscribes, sends nav cmd | instruction appears on cluster Navigation screen |
| Reconnection | Kill/restart central & peripheral | auto re-advertise + reconnect without rebooting cluster |
| Cold boot | Full power cycle ×3 | kiosk up unattended each time, backend healthy |

## Resilience requirements (by design — verify in rehearsal)

- Internet lost ⇒ cluster + local assistant continue; only Groq general answers degrade.
- Groq down/no key ⇒ `offlineFallback`, vehicle answers unaffected.
- Phone disconnects ⇒ last navigation remains, BLE pill shows offline, warnings explain.
- ESP32 disconnects ⇒ dataSource/warnings reflect staleness; UI never freezes.
- Backend down ⇒ dashboard falls back to in-browser local intents (`handleLocalIntent`).

## Current recorded results

- Repository state at scaffold time: monorepo builds and typechecks on the dev
  machine; dev servers smoke-tested via HTTP 200 checks (see commit/PR notes
  for the exact run). Hardware rows above are **pending bench evidence** —
  the Pi display booting Raspberry Pi OS is photo-confirmed; touch CRUD,
  speaker audio, ESP32 flash/BLE and phone BLE are tracked in the Guide
  checklist and must not be reported as tested until ticked with evidence.
