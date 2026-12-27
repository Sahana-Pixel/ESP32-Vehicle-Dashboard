import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { AssistantMood } from "@cluster/shared";

/**
 * Nova3D — procedural 3D companion (no model files), styled after the
 * cluster reference art: glossy white chibi robot, big helmet head with a
 * black visor, glowing arc eyes, cyan headphone ear-cups, a pointed head fin,
 * chest core ring, and a glowing holo-platform underneath.
 *  - visor face is a canvas texture: expressions + phoneme lip-sync + blink
 *  - walks in place; mood drives gestures (wave, point, droop, think...)
 *  - one small WebGL canvas, capped pixel ratio; drag to spin, parent handles tap
 * Falls back to the flat SVG avatar if WebGL is unavailable.
 */
export type NovaMood = AssistantMood | "concerned" | "navigating" | "resting";

const PHONEMES = ["closed", "open", "wide", "puckered", "flat", "tight"] as const;
type Phoneme = (typeof PHONEMES)[number];

function drawFace(
  ctx: CanvasRenderingContext2D,
  mood: NovaMood,
  phoneme: Phoneme,
  t: number,
  accent: string,
  blink: boolean,
) {
  const W = 512;
  const H = 288;
  ctx.clearRect(0, 0, W, H);
  const warn = mood === "warning" || mood === "concerned";
  const main = warn ? "#ffb020" : accent;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = main;
  ctx.fillStyle = main;
  ctx.shadowColor = main;
  ctx.shadowBlur = 26;

  const eyeY = 120;
  const eyeLX = 150;
  const eyeRX = 362;
  const eye = (x: number, rx: number, ry: number, alpha = 1) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.ellipse(x, eyeY, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  const archEyes = (lw: number, r: number) => {
    ctx.lineWidth = lw;
    for (const x of [eyeLX, eyeRX]) {
      ctx.beginPath();
      ctx.arc(x, eyeY + 22, r, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
  };

  switch (mood) {
    case "happy":
      archEyes(28, 54);
      break;
    case "thinking":
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(eyeLX - 38, eyeY - 56); ctx.lineTo(eyeLX + 32, eyeY - 42);
      ctx.moveTo(eyeRX + 38, eyeY - 56); ctx.lineTo(eyeRX - 32, eyeY - 48);
      ctx.stroke();
      eye(eyeLX, 34, 15);
      eye(eyeRX, 34, 40);
      break;
    case "warning":
    case "concerned":
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.moveTo(eyeLX - 40, eyeY - 50); ctx.lineTo(eyeLX + 38, eyeY - 26);
      ctx.moveTo(eyeRX + 40, eyeY - 50); ctx.lineTo(eyeRX - 38, eyeY - 26);
      ctx.stroke();
      eye(eyeLX, 34, 24, 0.92);
      eye(eyeRX, 34, 24, 0.92);
      break;
    case "resting":
      ctx.lineWidth = 12;
      for (const x of [eyeLX, eyeRX]) {
        ctx.beginPath();
        ctx.moveTo(x - 34, eyeY + 4);
        ctx.lineTo(x + 34, eyeY + 4);
        ctx.stroke();
      }
      break;
    case "navigating": {
      archEyes(22, 46);
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 5;
      const sx = 120 + ((t * 60) % 270);
      ctx.beginPath(); ctx.moveTo(sx, eyeY - 48); ctx.lineTo(sx, eyeY + 48); ctx.stroke();
      ctx.restore();
      break;
    }
    case "listening":
    case "speaking":
      if (blink) archEyes(18, 38); else { eye(eyeLX, 33, 44); eye(eyeRX, 33, 44); }
      break;
    default: // idle: friendly arch eyes like the reference art
      if (blink) {
        ctx.lineWidth = 14;
        for (const x of [eyeLX, eyeRX]) {
          ctx.beginPath(); ctx.moveTo(x - 32, eyeY + 14); ctx.lineTo(x + 32, eyeY + 14); ctx.stroke();
        }
      } else {
        archEyes(26, 50);
      }
  }

  // ---- mouth ----
  const my = 206;
  const mx = 256;
  ctx.shadowBlur = 16;
  if (mood === "speaking") {
    ctx.lineWidth = 12;
    switch (phoneme) {
      case "open": ctx.beginPath(); ctx.arc(mx, my, 19, 0, Math.PI * 2); ctx.fill(); break;
      case "wide": ctx.beginPath(); ctx.arc(mx, my - 10, 36, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke(); break;
      case "puckered": ctx.beginPath(); ctx.arc(mx, my, 10, 0, Math.PI * 2); ctx.stroke(); break;
      case "flat": ctx.beginPath(); ctx.ellipse(mx, my, 28, 9, 0, 0, Math.PI * 2); ctx.stroke(); break;
      case "tight": ctx.beginPath(); ctx.moveTo(mx - 26, my); ctx.lineTo(mx + 26, my); ctx.stroke(); break;
      default: ctx.beginPath(); ctx.moveTo(mx - 22, my); ctx.lineTo(mx + 22, my); ctx.stroke();
    }
  } else if (mood === "happy") {
    ctx.lineWidth = 13;
    ctx.beginPath(); ctx.arc(mx, my - 14, 40, Math.PI * 0.2, Math.PI * 0.8); ctx.stroke();
  } else if (mood === "warning" || mood === "concerned") {
    ctx.lineWidth = 12;
    ctx.beginPath(); ctx.arc(mx, my + 20, 30, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke();
  } else if (mood === "thinking") {
    ctx.lineWidth = 11;
    ctx.beginPath(); ctx.moveTo(mx - 16, my); ctx.lineTo(mx + 24, my - 5); ctx.stroke();
  } else if (mood === "listening") {
    ctx.lineWidth = 12;
    ctx.beginPath(); ctx.arc(mx, my - 8, 22, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
  } else if (mood === "resting") {
    ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(mx - 15, my); ctx.lineTo(mx + 15, my); ctx.stroke();
  } else {
    // idle: small contented smile
    ctx.lineWidth = 11;
    ctx.beginPath(); ctx.arc(mx, my - 12, 26, Math.PI * 0.2, Math.PI * 0.8); ctx.stroke();
  }
  ctx.shadowBlur = 0;
  // cheap bloom: blurred additive copy of the face onto itself
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.filter = "blur(10px)";
  ctx.globalAlpha = 0.45;
  ctx.drawImage(ctx.canvas, 0, 0);
  ctx.restore();
}

function radialTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.35, "rgba(255,255,255,0.35)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export default function Nova3D({
  mood,
  accent,
  size = 160,
  pointing = false,
  pixelScale = 1,
  fallback,
}: {
  mood: NovaMood;
  accent: string;
  size?: number;
  /** Navigation guidance gesture: point toward the nav card (stage right). */
  pointing?: boolean;
  /** CSS scale applied by the parent; renders sharper when the UI is scaled up. */
  pixelScale?: number;
  fallback: React.ReactNode;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const moodRef = useRef(mood);
  const accentRef = useRef(accent);
  const pointingRef = useRef(pointing);
  const [failed, setFailed] = useState(false);
  moodRef.current = mood;
  accentRef.current = accent;
  pointingRef.current = pointing;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min((window.devicePixelRatio || 1) * Math.max(1, pixelScale), 3));
    renderer.setSize(size, size);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 50);
    camera.position.set(0, 1.45, 5.9);
    camera.lookAt(0, 1.22, 0);

    // Soft studio reflections for the glossy shell + coloured night rim lights.
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.55;
    scene.add(new THREE.AmbientLight(0x8ea2ff, 0.45));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(2.2, 4, 4);
    scene.add(key);
    const rimBlue = new THREE.PointLight(0x4cc9ff, 14, 12);
    rimBlue.position.set(-2.6, 2.2, -1.6);
    scene.add(rimBlue);
    const rimViolet = new THREE.PointLight(0x9fb4d0, 5, 12);
    rimViolet.position.set(2.8, 1.2, -1.8);
    scene.add(rimViolet);

    const accent0 = new THREE.Color(accentRef.current);
    const ceramic = new THREE.MeshPhysicalMaterial({
      color: 0xf6f8fc, roughness: 0.3, metalness: 0.02, clearcoat: 1, clearcoatRoughness: 0.14,
    });
    const shade = new THREE.MeshPhysicalMaterial({
      color: 0xdfe5f2, roughness: 0.36, metalness: 0.02, clearcoat: 0.6, clearcoatRoughness: 0.2,
    });
    const graphite = new THREE.MeshPhysicalMaterial({
      color: 0x1b2036, roughness: 0.32, metalness: 0.65, clearcoat: 0.5,
    });
    const visorMat = new THREE.MeshPhysicalMaterial({
      color: 0x04050c, roughness: 0.05, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.03,
    });
    const glow = new THREE.MeshStandardMaterial({
      color: accent0.clone(), emissive: accent0.clone(), emissiveIntensity: 1.2, roughness: 0.35, metalness: 0.1,
    });

    const haloTex = radialTexture();
    const tinted: (THREE.SpriteMaterial | THREE.MeshBasicMaterial)[] = [];
    const halo = (parent: THREE.Object3D, x: number, y: number, z: number, scale: number, opacity: number) => {
      const mat = new THREE.SpriteMaterial({
        map: haloTex, color: accent0.clone(), transparent: true, opacity,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const s = new THREE.Sprite(mat);
      s.position.set(x, y, z);
      s.scale.set(scale, scale, 1);
      parent.add(s);
      tinted.push(mat);
      return s;
    };

    const add = <T extends THREE.Object3D>(parent: THREE.Object3D, obj: T, x = 0, y = 0, z = 0): T => {
      obj.position.set(x, y, z);
      parent.add(obj);
      return obj;
    };

    // ---- holo platform ----
    const floor = new THREE.Group();
    scene.add(floor);
    const floorGlowMat = new THREE.MeshBasicMaterial({
      map: haloTex, color: accent0.clone(), transparent: true, opacity: 0.2,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    tinted.push(floorGlowMat);
    const floorGlow = add(floor, new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), floorGlowMat), 0, 0.005, 0);
    floorGlow.rotation.x = -Math.PI / 2;
    const mkRing = (inner: number, outer: number, opacity: number) => {
      const mat = new THREE.MeshBasicMaterial({
        color: accent0.clone(), transparent: true, opacity, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      tinted.push(mat);
      const m = add(floor, new THREE.Mesh(new THREE.RingGeometry(inner, outer, 64), mat), 0, 0.012, 0);
      m.rotation.x = -Math.PI / 2;
      return { m, mat, base: opacity };
    };
    const ringA = mkRing(1.0, 1.03, 0.55);
    const ringB = mkRing(1.32, 1.34, 0);
    const ringC = mkRing(0.82, 0.84, 0);

    // ---- character ----
    const bot = new THREE.Group();
    scene.add(bot);

    // Torso (compact) + chest panel/core
    const torso = add(bot, new THREE.Mesh(new THREE.CapsuleGeometry(0.29, 0.26, 8, 24), ceramic), 0, 0.97, 0);
    torso.scale.set(1, 1, 0.86);
    add(bot, new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.12, 20), graphite), 0, 1.4, 0); // neck
    const panel = add(bot, new THREE.Mesh(new THREE.CircleGeometry(0.15, 28), graphite), 0, 1.04, 0.255);
    panel.rotation.x = -0.05;
    const coreRing = add(bot, new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.018, 10, 36), glow), 0, 1.04, 0.262);
    const core = add(bot, new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 16), glow), 0, 1.04, 0.268);
    halo(bot, 0, 1.04, 0.3, 0.4, 0.3);
    const chestBars: THREE.Mesh[] = [];
    for (let i = -1; i <= 1; i++) {
      const bar = add(bot, new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 0.03), glow), i * 0.075, 0.8, 0.265);
      bar.visible = false;
      chestBars.push(bar);
    }
    // waist band
    const waist = add(bot, new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.025, 8, 36), graphite), 0, 0.68, 0);
    waist.rotation.x = Math.PI / 2;
    waist.scale.set(1, 0.86, 1);

    // Head: glossy helmet + black visor with the face texture
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 2.02, 0);
    bot.add(headGroup);
    const head = add(headGroup, new THREE.Mesh(new THREE.SphereGeometry(0.6, 48, 36), ceramic));
    head.scale.set(1.1, 0.95, 1);
    const visor = add(headGroup, new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), visorMat), 0, -0.03, 0.42);
    visor.scale.set(0.58, 0.41, 0.24);
    // thin glowing visor rim
    const rimMat = new THREE.MeshBasicMaterial({ color: accent0.clone(), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide });
    tinted.push(rimMat);
    const visorRim = add(headGroup, new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), rimMat), 0, -0.03, 0.42);
    visorRim.scale.set(0.6, 0.43, 0.25);
    visorRim.renderOrder = -1;

    const faceCanvas = document.createElement("canvas");
    faceCanvas.width = 512;
    faceCanvas.height = 288;
    const faceCtx = faceCanvas.getContext("2d")!;
    const faceTex = new THREE.CanvasTexture(faceCanvas);
    faceTex.colorSpace = THREE.SRGBColorSpace;
    faceTex.anisotropy = 4;
    const oled = add(
      headGroup,
      new THREE.Mesh(
        new THREE.PlaneGeometry(0.94, 0.53),
        new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, toneMapped: false, depthWrite: false }),
      ),
      0, -0.03, 0.67,
    );
    // eye glow halos in front of the visor
    
    oled.rotation.x = -0.03;

    // Ear-cups with glowing rings (headphone look) + thinking arcs
    const earArcs: THREE.Mesh[] = [];
    for (const s of [-1, 1]) {
      const g = add(headGroup, new THREE.Group(), s * 0.7, -0.02, 0);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.16, 32), graphite);
      cup.rotation.z = Math.PI / 2;
      g.add(cup);
      const cap = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 32), shade), s * 0.085, 0, 0);
      cap.rotation.z = Math.PI / 2;
      const ringTrim = add(g, new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.028, 10, 40), glow), s * 0.095, 0, 0);
      ringTrim.rotation.y = Math.PI / 2;
      const dot = add(g, new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 14), glow), s * 0.1, 0, 0);
      dot.scale.set(0.5, 1, 1);
      halo(g, s * 0.13, 0, 0, 0.45, 0.25);
      const arc = add(g, new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.02, 8, 28, Math.PI * 1.3), glow), s * 0.1, 0, 0);
      arc.rotation.y = Math.PI / 2;
      arc.visible = false;
      earArcs.push(arc);
    }
    // Head fins (pointed, like the reference): bigger on the left
    const finL = add(headGroup, new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.46, 20), ceramic), -0.46, 0.58, 0.02);
    finL.rotation.z = 0.5;
    const finR = add(headGroup, new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.3, 20), ceramic), 0.44, 0.56, 0.02);
    finR.rotation.z = -0.4;
    add(headGroup, new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 14), glow), -0.55, 0.37, 0.05).scale.set(1, 0.7, 1);

    // Arms: dark shoulder, white upper arm, dark elbow/hand
    const mkArm = (side: 1 | -1) => {
      const g = new THREE.Group();
      g.position.set(0.36 * side, 1.22, 0);
      const pad = add(g, new THREE.Mesh(new THREE.SphereGeometry(0.115, 18, 14), ceramic), 0, 0.01, 0);
      pad.scale.set(1, 0.8, 1);
      add(g, new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.16, 6, 16), ceramic), 0, -0.18, 0);
      const elbow = add(g, new THREE.Group(), 0, -0.34, 0);
      elbow.add(new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), graphite));
      add(elbow, new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.12, 6, 12), ceramic), 0, -0.13, 0);
      const cuff = add(elbow, new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 8, 20), glow), 0, -0.2, 0);
      cuff.rotation.x = Math.PI / 2;
      const hand = add(elbow, new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 14), graphite), 0, -0.27, 0.01);
      hand.scale.set(1, 0.9, 1);
      bot.add(g);
      return { g, elbow };
    };
    const { g: armL, elbow: elbowL } = mkArm(-1);
    const { g: armR, elbow: elbowR } = mkArm(1);

    // Legs: thigh, knee, foot with a glowing sole strip
    const mkLeg = (side: 1 | -1) => {
      const g = new THREE.Group();
      g.position.set(0.15 * side, 0.64, 0);
      add(g, new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.1, 6, 16), ceramic), 0, -0.12, 0);
      const knee = add(g, new THREE.Group(), 0, -0.26, 0);
      knee.add(new THREE.Mesh(new THREE.SphereGeometry(0.08, 14, 12), graphite));
      add(knee, new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.08, 6, 14), ceramic), 0, -0.11, 0);
      const foot = add(knee, new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.16, 6, 14), ceramic), 0, -0.27, 0.06);
      foot.rotation.x = Math.PI / 2;
      foot.scale.set(1.05, 1, 0.72);
      const sole = add(knee, new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.025, 0.36), glow), 0, -0.345, 0.06);
      sole.scale.set(0.95, 1, 0.92);
      bot.add(g);
      return { g, knee };
    };
    const { g: legL, knee: kneeL } = mkLeg(-1);
    const { g: legR, knee: kneeR } = mkLeg(1);

    // Drag to rotate, ease back to the 3/4 view on release
    const HOME_ROT = -0.42;
    let targetRotY = HOME_ROT;
    let dragging = false;
    let lastX = 0;
    const el = renderer.domElement;
    el.style.touchAction = "none";
    el.style.cursor = "grab";
    const onDown = (e: PointerEvent) => { dragging = true; lastX = e.clientX; el.setPointerCapture(e.pointerId); };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      targetRotY += (e.clientX - lastX) * 0.012;
      lastX = e.clientX;
    };
    const onUp = () => {
      if (!dragging) return;
      dragging = false;
      targetRotY = HOME_ROT + Math.round((targetRotY - HOME_ROT) / (Math.PI * 2)) * Math.PI * 2;
      bot.rotation.y -= Math.round((bot.rotation.y - targetRotY) / (Math.PI * 2)) * Math.PI * 2;
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);

    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const clock = new THREE.Clock();
    let raf = 0;
    let lastFaceKey = "";
    const warnColor = new THREE.Color(0xffb020);
    const wanted = new THREE.Color();

    const tick = () => {
      raf = requestAnimationFrame(tick);
      const t = clock.getElapsedTime();
      const m = moodRef.current;
      const amp = reduced ? 0.15 : 1;
      const amberMood = m === "warning" || m === "concerned";

      wanted.set(amberMood ? warnColor : new THREE.Color(accentRef.current));
      glow.color.lerp(wanted, 0.1);
      glow.emissive.lerp(wanted, 0.1);
      for (const mt of tinted) mt.color.lerp(wanted, 0.1);

      // face redraw only when expression / phoneme / blink / scan step changes
      const phoneme = PHONEMES[Math.floor(t * 5.5) % PHONEMES.length];
      const blink = t % 4.2 < 0.14;
      const faceKey = `${m}|${m === "speaking" ? phoneme : ""}|${m === "navigating" ? Math.floor(t * 8) : ""}|${blink ? 1 : 0}|${accentRef.current}`;
      if (faceKey !== lastFaceKey) {
        lastFaceKey = faceKey;
        drawFace(faceCtx, m, phoneme, t, accentRef.current, blink);
        faceTex.needsUpdate = true;
      }

      // body motion
      bot.rotation.y += (targetRotY - bot.rotation.y) * 0.08;
      const walkSpeed = m === "happy" ? 7 : m === "resting" ? 0.8 : 4.2;
      const ph = t * walkSpeed;
      const stride = (m === "resting" ? 0.04 : 0.55) * amp;
      const swing = Math.sin(ph) * stride;
      legL.rotation.x = -swing;
      legR.rotation.x = swing;
      // knee bends while the leg swings forward
      kneeL.rotation.x = (0.12 + Math.max(0, Math.cos(ph)) * 0.75) * (stride / 0.55);
      kneeR.rotation.x = (0.12 + Math.max(0, -Math.cos(ph)) * 0.75) * (stride / 0.55);
      bot.position.y = Math.abs(Math.cos(ph)) * 0.05 * amp - 0.02;
      bot.rotation.z = Math.sin(ph) * 0.035 * amp;
      bot.rotation.x = 0.05;
      elbowL.rotation.x = -0.55 - Math.max(0, -swing) * 0.6;
      elbowR.rotation.x = -0.55 - Math.max(0, swing) * 0.6;
      torso.scale.set(1, 1 + (m === "resting" ? Math.sin(t * 1.1) * 0.015 : 0), 0.86);

      // arms: positive z swings the right arm outward, negative the left
      armL.rotation.z = -0.1;
      armR.rotation.z = 0.1;
      armL.rotation.x = swing * 0.9;
      armR.rotation.x = -swing * 0.9;
      if (m === "happy") {
        armR.rotation.z = 2.5 + Math.sin(t * 7) * 0.4; // greeting wave
        armR.rotation.x = 0;
        bot.position.y = Math.abs(Math.sin(t * 6)) * 0.12 * amp;
        headGroup.rotation.z = Math.sin(t * 3) * 0.08;
        headGroup.rotation.x = 0;
      } else if (m === "warning" || m === "concerned") {
        armL.rotation.x = 0; armR.rotation.x = 0;
        armL.rotation.z = -0.2; armR.rotation.z = 0.2;
        headGroup.rotation.x = 0.3;
        headGroup.rotation.z = 0;
      } else if (m === "thinking") {
        headGroup.rotation.x = -0.15;
        headGroup.rotation.z = 0.12;
        armL.rotation.x *= 0.4; armR.rotation.x *= 0.4;
      } else if (m === "listening") {
        headGroup.rotation.z = 0.15;
        headGroup.rotation.x = 0.05;
        armL.rotation.x *= 0.6; armR.rotation.x *= 0.6;
      } else if (m === "speaking") {
        headGroup.rotation.x = Math.sin(t * 5) * 0.05;
        headGroup.rotation.z = Math.sin(t * 2.2) * 0.07;
        armL.rotation.x *= 0.7; armR.rotation.x *= 0.7;
      } else if (m === "resting") {
        headGroup.rotation.x = 0.2 + Math.sin(t * 0.9) * 0.03;
        headGroup.rotation.z = 0;
      } else if (m === "navigating") {
        headGroup.rotation.y = Math.sin(t * 0.8) * 0.3;
        headGroup.rotation.x = 0;
        headGroup.rotation.z = 0;
        if (pointingRef.current) {
          armR.rotation.z = THREE.MathUtils.lerp(armR.rotation.z, 1.5, 0.12); // point toward the nav card
          armR.rotation.x = 0;
        }
      } else {
        headGroup.rotation.x = Math.sin(t * 1.4) * 0.03;
        headGroup.rotation.z = Math.sin(t * 0.9) * 0.05;
        headGroup.rotation.y = Math.sin(t * 0.5) * 0.1;
      }
      if (m !== "navigating") headGroup.rotation.y = headGroup.rotation.y * 0.92 + (-bot.rotation.y * 0.55) * 0.08;

      // ear progress arcs while thinking
      const showArc = m === "thinking";
      for (const arc of earArcs) {
        arc.visible = showArc;
        if (showArc) arc.rotation.x = t * 2.4;
      }
      // chest: pulse core, bars while talking/listening
      const talking = m === "listening" || m === "speaking";
      chestBars.forEach((bar, i) => {
        bar.visible = talking;
        bar.scale.y = 0.5 + Math.abs(Math.sin(t * (7 + i * 1.7) + i * 1.3)) * 1.6;
      });
      core.scale.setScalar(1 + Math.sin(t * (m === "listening" ? 6 : 2.2)) * (m === "listening" ? 0.2 : 0.08));
      coreRing.rotation.z = t * 0.6;
      glow.emissiveIntensity = m === "listening" || m === "happy" ? 1.6 : 1.2;

      // platform pulse
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.2);
      ringA.mat.opacity = ringA.base * (0.75 + 0.25 * pulse);
      ringB.m.scale.setScalar(1 + 0.04 * Math.sin(t * 1.6));
      ringB.mat.opacity = ringB.base * (0.6 + 0.4 * (1 - pulse));
      ringC.m.scale.setScalar(1 + 0.06 * Math.sin(t * 2.2 + 1));
      floorGlowMat.opacity = 0.18 + 0.05 * pulse;

      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      faceTex.dispose();
      haloTex.dispose();
      envTex.dispose();
      pmrem.dispose();
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else if (mat) mat.dispose();
      });
      renderer.dispose();
      mount.removeChild(el);
    };
    // size changes rebuild the canvas; mood/accent/pointing flow via refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, pixelScale]);

  if (failed) return <>{fallback}</>;
  return <div ref={mountRef} className="nova3d" style={{ width: size, height: size }} aria-hidden />;
}
