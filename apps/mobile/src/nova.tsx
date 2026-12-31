import { useContext, useEffect, useRef, useState } from "react";
import { Animated, Easing, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { SPRITE, type Layer } from "./sprite";
import { Feel } from "./ui";

export type FaceMood = "idle" | "thinking" | "happy" | "warning" | "sleepy";

function Sheet({ layers }: { layers: Layer[] }) {
  return (
    <Svg viewBox="0 0 64 64" width="100%" height="100%">
      {layers.flat().map(([colour, d], i) => <Path key={i} fill={colour} d={d} />)}
    </Svg>
  );
}
const fill = { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" } as const;

/** The same pixel character as the car display. Body squashes from the feet, arrow floats, eyes blink. */
export function NovaFace({ mood, size }: { mood: FaceMood; size: number }) {
  const { still } = useContext(Feel);
  const body = useRef(new Animated.Value(0)).current;
  const float = useRef(new Animated.Value(0)).current;
  const hop = useRef(new Animated.Value(0)).current;
  const [shut, setShut] = useState(false);
  const open = mood !== "happy" && mood !== "sleepy";

  useEffect(() => {
    if (still) return;
    const swing = (v: Animated.Value, duration: number) => {
      const t = (toValue: number) => Animated.timing(v, { toValue, duration, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
      return Animated.loop(Animated.sequence([t(1), t(0)]));
    };
    const a = swing(body, mood === "thinking" ? 550 : 1600);
    const b = swing(float, mood === "thinking" ? 400 : 1100);
    a.start();
    b.start();
    return () => { a.stop(); b.stop(); };
  }, [mood, still, body, float]);

  useEffect(() => {
    if (mood !== "happy" || still) return;
    hop.setValue(0);
    const a = Animated.sequence([
      Animated.timing(hop, { toValue: 1, duration: 200, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.spring(hop, { toValue: 0, speed: 14, bounciness: 14, useNativeDriver: true }),
    ]);
    a.start();
    return () => a.stop();
  }, [mood, still, hop]);

  useEffect(() => {
    if (!open || still) { setShut(false); return; }
    let t: ReturnType<typeof setTimeout>;
    const wait = () => { t = setTimeout(() => { setShut(true); t = setTimeout(() => { setShut(false); wait(); }, 140); }, 2600 + Math.random() * 2600); };
    wait();
    return () => clearTimeout(t);
  }, [open, still]);

  const eyes = mood === "happy" ? SPRITE.eyesHappy : mood === "sleepy" || shut ? SPRITE.eyesClosed : SPRITE.eyesOpen;
  return (
    <Animated.View
      accessible={false} importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, transform: [{ translateY: hop.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.09] }) }] }}
    >
      <Animated.View style={[fill, { transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -size / 32] }) }] }]}>
        <Sheet layers={[SPRITE.arrow]} />
      </Animated.View>
      <Animated.View style={[fill, {
        transformOrigin: "50% 95%",
        transform: [
          { scaleX: body.interpolate({ inputRange: [0, 1], outputRange: [1, 1.02] }) },
          { scaleY: body.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] }) },
        ],
      }]}>
        <Sheet layers={[SPRITE.body]} />
        <View style={fill}>
          <Sheet layers={[eyes, ...(mood === "warning" ? [SPRITE.brows, SPRITE.mouthSmall] : [SPRITE.mouthSmile]), ...(mood === "sleepy" ? [SPRITE.zed] : [])]} />
        </View>
      </Animated.View>
    </Animated.View>
  );
}
