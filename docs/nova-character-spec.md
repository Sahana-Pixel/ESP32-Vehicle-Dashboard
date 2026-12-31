> **Superseded:** NAVIX is now a small purple 2D pixel character with a gold direction arrow above it (`sprite.ts`, drawn by `apps/dashboard/src/components/Art.tsx` and `apps/mobile/src/nova.tsx`). The 3D version below was removed.

# NAVIX — 3D companion character specification

Target character for the automotive infotainment cluster: a friendly,
sophisticated robotic assistant (concept-car / industrial-design language,
in the spirit of Honda ASIMO meets Pixar mechanical charm), **not** a cartoon
toy. This document records (a) the full production asset specification for a
future game-engine-ready model, and (b) how the current lightweight runtime
implementation (`apps/dashboard/src/components/Nova3D.tsx`) maps onto it.

## 1. Design & materials (target)

- **Silhouette:** compact friendly humanoid, slightly exaggerated head for
  expression visibility (~1:2.5 head-to-torso), smooth rounded aerodynamic
  shells with ergonomic panel breaks.
- **Outer shell:** matte white ceramic-polymer composite, satin finish.
- **Joints/inner frame:** dark anodized titanium / brushed carbon-dark
  aluminium, gunmetal hinge inserts.
- **Accent trim:** metallic cyan/light-blue anodized rings at ears, collar,
  joints; chest power core.
- **Faceplate:** seamless curved dark gloss visor (translucent
  polycarbonate) over an internal OLED/micro-LED matrix.

## 2. Face: OLED expressions & phoneme lip-sync (target)

- Neutral: wide friendly rounded eyes, soft cyan glow, subtle eyelids,
  micro-idle breathing.
- Happy: crescent eyes + smile. Thinking: one eye narrowed, brow tilt,
  rotating ear progress rings. Navigating/attentive: focused eyes, scan-line
  pulse, ears angle toward interest. Listening: head tilt + chest/ear audio
  visualizer. Resting: dim slit eyes, slow breathing glow. Concerned/low-fuel:
  amber shift, brows angled down-inward.
- Mouth (digital phoneme set under the eyes): closed `—`, open A/O `●`,
  wide E/I `⌣`, puckered U/W `◦`, flat F/V `⌴`, tight M/B/P `—`, plus an
  audio waveform secondary display and micro head-bob speech sync.

## 3. Production asset technical spec (target, for a future GLB pass)

- Geometry: ~25,000–35,000 tris, clean quad flow, subdivision-ready.
- Rig: humanoid biped armature; ball/hinge joint constraints; rotating
  collar + ear pucks; 3 articulated mechanical fingers per hand;
  chest vents; ARKit-style 52 blendshapes mapped to §2 expressions/phonemes.
- Materials: PBR (BaseColor/Roughness/Metallic/Normal/Emissive), emissive
  maps for OLED face, ear rings, chest core; 4K textures optimised for
  Unreal/Unity/Kanzi/Qt/Android Automotive HMI runtimes.
- Animation loops: idle (weight shift, look-around, hands-on-hips rest pose),
  speaking (gestures + lip-sync), navigation pointing + nod confirm,
  greeting wave.

## 4. Current runtime implementation mapping (what ships today)

Procedural Three.js (no downloaded model/textures — deliberate for Raspberry
Pi 4 + 800×480 kiosk smoothness):

| Spec item | Runtime equivalent |
|---|---|
| Ceramic shell / titanium joints / cyan trim | `MeshStandardMaterial` white satin, gunmetal joints, emissive cyan collar/ear rings/shin trim following the dashboard accent theme |
| OLED visor face | 512×288 `CanvasTexture` on the faceplate, redrawn on expression/phoneme change |
| Expression matrix | idle/listening/thinking/speaking/happy/warning drawn in canvas; `concerned` (low fuel/battery, amber), `navigating` (scan pulse + pointing), `resting` (ignition off, breathing) mapped from live vehicle state in `App.tsx` (`sceneMood`) |
| Phoneme lip-sync | speaking mood cycles closed/open/wide/puckered/flat/tight mouth shapes (~5.5 Hz) + waveform bars; chest LED bars animate while speaking/listening |
| Ear progress rings | torus arc on each ear, visible + rotating while thinking |
| Rig/poses | shoulder/hip pivots: walk-cycle idle, greeting wave (happy), navigation pointing toward the nav card, head droop (warning), look-up (thinking), breathing scale (resting); 3-finger hands |
| Performance | single small WebGL canvas at a time, pixelRatio ≤1.75, alpha background, full disposal on unmount, SVG-avatar fallback if WebGL unavailable, `prefers-reduced-motion` damping |

Budget note: the deliverable above is intentionally far below the 25–35k-tri
production target — it is a *runtime* character for a Pi-class HMI. If a
hardened demo/showcase asset is commissioned later, produce a GLB to §3 and
swap it behind the same `Nova3D` component API (`mood`, `accent`, `pointing`),
keeping the canvas-OLED face layer for the §2 expression/phoneme set.
