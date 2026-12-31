/** Content for the team docs website (served by this Next.js app). */

export interface GlossaryTerm { term: string; full: string; simple: string; why: string }

export const GLOSSARY: GlossaryTerm[] = [
  { term: "BLE", full: "Bluetooth Low Energy", simple: "A power-sipping short-range radio mode for small data packets (sensor readings, button presses).", why: "Carries vehicle/nav/control data between phone, ESP32 and Pi. Never used for music audio." },
  { term: "Classic Bluetooth / A2DP", full: "Advanced Audio Distribution Profile", simple: "The original Bluetooth mode designed to stream music to speakers/headphones.", why: "The Pi plays music to the BT speaker via A2DP. Different radio mode from BLE — both on the same chip must time-share." },
  { term: "AVRCP", full: "Audio/Video Remote Control Profile", simple: "Lets a controller send play/pause/next and read track info over Classic Bluetooth.", why: "How the Pi can show track + control playback once the speaker/media source is connected." },
  { term: "GATT", full: "Generic Attribute Profile", simple: "BLE's data model: services contain characteristics; centrals read/write/subscribe to them.", why: "Defines our Services/Characteristics/UUID contract (see BLE page)." },
  { term: "UUID", full: "Universally Unique Identifier", simple: "A 128-bit ID string that names a BLE service or characteristic.", why: "Phone, Pi and ESP32 must use identical UUIDs or they cannot talk." },
  { term: "Characteristic", full: "(BLE characteristic)", simple: "One named value inside a service — readable, writable, and/or notifiable.", why: "e.g. VehicleState characteristic notifies a JSON snapshot ~1×/s." },
  { term: "Central / Peripheral", full: "BLE roles", simple: "Peripheral advertises and holds data (ESP32); Central scans and connects (phone/Pi).", why: "ESP32 = peripheral sensor node. Phone & Pi dashboard = centrals." },
  { term: "Advertisement", full: "BLE advertising", simple: "Short beacon broadcasts a device sends so others can discover it.", why: "Your phone 'sees' SmartCluster because the ESP32 advertises it." },
  { term: "RSSI", full: "Received Signal Strength Indicator", simple: "How strong a radio signal arrived, in dBm (closer to 0 = stronger).", why: "Quick signal-quality check when pairing is flaky." },
  { term: "Bonding / Pairing", full: "BLE pairing & bonding", simple: "Pairing agrees encryption keys; bonding stores them for auto-reconnect later.", why: "Phone should re-connect to the cluster without re-pairing every trip." },
  { term: "ADC", full: "Analog-to-Digital Converter", simple: "Circuit that turns a smooth voltage (0–3.3 V on ESP32) into numbers 0–4095.", why: "Fuel/battery sensors are analog voltages; ESP32 ADC reads them. Needs calibration per sensor." },
  { term: "GPIO", full: "General-Purpose Input/Output", simple: "Programmable digital pins on Pi/ESP32.", why: "Touch SPI, buttons, LEDs, sensor digital lines attach here." },
  { term: "I2C", full: "Inter-Integrated Circuit", simple: "2-wire (SDA/SCL) shared bus for chips like the SSD1306 OLED.", why: "Legacy sketch uses I2C OLED on GPIO21/22. Touch on this display is SPI, not I2C." },
  { term: "SPI", full: "Serial Peripheral Interface", simple: "Fast multi-wire bus (MOSI/MISO/SCLK/CS) for displays and touch controllers.", why: "The Waveshare display's XPT2046 touch controller speaks SPI to the Pi GPIO header." },
  { term: "UART", full: "Universal Asynchronous Receiver-Transmitter", simple: "The classic serial link (TX/RX) used for debug logs and GPS modules.", why: "ESP32 Serial Monitor logs arrive over USB-UART at 115200 baud." },
  { term: "PWM", full: "Pulse-Width Modulation", simple: "Faking analog output by rapidly switching a pin on/off with varying duty cycle.", why: "Used for LED brightness / motor control; not core here yet." },
  { term: "SoC / SBC", full: "System on Chip / Single-Board Computer", simple: "Pi 4 = a full computer (SoC + RAM + ports) on one board. ESP32 = microcontroller SoC.", why: "Pi runs Linux + UI + audio; ESP32 just reads sensors and talks BLE." },
  { term: "ECU", full: "Electronic Control Unit", simple: "Any embedded computer controlling a vehicle function.", why: "Our cluster is an aftermarket ECU-style unit; production clusters talk over CAN." },
  { term: "CAN bus", full: "Controller Area Network", simple: "The robust in-car network real ECUs use to share speed/RPM/fuel data.", why: "Future scope: read real vehicle data via CAN/OBD-II instead of simulated sensors." },
  { term: "OBD-II", full: "On-Board Diagnostics, 2nd generation", simple: "Standard car diagnostic port (1996+) exposing emissions/engine data.", why: "Possible later data source with an OBD-II dongle + ELM327." },
  { term: "IMU", full: "Inertial Measurement Unit", simple: "Accelerometer + gyroscope sensing motion/orientation.", why: "Future: tilt/accident features. Not in current scope." },
  { term: "GNSS / GPS", full: "Global Navigation Satellite System", simple: "Satellite positioning (GPS is the US system; GNSS is the umbrella term).", why: "Phone provides location/navigation; Pi may add a GPS module later." },
  { term: "HDMI", full: "High-Definition Multimedia Interface", simple: "Digital video cable from Pi to display.", why: "Video only here — touch does NOT travel over this HDMI cable on this display." },
  { term: "TFT LCD", full: "Thin-Film-Transistor Liquid Crystal Display", simple: "The LCD panel technology (active-matrix).", why: "Our 5-inch 800×480 panel." },
  { term: "XPT2046", full: "Touchscreen controller IC model", simple: "Chip that reads resistive-touch pressure/position and reports coordinates over SPI.", why: "Must be enabled on the Pi (ads7846 overlay) before touches register." },
  { term: "Resistive vs Capacitive touch", full: "Touch technologies", simple: "Resistive: pressure between layers (works with stylus/gloves, 1 touch). Capacitive: finger's electrical field (multi-touch, phone-like).", why: "This display is resistive → single taps/swipes for cluster UI; design big targets." },
  { term: "REST API", full: "Representational State Transfer", simple: "Simple request/response web API over HTTP with JSON.", why: "Our Next.js backend exposes /api/* REST endpoints." },
  { term: "JSON", full: "JavaScript Object Notation", simple: "Text format for structured data ({key: value}).", why: "BLE payloads, API bodies and config files use JSON." },
  { term: "STT / TTS", full: "Speech-to-Text / Text-to-Speech", simple: "STT turns voice→text; TTS turns text→spoken audio.", why: "Assistant pipeline: mic → STT → intent/AI → TTS → speaker." },
  { term: "LLM", full: "Large Language Model", simple: "AI model (like Groq-hosted Llama) that generates/understands text.", why: "Groq API powers NAVIX's general answers; vehicle facts stay local/deterministic." },
  { term: "Monorepo", full: "Monolithic repository (workspace)", simple: "One git repo holding many packages/apps sharing types/config.", why: "Dashboard, backend, mobile, simulator and shared protocol stay in sync here." },
  { term: "Kiosk mode", full: "Kiosk (locked full-screen) mode", simple: "App launches full-screen at boot with no desktop chrome.", why: "Pi boots straight into the cluster — the Visteon demo experience." },
  { term: "systemd service", full: "systemd unit", simple: "Linux mechanism to auto-start programs at boot and restart them on crash.", why: "Backend + dashboard autostart on the Pi use systemd/Chromium kiosk launch." },
  { term: "Baud rate", full: "Signal symbols per second on serial", simple: "Speed of a UART link, e.g. 115200 baud.", why: "ESP32 Serial Monitor must match the firmware's baud or logs look like garbage." },
  { term: "Calibration", full: "Sensor calibration", simple: "Mapping raw sensor numbers to real units using known reference points.", why: "ADC raw → fuel %/voltage needs each sensor's real min/max. We deliberately do NOT invent values." },
];

