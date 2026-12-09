import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { AssistantMood } from "@cluster/shared";

/**
 * Nova3D — lightweight procedural 3D companion character (no model files).
 *
 * Built from Three.js primitives: glossy capsule body, rounded head with a
 * dark face screen, glowing eyes/ear discs, swinging arms/legs, and a
 * glowing ring underfoot (à la the reference concept art). One small WebGL
 * canvas, capped pixel ratio — smooth on the Pi's modest GPU.
 *
 * Moods drive animation: idle/listening = gentle walk cycle + bob,
 * thinking = head tilt up, speaking = eye pulse + nod, happy = wave + bounce,
 * warning = head droop + red eyes. Drag to rotate; parent handles tap-to-chat.
 * Falls back to `fallback` (the flat SVG avatar) if WebGL is unavailable.
 */
export default function Nova3D({
  mood,
  accent,
  size = 160,
  fallback,
}: {
  mood: AssistantMood;
  accent: string;
  size?: number;
  fallback: React.ReactNode;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const moodRef = useRef(mood);
  const accentRef = useRef(accent);
  const [failed, setFailed] = useState(false);
  moodRef.current = mood;
  accentRef.current = accent;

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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(size, size);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 50);
    camera.position.set(0, 1.55, 5.2);
    camera.lookAt(0, 1.25, 0);

    scene.add(new THREE.AmbientLight(0xffffff, 0.85));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(2.5, 4, 3);
    scene.add(key);
    const rim = new THREE.PointLight(0x88ccff, 12, 12);
    rim.position.set(-2.5, 2, -1.5);
    scene.add(rim);

    const accentColor = new THREE.Color(accentRef.current);
    const white = new THREE.MeshStandardMaterial({ color: 0xf2f5f7, roughness: 0.32, metalness: 0.08 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x14181d, roughness: 0.25, metalness: 0.35 });
    const joint = new THREE.MeshStandardMaterial({ color: 0x39434d, roughness: 0.5, metalness: 0.4 });
    const glow = new THREE.MeshStandardMaterial({
      color: accentColor.clone(), emissive: accentColor.clone(), emissiveIntensity: 1.6, roughness: 0.4,
    });
    const eyeMat = glow.clone();

    const bot = new THREE.Group();
    scene.add(bot);

    // Body: rounded capsule torso
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.35, 6, 20), white);
    torso.position.y = 1.25;
    torso.scale.set(1, 1, 0.82);
    bot.add(torso);
    const chestLight = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 16), glow);
    chestLight.position.set(0, 1.38, 0.36);
    bot.add(chestLight);

    // Head group (tilts/nods/droops by mood)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.95, 0);
    bot.add(headGroup);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.52, 32, 24), white);
    head.scale.set(1.08, 0.92, 0.95);
    headGroup.add(head);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.44, 32, 24), dark);
    face.scale.set(0.92, 0.72, 0.6);
    face.position.set(0, -0.02, 0.2);
    headGroup.add(face);
    const eyeGeo = new THREE.SphereGeometry(0.055, 12, 12);
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.16, 0.06, 0.44);
    eyeL.scale.set(1, 1.5, 0.5);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.16;
    headGroup.add(eyeL, eyeR);
    // Ear discs (glow when listening/happy)
    const earGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.07, 20);
    const earL = new THREE.Mesh(earGeo, glow);
    earL.rotation.z = Math.PI / 2;
    earL.position.set(-0.55, 0.02, 0);
    const earR = earL.clone();
    earR.position.x = 0.55;
    headGroup.add(earL, earR);
    // Antenna + tip
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.22, 10), joint);
    stem.position.set(-0.28, 0.5, 0);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 12), glow);
    tip.position.set(-0.28, 0.64, 0);
    headGroup.add(stem, tip);

    // Arms (shoulder pivots so they can swing/wave)
    const mkArm = (side: 1 | -1) => {
      const g = new THREE.Group();
      g.position.set(0.46 * side, 1.52, 0);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.3, 4, 12), white);
      upper.position.y = -0.24;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 12), dark);
      hand.position.y = -0.52;
      g.add(upper, hand);
      bot.add(g);
      return g;
    };
    const armL = mkArm(-1);
    const armR = mkArm(1);

    // Legs (hip pivots)
    const mkLeg = (side: 1 | -1) => {
      const g = new THREE.Group();
      g.position.set(0.2 * side, 0.88, 0);
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.34, 4, 12), white);
      leg.position.y = -0.3;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.3), dark);
      foot.position.set(0, -0.62, 0.06);
      g.add(leg, foot);
      bot.add(g);
      return g;
    };
    const legL = mkLeg(-1);
    const legR = mkLeg(1);

    // Glowing ring underfoot (reference-art halo disc)
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.72, 48),
      new THREE.MeshBasicMaterial({ color: accentColor.clone(), transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    bot.add(ring);

    // Drag to rotate (touch + mouse); parent's click still fires for taps.
    let targetRotY = 0.25;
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
    const onUp = () => { dragging = false; };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);

    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const clock = new THREE.Clock();
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const t = clock.getElapsedTime();
      const m = moodRef.current;
      const amp = reduced ? 0.15 : 1;

      // accent colour follows the dashboard theme live
      const wanted = new THREE.Color(accentRef.current);
      glow.color.lerp(wanted, 0.12);
      glow.emissive.lerp(wanted, 0.12);
      eyeMat.color.lerp(m === "warning" ? new THREE.Color(0xff4433) : wanted, 0.1);
      eyeMat.emissive.lerp(m === "warning" ? new THREE.Color(0xff4433) : wanted, 0.1);
      (ring.material as THREE.MeshBasicMaterial).color.lerp(wanted, 0.12);

      // gentle idle drift + walk cycle
      bot.rotation.y += (targetRotY - bot.rotation.y) * 0.08;
      const walkSpeed = m === "happy" ? 9 : 5.2;
      const swing = Math.sin(t * walkSpeed) * 0.5 * amp;
      legL.rotation.x = swing;
      legR.rotation.x = -swing;
      bot.position.y = Math.abs(Math.sin(t * walkSpeed)) * 0.05 * amp;

      if (m === "happy") {
        // wave with the right arm + happy bounce
        armR.rotation.z = -2.4 + Math.sin(t * 7) * 0.45;
        armR.rotation.x = 0;
        armL.rotation.x = -swing;
        bot.position.y = Math.abs(Math.sin(t * 6)) * 0.14 * amp;
        headGroup.rotation.z = Math.sin(t * 3) * 0.08;
        headGroup.rotation.x = 0;
      } else if (m === "warning") {
        armL.rotation.x = 0; armR.rotation.x = 0;
        armL.rotation.z = 0.15; armR.rotation.z = -0.15;
        headGroup.rotation.x = 0.38; // droop
        headGroup.rotation.z = 0;
      } else if (m === "thinking") {
        headGroup.rotation.x = -0.22; // look up
        headGroup.rotation.z = 0.12;
        armL.rotation.x = -swing * 0.4; armR.rotation.x = swing * 0.4;
        armL.rotation.z = 0.12; armR.rotation.z = -0.12;
      } else if (m === "listening") {
        headGroup.rotation.z = 0.16; // attentive tilt
        headGroup.rotation.x = 0.05;
        armL.rotation.x = -swing * 0.6; armR.rotation.x = swing * 0.6;
        armL.rotation.z = 0.1; armR.rotation.z = -0.1;
      } else if (m === "speaking") {
        headGroup.rotation.x = Math.sin(t * 5) * 0.05;
        headGroup.rotation.z = 0;
        armL.rotation.x = -swing * 0.7; armR.rotation.x = swing * 0.7;
      } else {
        headGroup.rotation.x = Math.sin(t * 1.4) * 0.03;
        headGroup.rotation.z = Math.sin(t * 0.9) * 0.05;
        armL.rotation.x = -swing; armR.rotation.x = swing;
        armL.rotation.z = 0.08; armR.rotation.z = -0.08;
      }

      // eye pulse while speaking/thinking
      const pulse = m === "speaking" ? 1 + Math.sin(t * 8) * 0.25 : m === "thinking" ? 1 + Math.sin(t * 3) * 0.12 : 1;
      eyeL.scale.set(pulse, 1.5 * pulse, 0.5);
      eyeR.scale.copy(eyeL.scale);
      glow.emissiveIntensity = m === "listening" || m === "happy" ? 2.3 : 1.5;

      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = (mesh as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else if (mat) mat.dispose();
      });
      renderer.dispose();
      mount.removeChild(el);
    };
    // size/mood/accent are read via refs — rebuild only when size changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size]);

  if (failed) return <>{fallback}</>;
  return <div ref={mountRef} className="nova3d" style={{ width: size, height: size }} aria-hidden />;
}
