# Troubleshooting

Markdown mirror of the docs website `/troubleshooting` page (keep both in sync).
Order: power → display/touch → Pi services → backend → BLE/audio → sensors.

- **Display shows picture, touch does nothing** — Touch is XPT2046 over **SPI via the GPIO header**, not HDMI (back micro-USB is power-only). Enable SPI (`raspi-config`), add the `ads7846` dtoverlay line, reseat the 2×20 header powered-off, verify with `evtest`. See `raspberry-pi-setup.md` §4.
- **Random reboots / ⚡ism / flicker** — undervoltage. Genuine 5 V⎓3 A supply + short cable; `vcgencmd get_throttled` must be `0x0`.
- **Image scaled or offset** — 800×480 mode lines missing/wrong file: Bookworm reads `/boot/firmware/config.txt`. See Pi guide §3.
- **NAVIX gives offline/generic answers** — check `/api/health` → `groqConfigured`; key must be in `apps/backend/.env.local` (local/Pi) or Vercel env, backend restarted, Pi online. Vehicle questions never need Groq.
- **Dashboard numbers frozen** — Settings data-mode = Unavailable (blanked by design) or ESP32 with no transport; the browser simulator only drives a dashboard in the **same browser/machine** (BroadcastChannel).
- **BT speaker paired but silent** — set it as default sink (`pactl set-default-sink …`), confirm A2DP connection, test with `speaker-test`.
- **BLE/audio cut each other out** — one radio time-shares; move A2DP to a second USB BT dongle. Test, don't assume.
- **ESP32 serial garbage** — baud mismatch: 115200 in firmware *and* monitor. Wrong port ⇒ `arduino-cli board list`.
- **Expo Go has no BLE** — expected; BLE needs a dev build (`npx expo run:android`). Mock client covers UI in Expo Go.
- **Real sensor values look wrong** — calibration placeholders are *uncalibrated by design*. Measure references, update `embedded/esp32/config.h`. Never 12 V into ESP32/Pi pins (divider first).
- **Vercel backend "loses" vehicle state** — serverless ephemerality, by design: the device is source of truth; Vercel hosts API + Groq proxy + docs.
- **Cloned `main`, where is the cluster?** — `git checkout dev && git pull origin dev`.

Still stuck? Capture: `vcgencmd get_throttled`, `systemctl status cluster-backend`,
`curl localhost:8080/api/health`, `bluetoothctl info <MAC>`, last 50 serial lines
from the ESP32 — and which Guide step you were on.