export interface HardwareItem { name: string; role: string; details: string[]; status: string }

export const HARDWARE: HardwareItem[] = [
  {
    name: "Raspberry Pi 4 (main computer)",
    role: "Runs Linux, the cluster UI, Next.js backend, Bluetooth audio and the assistant UI.",
    details: [
      "Quad-core Cortex-A72, 2–8 GB RAM variants. Needs official-style 5 V / 3 A USB-C supply — undervoltage causes random reboots and crackly displays.",
      "Built-in Bluetooth (BLE + Classic/A2DP) and Wi-Fi. One radio time-shares BLE data and A2DP audio.",
      "Runs headless-friendly: HDMI display + optional USB mic + BT speaker.",
    ],
    status: "Display boots confirmed. Full stack bring-up in progress (see Guide).",
  },
  {
    name: "Waveshare 5inch HDMI LCD V2 — 800×480",
    role: "The cluster screen in front of the driver/demo audience.",
    details: [
      "Video: standard mini-HDMI input (800×480 native). Configure Pi output to 800×480 to avoid scaling/overscan.",
      "Touch: resistive, XPT2046 controller, wired over SPI through the 2×20 GPIO header — NOT through HDMI. The micro-USB port on the back is power-only.",
      "Needs SPI enabled + ads7846 dtoverlay + calibration (exact config in Guide / raspberry-pi-setup doc). Touch is single-point: design ≥44 px targets.",
      "A visible 'SSH default password' warning in the photo just means: change the Pi password and enable SSH keys before demo day.",
    ],
    status: "Panel + RPi OS boot seen in photos. Touch NOT yet verified — step 3 of the Guide.",
  },
  {
    name: "ESP32 (sensor node, optional/complementary)",
    role: "Reads analog fuel/battery sensors and advertises vehicle BLE data.",
    details: [
      "Built-in BLE 4.2 + ADCs on GPIO34/35/32 (legacy sketch pins). ADC range 0–4095 counts ≈ 0–3.3 V (with attenuation).",
      "Firmware in embedded/esp32/ — sensor abstraction + filtering + NimBLE/ESP32-BLE GATT server matching docs/ble-protocol.md.",
      "Wokwi simulates the legacy sketch; real sensor calibration values are still TBD — config.h holds placeholders on purpose.",
    ],
    status: "Legacy Arduino sketch preserved at repo root. New modular firmware written, not yet flashed/tested on a physical board.",
  },
  {
    name: "SSD1306 OLED 128×64 (legacy prototype)",
    role: "Original standalone dashboard display (repo's first version).",
    details: [
      "I2C OLED (SDA GPIO21, SCL GPIO22, addr 0x3C) showing speed/fuel/battery + LOW FUEL warning.",
      "Kept as the ESP32-only fallback demo if the Pi stack is unavailable.",
    ],
    status: "Code preserved unchanged (vehicle_dashboard.ino). Wokwi link in WOKWI_LINK.md.",
  },
  {
    name: "Analog sensors (fuel / battery) — pending spec",
    role: "Eventually provide real fuel % and battery voltage to the ESP32 ADC.",
    details: [
      "Typical implementations: fuel sender = variable resistor; battery = voltage divider scaling ~12 V down to the ESP32's 0–3.3 V ADC window. NEVER connect 12 V directly to Pi/ESP32 pins.",
      "Each needs measured calibration (raw ADC at known empty/full, known voltages) before fuel%/voltage math is trustworthy.",
      "Until then the system uses simulator values clearly labelled 'simulated'.",
    ],
    status: "Awaiting your final sensor specs — firmware is structured for it (config.h).",
  },
  {
    name: "Bluetooth speaker (audio output)",
    role: "Plays infotainment music + NAVIX's spoken replies in the demo.",
    details: [
      "Connects to the Pi as a Classic Bluetooth A2DP sink (PulseAudio/PipeWire). The Pi sources audio; the speaker just plays it.",
      "Simultaneous BLE (phone/ESP32 data) + A2DP audio = radio time-sharing. Usually OK at our tiny data rates; fallback = second USB BT dongle for audio.",
    ],
    status: "Not yet paired/tested with the Pi — Guide step 6.",
  },
  {
    name: "Microphone (assistant input) — to add",
    role: "Voice input for the hands-free assistant.",
    details: [
      "USB microphone is the simplest reliable Pi option. Continuous wake-word listening is power/CPU hungry and unreliable in noise — we use push-to-talk (mic button) reliably, browser STT where available, Pi STT provider pluggable later.",
      "3.5 mm/USB audio HATs are alternatives; verify ALSA device name with `arecord -l`.",
    ],
    status: "Not yet selected/purchased. Touch assistant fully works meanwhile.",
  },
  {
    name: "Android phone (companion app)",
    role: "BLE central + navigation source + remote control for the cluster.",
    details: [
      "Expo/React Native app (apps/mobile). Real BLE needs a development build (react-native-ble-plx) — Expo Go cannot do custom BLE.",
      "Android does NOT broadcast a universal turn-by-turn feed to other apps. The phone app must obtain instructions itself (own routing/maps SDK or user-entered destination flow) and forward them — documented honestly in the app README.",
    ],
    status: "Skeleton + mock BLE client written. Dev-build + on-phone BLE untested.",
  },
];

