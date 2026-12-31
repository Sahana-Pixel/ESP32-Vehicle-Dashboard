# System & software architecture

Companion to the docs website (`/guide`, `/hardware`, `/ble`). Diagrams are
Mermaid so they render on GitHub and stay diffable.

## System context

```mermaid
flowchart LR
    subgraph Vehicle["Vehicle / bench"]
        ESP32["ESP32 sensor node<br/>ADC fuel/battery · BLE peripheral"]
        PI["Raspberry Pi 4<br/>cluster UI · backend · A2DP audio"]
        DISP["Waveshare 5in HDMI 800x480<br/>XPT2046 SPI touch"]
        SPK["BT speaker<br/>A2DP sink"]
        MIC["USB microphone<br/>(planned)"]
    end
    PHONE["Android phone<br/>Expo companion · BLE central · navigation source"]
    GROQ["Groq API<br/>(general questions only)"]
    SIM["Browser simulator<br/>BroadcastChannel"]
    VERCEL["Vercel deployment<br/>same Next.js backend + docs site"]

    ESP32 -- "BLE VehicleState notify" --> PI
    PHONE -- "BLE nav/media commands" --> PI
    PI --> DISP
    PI -- "A2DP audio" --> SPK
    MIC -. "STT push-to-talk" .-> PI
    PI -- "REST /api/assistant/chat" --> VERCEL
    VERCEL -- "server-side key only" --> GROQ
    SIM -- "vehicle-sim channel" --> PI
```

## Software architecture (monorepo)

```mermaid
flowchart TB
    subgraph PKG["packages/"]
        SH["shared<br/>types & contracts"]
        BLE["ble-protocol<br/>UUIDs · encode/decode · MockBleTransport"]
        VC["vehicle-core<br/>VehicleSimulator engine"]
        NAV["navigation<br/>NavigationSimulator"]
        AI["ai-assistant<br/>NAVIX intents + prompt builder"]
    end
    subgraph APPS["apps/"]
        DASH["dashboard (Vite/React)<br/>800x480 kiosk UI"]
        BACK["backend (Next.js)<br/>REST API + docs site · Vercel/Pi"]
        MOB["mobile (Expo)<br/>companion controller"]
        SIMA["simulator (Vite/React)<br/>fault-injection panel"]
    end
    EMB["embedded/esp32<br/>Arduino firmware (C++)"]

    SH --> BLE & VC & NAV & AI
    BLE --> DASH & MOB
    VC --> DASH
    NAV --> DASH
    AI --> DASH & BACK
    SH --> DASH & BACK & MOB
    EMB -. "same JSON packets / UUIDs" .-> BLE
    SIMA -. "BroadcastChannel vehicle-sim" .-> DASH
```

## Deployment views

**Demo (Pi):** Pi OS → systemd runs backend (`next dev` for prototype;
owner-built production start documented in the Pi guide) + Chromium kiosk
dashboard; backend `.env.local` holds `GROQ_API_KEY` on the Pi only.

**Cloud:** Vercel project root = `apps/backend` (API + docs website);
`GROQ_API_KEY` set in Vercel env. Vehicle state truth stays on the device —
serverless memory is ephemeral, so the backend is a relay/AI proxy there
(see `apps/backend/lib/state.ts` comments). No key ever ships to browser/phone.

## Data-mode honesty rules

- Every value carries `dataSource`; UI badges and NAVIX's wording use it.
- Unavailable ≠ 0: nulls render as "—/Unavailable" and the assistant says so.
- Local deterministic intents answer vehicle/media questions; Groq is only
  for general questions and receives a facts-only prompt (`buildGroqMessages`).
- Core cluster functions work with no internet, no backend, no phone.

## Why this shape

- **One contract, four runtimes:** TS packages define types/packets consumed by
  web, Next server, React Native (types + mock) and mirrored in ESP32 C++.
- **Simulation-first:** engines are pure TS, so the demo path is also the test path.
- **Pi + Vercel from one backend:** Next.js route handlers deploy unchanged to
  Vercel and run locally on the Pi for the in-vehicle demo.
- **Hardware isolation:** pins/calibration live in `embedded/esp32/config.h`;
  transports sit behind interfaces (`BleTransport`, simulator engines).
