# Raspberry Pi 4 — complete deployment guide

Primary cluster computer: Raspberry Pi 4 + Waveshare **5inch HDMI LCD V2**
(800×480, XPT2046 resistive touch). Long-form companion to the docs website
`apps/backend/app/guide` (same steps, tickable there).

> **First, three facts about this display that everything else depends on**
> 1. **Video is HDMI** (mini-HDMI in, 800×480 native).
> 2. **Touch is NOT HDMI.** The XPT2046 touch controller talks **SPI** to the
>    Pi through the 2×20 GPIO header on the back. No header seating / no SPI /
>    no overlay ⇒ picture but zero touch response.
> 3. The micro-USB socket on the back is labelled **"Power Only"** — it does
>     not carry touch (and gives no useful data path). Ignore it for input.

---

## 1. OS installation

1. Install **Raspberry Pi Imager**, choose *Raspberry Pi OS (64-bit)* (Desktop
   edition — you need a desktop only for the first calibration/test pass).
2. In Imager settings set: hostname `cluster`, username `pi`, a **real
   password** (the photo's SSH warning just means the default password is still
   active), Wi-Fi country `IN`, your Wi-Fi SSID/key, SSH enabled if you want it.
3. Flash, insert card, connect mini-HDMI to the display, connect the GPIO
   header (see §4), power with a genuine **5 V ⎓ 3 A USB-C** supply.

Verify power health immediately:

```bash
vcgencmd measure_temp
vcgencmd get_throttled   # must print 0x0; anything else = undervoltage/thermal
```

## 2. First updates & tools

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y git curl blueman bluez evtest xinput-calibrator \
  pulseaudio-utils alsa-utils
```

(`blueman` gives a GUI if `bluetoothctl` feels hostile; `evtest` proves touch;
`xinput-calibrator` fixes mapping; `pulseaudio-utils` inspects audio sinks.)

## 3. Display (video) configuration

Native resolution is **800×480**. Add/confirm in `/boot/firmware/config.txt`
(Pi OS Bookworm+; older releases use `/boot/config.txt`):

```ini
# Waveshare 5inch HDMI LCD V2 — 800x480
hdmi_force_hotplug=1
max_usb_current=1
hdmi_group=2
hdmi_mode=87
hdmi_cvt 800 480 60 6 0 0 0
disable_overscan=1
```

Reboot. If the image is scaled/offset, the mode lines did not apply (wrong
file, or the panel needs `hdmi_safe=1` once to reset, then remove it).
Rotation, if the enclosure mounts the panel sideways:

```ini
display_rotate=2   # 0/1/2/3 = 0/90/180/270 — last resort; prefer native landscape
```

## 4. Touchscreen (XPT2046 over SPI) — the step everyone gets wrong

1. **You do not** connect a USB cable for touch on this model. Seat the
   display's 2×20 header fully on the Pi GPIO header, pin-1 to pin-1,
   **Pi powered off**.
2. Enable SPI: `sudo raspi-config` → *Interface Options* → *SPI* → Yes.
3. Add the touch overlay to the same `config.txt` (XPT2046 defaults used by
   Waveshare for this panel):

```ini
dtoverlay=ads7846,cs=1,penirq=25,penirq_pull=2,speed=50000,xohms=150,xmin=200,xmax=3900,ymin=200,ymax=3900
```

4. Reboot, then prove the device exists:

```bash
ls /dev/input/by-id/
sudo evtest            # pick the ADS7846/XPT2046 event device; tap corners.
                       # You must see EV_ABS ABS_X/ABS_Y and BTN_TOUCH events.