export interface CommandGroup { title: string; why: string; commands: { cmd: string; note: string }[] }

export const COMMANDS: CommandGroup[] = [
  {
    title: "Laptop — first setup",
    why: "Installs everything once. Node 20+ and Git are prerequisites (nodejs.org / git-scm.com).",
    commands: [
      { cmd: "git clone https://github.com/Sahana-Pixel/ESP32-Vehicle-Dashboard.git", note: "Clone the repo (creates ESP32-Vehicle-Dashboard folder)." },
      { cmd: "cd ESP32-Vehicle-Dashboard && git checkout dev", note: "All project work lives on the dev branch, not main." },
      { cmd: "corepack enable && corepack prepare pnpm@latest --activate", note: "Enables PNPM via Node's corepack (no extra installer)." },
      { cmd: "pnpm install", note: "Installs dashboard + backend + simulator + shared packages. Mobile (Expo) installs separately inside apps/mobile." },
    ],
  },
  {
    title: "Laptop — run everything (simulation mode)",
    why: "This is the no-hardware demo: simulated vehicle driving a real cluster UI.",
    commands: [
      { cmd: "pnpm dev", note: "Starts backend :8080 + dashboard :5173 + simulator :5174 together. Ctrl+C stops all." },
      { cmd: "pnpm dev:dashboard", note: "Only the cluster UI (http://localhost:5173)." },
      { cmd: "pnpm dev:simulator", note: "Only the simulator control panel (http://localhost:5174) — move sliders, watch cluster react." },
      { cmd: "pnpm dev:backend", note: "Only the Next.js backend (http://localhost:8080). /api/health proves it is alive." },
      { cmd: "pnpm typecheck", note: "TypeScript check across all packages/apps (mobile excluded — separate toolchain). Fix errors before committing." },
    ],
  },
  {
    title: "Groq API key (assistant brain)",
    why: "Vehicle questions are answered locally; only general questions call Groq — through the backend so the key stays secret.",
    commands: [
      { cmd: "cp apps/backend/.env.example apps/backend/.env.local", note: "Then edit .env.local and paste your key after GROQ_API_KEY= . File is git-ignored." },
      { cmd: "curl http://localhost:8080/api/health", note: "Look for \"groqConfigured\": true after restarting the backend." },
      { cmd: "curl -X POST http://localhost:8080/api/assistant/chat -H 'Content-Type: application/json' -d '{\"message\":\"explain torque\"}'", note: "Smoke-test the assistant endpoint from a terminal." },
    ],
  },
  {
    title: "Git — day-to-day on dev branch",
    why: "Keeps the Visteon demo code safe and reviewable. main stays clean; dev is the working branch.",
    commands: [
      { cmd: "git status", note: "What changed? Always check before committing." },
      { cmd: "git add -A && git commit -m \"feat(dashboard): describe change\"", note: "Single-line Conventional Commits: type(scope): summary. No body/trailers." },
      { cmd: "git push origin dev", note: "Pushes your branch to GitHub. Never force-push dev while the team uses it." },
      { cmd: "git pull origin dev", note: "Get teammates' latest work before starting." },
    ],
  },
  {
    title: "Deploy backend/docs to Vercel (free tier OK)",
    why: "One deployment serves the API + this docs website. Dashboard can also be hosted, but on the Pi it runs locally.",
    commands: [
      { cmd: "vercel link", note: "One-time: connect apps/backend as a Vercel project (Root Directory = apps/backend)." },
      { cmd: "vercel env add GROQ_API_KEY", note: "Paste the Groq key in Vercel's dashboard instead of any file. NEVER NEXT_PUBLIC_." },
      { cmd: "vercel --prod", note: "Production deploy. Owner-run builds — this is the step the owner executes." },
    ],
  },
  {
    title: "Raspberry Pi — system setup (summary; full guide in docs/raspberry-pi-setup.md)",
    why: "Turns a fresh Pi OS install into an auto-booting cluster terminal.",
    commands: [
      { cmd: "sudo apt update && sudo apt upgrade -y", note: "Update package lists and installed software." },
      { cmd: "sudo raspi-config", note: "Enable SPI (Interface Options), set Wi-Fi country, enable SSH if wanted." },
      { cmd: "ls /dev/input/by-id/ && evtest", note: "Verify the XPT2046 touchscreen appears and reports taps (install evtest first)." },
      { cmd: "bluetoothctl scan on", note: "Find the BT speaker; then: pair <MAC> → trust <MAC> → connect <MAC>." },
      { cmd: "systemctl status cluster-backend cluster-dashboard", note: "Check the auto-start services after reboot." },
    ],
  },
  {
    title: "ESP32 — firmware (summary; full guide in docs/esp32-setup.md)",
    why: "Flash the sensor/BLE firmware or run the legacy sketch in Wokwi.",
    commands: [
      { cmd: "arduino-cli board list", note: "With arduino-cli installed: shows the connected ESP32 port." },
      { cmd: "arduino-cli compile --fqbn esp32:esp32:esp32 embedded/esp32", note: "Compile check (needs ESP32 core installed — see ESP32 doc)." },
      { cmd: "arduino-cli upload -p COM5 --fqbn esp32:esp32:esp32 embedded/esp32", note: "Flash to the board (change COM5 to your port; /dev/ttyUSB0 on Linux/Pi)." },
      { cmd: "arduino-cli monitor -p COM5 -b esp32:esp32:esp32 --config baudrate=115200", note: "Open Serial Monitor at 115200 baud to watch sensor/BLE logs." },
    ],
  },
  {
    title: "Useful diagnostics",
    why: "When something refuses to work, these tell you which layer is lying.",
    commands: [
      { cmd: "curl http://localhost:8080/api/health", note: "Backend alive? Groq configured?" },
      { cmd: "curl http://localhost:8080/api/vehicle", note: "What vehicle snapshot does the backend hold right now?" },
      { cmd: "dmesg | tail -n 50", note: "Kernel log: USB/BT/display errors on the Pi." },
      { cmd: "vcgencmd measure_temp && vcgencmd get_throttled", note: "Pi temperature + undervoltage/throttling flags (non-zero = power problem)." },
      { cmd: "arecord -l && aplay -l", note: "List capture (mic) and playback (speaker) ALSA devices on the Pi." },
    ],
  },
];

