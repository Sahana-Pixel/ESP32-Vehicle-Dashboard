# AI-Powered Smart Automotive Instrument Cluster & Infotainment System

A production-shaped prototype developed under the **Visteon student project
initiative** (final demo: Visteon Regional Office, Goa). It combines a premium
digital instrument cluster, vehicle monitoring, BLE connectivity to an Android
companion app, turn-by-turn navigation relay to the display, infotainment
control (Bluetooth Classic A2DP audio from the Pi), and **NAVIX** — a Groq-powered
in-car assistant with a dedicated character — on a Raspberry Pi 4 with a
5-inch 800×480 touchscreen. Everything also runs hardware-free in simulation.

> 📖 **Start with the docs website** (served by the Next.js backend):
> step-by-step physical guide, every command, glossary (BLE, GATT, ADC…),
> hardware explainers, BLE protocol tables and troubleshooting FAQ.
> Locally: start the backend and open <http://localhost:8080> ·
> Long-form mirrors live in [`docs/`](docs/).

## Repository layout

```
apps/
  dashboard/    Vite + React cluster UI (800×480 kiosk, themes, 7 screens)
  backend/      Next.js API + team docs website (Vercel-deployable, Pi-runnable)
  simulator/    Browser control panel that drives the dashboard (fault injection)
  mobile/       Expo Android companion (standalone npm install; dev-build for BLE)
packages/
  shared/       Cross-app TypeScript contracts (VehicleState, NavigationState…)
  ble-protocol/ BLE GATT UUIDs, JSON packets, MockBleTransport
  vehicle-core/ Deterministic vehicle simulator engine
  navigation/   Simulated route engine
  ai-assistant/ NAVIX: local intents (no invented readings) + Groq prompt builder
embedded/esp32/ Modular ESP32 firmware (sensors + BLE GATT server)
docs/           Pi / ESP32 / simulation / architecture / testing guides
simulators/     Simulator matrix (Wokwi, QEMU/Renode honesty notes)
vehicle_dashboard.ino   Original legacy OLED sketch — preserved unchanged
```

## Quick start (simulation — no hardware)

Prerequisites: Node ≥ 20, Git. PNPM via corepack:

```bash
git clone https://github.com/Sahana-Pixel/ESP32-Vehicle-Dashboard.git
cd ESP32-Vehicle-Dashboard
git checkout dev
corepack enable
pnpm install
cp apps/backend/.env.example apps/backend/.env.local   # then paste GROQ_API_KEY
pnpm dev         # backend :8080 · dashboard :5173 · simulator :5174
```

Open dashboard http://localhost:5173 and simulator http://localhost:5174 in
another window: move sliders, trigger low-fuel / sensor-failure / BLE-drop
scenarios, ask NAVIX about fuel, battery, the next turn or music.

**NPM alternative:** each workspace package has plain npm scripts, and the apps
can be run individually with `npm --prefix apps/dashboard run dev` etc. after a
per-app `npm install`. Note PNPM and NPM do **not** share a lockfile — this repo
ships `pnpm-lock.yaml`; don't commit a second `package-lock.json` for the
workspace apps (mobile app is the exception: it installs standalone with npm).

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Backend + dashboard + simulator together |
| `pnpm dev:dashboard` / `dev:simulator` / `dev:backend` | Individual apps |
| `pnpm dev:mobile` | Expo start for the companion app (after `npm --prefix apps/mobile install`) |
| `pnpm typecheck` | TypeScript across all workspace packages/apps |
| `pnpm lint` | Alias of typecheck (honest placeholder until ESLint is adopted) |

Production builds are **owner-run** by project policy — no root build script:
`pnpm --filter @cluster/backend build` (Next.js) on the owner's machine or Vercel.

## Environment

| Variable | Where | Notes |
|---|---|---|
| `GROQ_API_KEY` | `apps/backend/.env.local` (local/Pi) **or** Vercel env vars | Server-only. Never `NEXT_PUBLIC_`, never in dashboard/mobile code, never committed (git-ignored). |
| `GROQ_MODEL` | same | Default `openai/gpt-oss-120b` |
| `VITE_BACKEND_URL` | dashboard build env / Settings screen | Defaults to `http://localhost:8080`; point at the Vercel URL once deployed |

## Hardware status (honest)

| Component | Status |
|---|---|
| Pi 4 + Waveshare 800×480 display | Boots Raspberry Pi OS (photo-confirmed). Touch (XPT2046/SPI), kiosk autostart: guide steps 3–4, pending bench verification |
| BT speaker audio (A2DP) | Pending pairing/routing test (Guide step 6); BLE+A2DP coexistence must be measured |
| ESP32 modular firmware | Written (`embedded/esp32/`); first flash/BLE test pending (Guide step 7). Legacy OLED sketch preserved + Wokwi-linked |
| Analog inputs (fuel, battery) | Arduino Uno on the Pi's USB (`embedded/arduino-uno`), read by `deploy/pi/cluster_inputs.py`. Tested with simulated signals; first test with the real board and knobs pending |
| Android app | Mock-BLE flows written/typed; real BLE needs an Expo dev build + physical phone (Guide step 8) |
| Groq assistant | Backend endpoint + local intents implemented; needs your API key in `.env.local`/Vercel env to answer general questions |

## Documentation map

- Website (this repo's backend app): `/guide` · `/commands` · `/hardware` · `/glossary` · `/ble` · `/troubleshooting`
- [`docs/architecture.md`](docs/architecture.md) — system/software diagrams (Mermaid)
- [`docs/raspberry-pi-setup.md`](docs/raspberry-pi-setup.md) · [`docs/esp32-setup.md`](docs/esp32-setup.md) · [`docs/simulation.md`](docs/simulation.md) · [`docs/ble-protocol.md`](docs/ble-protocol.md) · [`docs/testing.md`](docs/testing.md)

## Branch & contribution rules

- Work on **`dev`** (never commit directly to `main`).
- Commits: single-line Conventional Commits — `type(scope): summary`, no body, no trailers/attribution.
- Never commit `.env*` files or API keys. Check `git status` before every commit.
- **Deploy trigger (empty commit):** `pnpm commit:paripoorna` / `pnpm commit:sahana`
  create one empty `chore(repo): trigger deploy (<label>)` commit under the
  *currently configured* git identity, then `git push origin dev`. Because Vercel
  (connected to Sahana's account) deploys when the repo owner's commit is latest,
  **Sahana runs `pnpm commit:sahana` on her own machine** (her `git config
  user.name/email`) so the commit is genuinely hers. Any other teammate label can
  be added the same way later: `node scripts/trigger-deploy.mjs <label>`.