lsusb                  # (expect nothing new here — SPI touch is not USB)
```

**Display not sitting on the Pi?** Seven male-to-female jumper wires do the same job, same pin number
on both sides: 1 (3V3), 6 (GND), 19, 21, 22, 23 and 26. See [touch-wiring.png](touch-wiring.png). Never wire
the 5 V pins (2 and 4), and power the display from its own micro-USB socket.

**Line touch up with the picture:** run `cluster touch` and press the five circles. It is saved and applied at
every start. (The steps below are the manual way.)

5. Calibrate until taps land under your finger:

```bash
xinput_calibrator      # tap the crosses; it writes an Xorg config snippet
# or start with the overlay values above and adjust xmin/xmax/ymin/ymax
```

6. If `evtest` shows nothing: reseat the header (power off), check SPI is
   really enabled (`ls /dev/spidev*`), and that the overlay line is in the
   file the firmware actually loads for your Pi OS version.

## 4b. Fuel and battery inputs (Arduino Uno on USB)

The Pi has no analog inputs, so an Arduino Uno reads two 10k knobs and sends them over USB.

| Part | Uno pin |
|---|---|
| Fuel knob, middle leg | A0 |
| Battery knob, middle leg | A1 |
| Both knobs, outer legs | GND and 5V. The Uno has one 5V hole, so the second knob uses IOREF, which is also 5V on an Uno. Never 3.3V or Vin |

1. Open `embedded/arduino-uno/car_inputs/car_inputs.ino` in the Arduino IDE, pick **Arduino Uno** and its port, and upload.
2. Plug the Uno into any USB port on the Pi. Use USB only: its pins are 5 V and the Pi's take 3.3 V.
3. Home shows both levels. An input with nothing wired to it, or an unplugged Uno, shows "Not connected".

Fuel runs from 0 to 100% and is low at 15%. Litres and range are estimates from an assumed 30 litre tank and 15 km per litre (`TANK_LITRES` and `KM_PER_LITRE` in `packages/shared/src/index.ts`). The battery knob covers 0 to 16 V and is low under 11.8 V. A real 12 V
battery must never go straight to the Uno: use 22k from the battery to A1 and 10k from A1 to GND, which matches the
same scale. A real fuel sender needs its own resistor and new end points in `deploy/pi/cluster_inputs.py`.

## 5. Node.js + PNPM + repo

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
node -v                # expect v20.x+
corepack enable && corepack prepare pnpm@latest --activate
pnpm -v

git clone https://github.com/Sahana-Pixel/ESP32-Vehicle-Dashboard.git
cd ESP32-Vehicle-Dashboard
git checkout dev
pnpm install           # dashboard + backend + simulator (mobile is separate)
```

## 6. Environment (Groq API key)

```bash
cp apps/backend/.env.example apps/backend/.env.local
nano apps/backend/.env.local   # GROQ_API_KEY=<paste your key>, keep GROQ_MODEL default
```

**Car display on the Pi:** the backend is not needed. Put the same two lines in
`~/car-display/assistant.env` (`chmod 600`); `cluster_server.py` reads it for every question and the
key never reaches the page. If NAVIX says it couldn't answer, look at `~/car-display/server.log`: error
401 means a bad key, 404 a model Groq has retired (change `GROQ_MODEL`).

`.env.local` is git-ignored. Never put the key in the dashboard/mobile apps,
never prefix it `NEXT_PUBLIC_`, never screenshot it into docs.

## 7. Run manually first (prove before autostart)

```bash
pnpm dev:backend       # terminal 1 — Next.js API on :8080 (keep running)
pnpm dev:dashboard     # terminal 2 — cluster UI on :5173
# open http://localhost:5173 on the Pi desktop browser once, check 800x480 fit
curl http://localhost:8080/api/health   # groqConfigured should be true
```

## 8. Bluetooth speaker (A2DP audio)

```bash
sudo systemctl enable --now bluetooth
bluetoothctl
# inside bluetoothctl:
power on
agent on
scan on                # note the speaker MAC
pair AA:BB:CC:DD:EE:FF
trust AA:BB:CC:DD:EE:FF
connect AA:BB:CC:DD:EE:FF
scan off
exit

pactl list sinks short               # find the bluez sink
pactl set-default-sink <sink-name>   # route audio to the speaker
speaker-test -t wav -c 1             # audible check
```

Pairing alone does not route audio — the `set-default-sink` step (or the
desktop Sound settings) is what makes the speaker actually play.

**BLE + A2DP coexistence:** the Pi's one radio time-shares BLE (tiny data
rates here) and Classic A2DP audio. Usually fine; **test it** (Guide step 6).
If you see mutual dropouts, the documented fix is a second USB Bluetooth
dongle dedicated to A2DP so BLE stays on the built-in radio. Do not assume —
measure playback while a BLE connection is active.

## 9. Kiosk + auto-start (power on → cluster)

Backend as a systemd service:

```bash
sudo tee /etc/systemd/system/cluster-backend.service >/dev/null <<'EOF'
[Unit]
Description=Smart Cluster Backend (Next.js API)
After=network-online.target
Wants=network-online.target

[Service]
WorkingDirectory=/home/pi/ESP32-Vehicle-Dashboard/apps/backend
ExecStart=/usr/bin/pnpm run dev
Restart=on-failure
Environment=PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now cluster-backend
```