export interface GuideStep { id: string; title: string; goal: string; why: string; actions: string[]; doneWhen: string }

export const GUIDE_STEPS: GuideStep[] = [
  {
    id: "s1", title: "1 · Prove it in simulation (laptop)",
    goal: "Cluster UI + backend + simulator running with zero hardware.",
    why: "Catches 90% of software bugs for free and gives you a demo even if hardware fails on the day. Always keep this path working.",
    actions: [
      "Clone repo, checkout dev, pnpm install (see Commands page).",
      "Copy apps/backend/.env.example → .env.local and paste GROQ_API_KEY.",
      "Run pnpm dev; open dashboard :5173 and simulator :5174.",
      "Move simulator sliders (low fuel, sensor failure, BLE drop) and confirm the cluster reacts; ask NAVIX about fuel/battery/next turn.",
    ],
    doneWhen: "Dashboard updates live from the simulator and NAVIX answers vehicle questions; /api/health shows groqConfigured true.",
  },
  {
    id: "s2", title: "2 · Boot the Pi + Waveshare display",
    goal: "Raspberry Pi OS on the 800×480 HDMI display, desktop visible and stable.",
    why: "If video/power is flaky, nothing above it matters. The photo's 'SSH default password' warning also reminds us to set a real password immediately.",
    actions: [
      "Flash Raspberry Pi OS (64-bit, Desktop) with Raspberry Pi Imager; pre-configure user, Wi-Fi country IN, SSH.",
      "Connect Pi → display via mini-HDMI; power Pi with a genuine 5 V/3 A USB-C supply; power display if needed.",
      "In /boot/firmware/config.txt ensure 800×480 output (hdmi_mode / cvt lines — exact block in docs/raspberry-pi-setup.md) so the UI is pixel-perfect, not scaled.",
      "Change the pi user password; confirm `vcgencmd get_throttled` returns 0x0 (no undervoltage).",
    ],
    doneWhen: "Stable desktop at 800×480, no rainbow/undervoltage icon, `get_throttled` = 0x0.",
  },
  {
    id: "s3", title: "3 · Enable + calibrate the touchscreen",
    goal: "Taps on the glass move the Pi cursor accurately.",
    why: "Touch here is a separate SPI device (XPT2046), not part of HDMI. Skipping this = a display that looks alive but ignores fingers — a classic demo-day trap.",
    actions: [
      "Seat the display's 2×20 header correctly on the Pi GPIO (pin-1 both sides aligned).",
      "sudo raspi-config → Interface Options → SPI → Enable.",
      "Add the ads7846 dtoverlay line for XPT2046 from docs/raspberry-pi-setup.md to config.txt; reboot.",
      "Run ls /dev/input and evtest: tap corners/edges; calibrate (xinput_calibrator or evdev config) until taps land under the finger.",
    ],
    doneWhen: "evtest shows EV_ABS X/Y + BTN_TOUCH on taps, and desktop taps hit what you aimed at.",
  },
  {
    id: "s4", title: "4 · Install the stack on the Pi",
    goal: "Node + PNPM + repo on the Pi; dashboard runs full-screen.",
    why: "The Pi is the final demo computer — prove the exact software that will be judged, on the exact hardware, weeks before the visit.",
    actions: [
      "apt update/upgrade; install Node 20 LTS (NodeSource), enable pnpm via corepack, git clone repo, checkout dev.",
      "cp apps/backend/.env.example apps/backend/.env.local; paste GROQ_API_KEY.",
      "pnpm install; start backend + dashboard manually; verify on the 800×480 screen.",
      "Create systemd service for the backend and Chromium kiosk autostart for the dashboard (commands in the Pi doc). Reboot and confirm auto-launch.",
    ],
    doneWhen: "Power-on → boot → cluster full-screen automatically, assistant answers from the Pi.",
  },
  {
    id: "s5", title: "5 · Assistant end-to-end (text → voice)",
    goal: "Ask NAVIX by typing, then by voice; hear/see replies without invented data.",
    why: "The AI feature is only credible if answers match live vehicle state and it admits when data is unavailable — which is how the local-intent layer is built.",
    actions: [
      "From the dashboard Assistant screen: fuel, battery, next turn, warnings, play music — verify numbers match the simulator values.",
      "Trigger sensor-failure in the simulator; ask fuel — NAVIX must say unavailable, not guess.",
      "Test a general question — with internet + key it should come from Groq (source label 'groq'); kill Wi-Fi and confirm graceful fallback.",
      "Add a USB mic when available; test push-to-talk STT; TTS via Pi speech settings (see Pi doc).",
    ],
    doneWhen: "Vehicle answers always match state; offline fallback is honest; no key visible in any browser/mobile code.",
  },
  {
    id: "s6", title: "6 · Bluetooth speaker + infotainment audio",
    goal: "Music actually audible from the BT speaker, controlled from the cluster UI.",
    why: "A music widget with silent output reads as fake in a demo. A2DP pairing quirks are normal — budget time for this step specifically.",
    actions: [
      "bluetoothctl: scan → pair → trust → connect the speaker; set it as default sink (pactl/wpctl per Pi OS version — see Pi doc).",
      "Play a test tone / demo track from the Pi; adjust volume from the dashboard Media screen and confirm audible change.",
      "While audio plays, connect the phone/simulator BLE path; if dropouts occur, fit a second USB BT dongle for A2DP (documented coexistence workaround).",
    ],
    doneWhen: "Audible music, UI play/pause/volume visibly/audibly work, no BLE dropouts during playback.",
  },
  {
    id: "s7", title: "7 · ESP32: Wokwi first, then real board",
    goal: "Firmware compiled, flashed, logging over serial; BLE advertising SmartCluster.",
    why: "Simulation proves logic without frying pins. Real ADC/BLE behaviour (noise, attenuation, phone compatibility) can only be proven on hardware.",
    actions: [
      "Run the preserved legacy sketch in Wokwi (link in WOKWI_LINK.md) with potentiometers as fake sensors.",
      "Install ESP32 Arduino core (or PlatformIO), open embedded/esp32, set config.h (mock mode ON first), compile + flash.",
      "Serial Monitor 115200: confirm filtered sensor prints; with a phone BLE scanner app, find 'SmartCluster' advertising the A001 service.",
      "Wire real sensors ONLY after their specs/calibration are agreed (voltage divider for battery; sender resistance map for fuel). Update config.h calibration per sensor — never guess.",
    ],
    doneWhen: "Board boots, logs sane filtered values, advertises BLE; phone scanner sees our UUIDs.",
  },
  {
    id: "s8", title: "8 · Android companion app",
    goal: "Expo dev-build on a real Android phone: scan, connect, send navigation.",
    why: "The phone is the intended navigation source. BLE in Expo needs a development build — Expo Go simply cannot load the native BLE library, which surprises everyone once.",
    actions: [
      "cd apps/mobile && npm install (standalone install — see its README).",
      "npx expo run:android (dev build) on a physical Android phone with USB debugging; the mock BLE client exercises UI flows first.",
      "Swap MockBleClient for react-native-ble-plx at the marked seam; scan for SmartCluster, connect, send a test navigation instruction; confirm dashboard shows it.",
    ],
    doneWhen: "Phone connects over real BLE and a pushed instruction appears on the cluster Navigation screen.",
  },
  {
    id: "s9", title: "9 · Visteon demo rehearsal + docs",
    goal: "A boring, repeatable 5-minute demo with fallbacks.",
    why: "Regional-office demos live or die on boring reliability: boot time, cables, offline behaviour. Rehearse the failure paths, don't just hope.",
    actions: [
      "Full cold-boot rehearsal: power on → cluster up → simulator scenario → assistant Q&A → music → BLE drop/recover.",
      "Pack fallbacks: laptop simulation mode, legacy ESP32+OLED sketch, this docs site offline (Vercel + screenshots).",
      "Freeze code on dev after rehearsal; tag the demo commit; print the one-page checklist (Commands + this Guide).",
    ],
    doneWhen: "Two consecutive clean rehearsals timed under 5 minutes, fallbacks packed.",
  },
];

