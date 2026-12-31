# Car Display phone app (Expo SDK 58)

Same look as the dashboard. Shares this phone's apps with the display, sends a destination, controls music.

```bash
cd apps/mobile
npm install        # standalone on purpose, not part of the pnpm workspace
npx expo start     # Expo Go shows the screens, but it has no Bluetooth
```

To connect to the car, install the full app: `npx eas-cli build -p android --profile preview` makes an
APK in Expo's cloud (needs a free Expo account), or `npx expo run:android` with Android Studio and USB.

- **Bluetooth only.** Tap Connect, search, pick Car Display and type the code from the display's
  Settings, Connections. Pi side: `deploy/pi/cluster_ble.py`. It reconnects by itself.
- **Driving message** opens WhatsApp with the text ready. Nothing is sent automatically.

## Phone apps in the car (Android only)

`modules/phone-link` is a small Android service that keeps working while the app is closed. It sends
Google Maps directions, the playing song, messages and calls to the car display over Bluetooth, and
does what the car or NAVIX asks. iPhones don't let an app see other apps, so none of this works there.

It needs the full app, not Expo Go. In the app, connect to the car display, then open Settings, Phone apps:

- **Allow access** (notification access): directions, music, messages, calls and replies.
- **Allow opening apps** (appear on top): starting Google Maps, WhatsApp, a call or another app.
- **Allow contacts and calls**: messaging or calling someone by name. Contacts stay on the phone.
- **Allow microphone**: talking to NAVIX after tapping Talk on the car display.

| You ask NAVIX | What happens |
| --- | --- |
| Reply to this person that I'm on my way | Sent from the car after one tap on Send |
| Send Rahul a WhatsApp saying… | WhatsApp opens with the words filled in; tap send on the phone |
| Play it on the car speaker | The phone's sound moves to the speaker on the Pi, once it is paired there |
| Send a voice note to Amma | Her chat opens; hold WhatsApp's microphone to record. WhatsApp lets no other app do that |
| Play the PP's Choice playlist on Amazon Music | The music app is asked for it. Each app decides whether it obeys |
| Play music, with every music app closed | The last music app used is woken and played, like Android Auto does. If it refuses, it opens on the phone |
| Call Rahul | The phone calls, if exactly one contact matches |

The phone must be unlocked for anything that opens an app.

Talk on the car display uses this phone's microphone. Android allows that only for an app you can see, so a small
"NAVIX is listening" card opens for one sentence (`ListenActivity.kt`). It needs the microphone and Allow opening apps.

Not yet tested on a physical phone.

## Updates without reinstalling

The installed app checks for a new version each time it opens, downloads it, and uses it at the next start
(Settings, App update does it at once). Publish one from this folder:

```sh
EAS_NO_VCS=1 npm run update -- --message "What changed"
```

This covers everything in TypeScript and the images. Changes in `modules/`, native packages, permissions or the
home-screen icon need a new build: raise `version` in `app.json` first, so older installs never get code they cannot run.