> `pnpm run dev` is used for the prototype so no build step is needed to demo.
> For a hardened install, the owner builds once (`pnpm --filter @cluster/backend build`)
> and starts with `pnpm start` instead.

Dashboard kiosk via Chromium (Wayland/labwc or X11 — adjust the autostart
file the Pi OS release uses; `/home/pi/.config/lxsession/LXDE-pi/autostart`
on X11, `~/.config/labwc/autostart` on Wayland):

```bash
@chromium --noerrdialogs --disable-infobars --kiosk http://localhost:5173
```

Notes: wait for the backend (`curl` retry loop) if the assistant complains at
first boot; disable screen blanking/DPMS in Pi OS settings so the cluster
never sleeps mid-demo; `Restart=on-failure` above keeps the API alive.

## 10. Updating the application

```bash
cd ~/ESP32-Vehicle-Dashboard
git pull origin dev
pnpm install
sudo systemctl restart cluster-backend
# dashboard: hard-refresh the kiosk (Ctrl+R in Chromium) or reboot
```

## 11. Troubleshooting (fast map)

| Symptom | First check |
|---|---|
| Picture OK, touch dead | §4: header seated? SPI on? overlay loaded? `evtest` |
| Random reboots / ⚡ icon | `vcgencmd get_throttled` ≠ 0x0 → better 5 V/3 A supply/cable |
| Image scaled/shifted | §3 mode lines in the config file your Pi OS actually reads |
| No sound from BT speaker | paired **and** set as default sink (§8); `pactl list sinks` |
| Assistant always "offline" | backend running? `.env.local` key? `/api/health` → `groqConfigured` |
| BLE drops when music plays | radio time-sharing → USB BT dongle for A2DP (§8) |
| Boot shows desktop, no kiosk | autostart file for your session type; `systemctl status cluster-backend` |

See also `docs/troubleshooting.md` and the docs website `/troubleshooting`.

## Car display launcher (existing Pi, nothing erased)

For a Pi that already holds data: skip section 1. Everything lives in `~/car-display`.

1. On the laptop, build the dashboard: `pnpm --filter @cluster/dashboard exec vite build`
2. Copy `apps/dashboard/dist/*` to `~/car-display/app/` and `deploy/pi/*` to `~/car-display/`
3. On the Pi: `cluster start | stop | restart | status | enable | disable` (`enable` opens it at boot). `cluster icon` puts a NAVIX icon on the desktop and in the menu, to open it again after closing it (copy `navix.png` next to `cluster` first)
   - `cluster margin 39 37` sets the empty border (sides, then top and bottom) for the whole Pi screen, desktop included. 39 37 is about 0.5 cm on the 5-inch panel. It is applied again at every login.
   - `cluster size 848x480` or `640x480` changes the screen mode.

The display can also be closed from Settings, Exit to desktop. The phone app connects
over Bluetooth with the 6-digit code shown in Settings, Connections (`cluster_ble.py`). A made-up
route and music appear only in Settings, Data, Demo mode. The display has no car or ESP32 readings.
**Phone sound:** the Pi can play the phone's media sound through a powered speaker on its 3.5 mm jack.
Copy `deploy/pi/pulse-default.pa` to `~/.config/pulse/default.pa` (it keeps calls on the phone), run
`systemctl --user restart pulseaudio`, then tap Settings, Connections, Pair phone sound and pick
Car Display in the phone's Bluetooth settings. This does not need the phone app.
After that, **Sound on** on Home or Music moves the sound between the phone and the car speaker.

**Talking to NAVIX:** the Pi has no microphone, so Talk listens through the phone (app 0.4.0 or newer,
microphone allowed in Settings, Phone apps). The phone turns speech into words with its own speech service
and reads the answer aloud. Settings, Connections turns the reading off.

If `bluetoothctl show` finds no controller, check that no login prompt is using the chip's line:
`sudo systemctl disable --now serial-getty@ttyAMA0`, then restart the Pi.
To change the code: `rm ~/car-display/phone-code && cluster restart`.

With the Android app's Phone apps page allowed, Google Maps directions, music, messages and calls
show up here too, and NAVIX can act on them (see `apps/mobile/README.md`). NAVIX picks from a fixed
list of actions in `packages/ai-assistant/src/actions.ts`; none of them touches the car's driving.
Groq's free plan allows roughly ten questions a minute.