export interface Faq { q: string; a: string }

export const FAQS: Faq[] = [
  { q: "Display shows picture but touch does nothing. Why?", a: "Touch is not HDMI on this model — it's the XPT2046 on SPI via the GPIO header. Enable SPI in raspi-config, add the ads7846 dtoverlay, check the 2×20 header seating, then verify with evtest. The back micro-USB is power-only. Full steps: Guide step 3 / Pi doc." },
  { q: "Pi reboots randomly / lightning-bolt icon / screen flickers?", a: "Undervoltage. Use a genuine 5 V⎓3 A supply and a short thick cable; check `vcgencmd get_throttled` (non-zero = power/thermal trouble). Cheap phone chargers are the #1 cause." },
  { q: "NAVIX says 'groq' answers offline / generic fallback?", a: "Either GROQ_API_KEY is missing in apps/backend/.env.local (check /api/health → groqConfigured), the Pi has no internet, or the backend isn't running. Vehicle questions work regardless — by design." },
  { q: "Dashboard loads but numbers never change?", a: "You're probably in Settings → Data mode 'Unavailable' (blanked) or 'ESP32' with no transport yet. Switch to Simulation, and if using the simulator app, remember both tabs must be on the same browser/machine (BroadcastChannel)." },
  { q: "Bluetooth speaker pairs but no sound / wrong device plays?", a: "Pairing ≠ audio routing. After connect, set the speaker as default sink (pactl list sinks / set-default-sink). Also confirm it's connected as A2DP, not just BLE-visible." },
  { q: "BLE + speaker audio keep cutting each other?", a: "One radio time-shares BLE and A2DP. Our BLE data is tiny; if dropouts persist, add a second USB Bluetooth dongle dedicated to A2DP audio. Documented in the Pi setup doc." },
  { q: "ESP32 serial logs look like garbage characters?", a: "Baud mismatch. Firmware uses 115200 — set the Serial Monitor to 115200, and confirm the correct COM port (arduino-cli board list)." },
  { q: "Phone app can't use BLE in Expo Go?", a: "Expected. react-native-ble-plx is a native module; Expo Go only ships a fixed library set. Build a development client (`npx expo run:android`) — steps in apps/mobile/README.md." },
  { q: "Fuel/battery values look 'wrong' on real sensors?", a: "Calibration. Raw ADC counts mean nothing until mapped with measured references per sensor. config.h marks values UNCALIBRATED; provide measured empty/full and voltage points, then update. Never connect 12 V directly to ESP32/Pi pins — use a divider." },
  { q: "Vercel deployment: backend state resets?", a: "Yes — serverless memory is ephemeral. By design the device (dashboard/ESP32) is the source of truth; Vercel hosts the API + Groq proxy + this docs site. The Pi runs the same backend locally for the car demo." },
  { q: "Where do I paste the Groq key??", a: "Local/Pi: apps/backend/.env.local (copy from .env.example). Vercel: Project → Settings → Environment Variables → GROQ_API_KEY. Nowhere else — never in dashboard/mobile code, never NEXT_PUBLIC_, never committed (it's git-ignored)." },
  { q: "Team member cloned main instead of dev?", a: "Run `git checkout dev`. All cluster work happens on dev; main is the preserved original submission. `git pull origin dev` to sync." },
];
