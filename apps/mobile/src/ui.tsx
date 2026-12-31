import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import {
  AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text as RNText, TextInput, View,
  type StyleProp, type TextInputProps, type TextProps, type ViewStyle,
} from "react-native";
import * as Haptics from "expo-haptics";
import { Icon } from "./art";
import { C, F, R } from "./theme";

export const Feel = createContext({ haptics: true, still: false });

export function useReduceMotion(set: (v: boolean) => void) {
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(set);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", set);
    return () => sub.remove();
  }, [set]);
}

const SIZES = { small: 15, body: 17, lead: 21, title: 30, huge: 60 };
export function T({ size = "body", weight = "body", color = C.ink, style, ...rest }: TextProps & {
  size?: keyof typeof SIZES; weight?: keyof typeof F; color?: string;
}) {
  const s = SIZES[size];
  return <RNText maxFontSizeMultiplier={1.4} style={[{ fontFamily: F[weight], fontSize: s, lineHeight: Math.round(s * (s > 25 ? 1.12 : 1.38)), color }, style]} {...rest} />;
}

/** Soft press: squashes under the finger, springs back when let go. */
export function Press({ onPress, children, style, disabled, label, selected, role = "button" }: {
  onPress: () => void; children: ReactNode; style?: StyleProp<ViewStyle>; disabled?: boolean;
  label?: string; selected?: boolean; role?: "button" | "tab" | "switch";
}) {
  const { haptics, still } = useContext(Feel);
  const v = useRef(new Animated.Value(0)).current;
  // Squash in 90 ms, spring back in about 420 ms, the same as the car display.
  const to = (toValue: number) => {
    if (still) return;
    if (toValue) Animated.timing(v, { toValue, duration: 90, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    else Animated.spring(v, { toValue, useNativeDriver: true, speed: 16, bounciness: 14 }).start();
  };
  return (
    <Pressable
      onPressIn={() => { to(1); if (haptics) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined); }}
      onPressOut={() => to(0)}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={role === "switch" ? { checked: selected, disabled } : { selected, disabled }}
    >
      <Animated.View style={[style, disabled && { opacity: 0.5 }, {
        transform: [
          { scaleX: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.95] }) },
          { scaleY: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.91] }) },
        ],
      }]}>{children}</Animated.View>
    </Pressable>
  );
}

/** Content settles into place. Always visible, so nothing flashes if a frame drops. */
export function Settle({ children, from = "below", delay = 0, style }: {
  children: ReactNode; from?: "below" | "right"; delay?: number; style?: StyleProp<ViewStyle>;
}) {
  const { still } = useContext(Feel);
  const v = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) return;
    const a = Animated.spring(v, { toValue: 1, delay, useNativeDriver: true, speed: 14, bounciness: from === "right" ? 3 : 8 });
    a.start();
    return () => a.stop();
  }, [v, delay, from, still]);
  const move = v.interpolate({ inputRange: [0, 1], outputRange: [from === "right" ? 90 : 22, 0] });
  return <Animated.View style={[style, { transform: [from === "right" ? { translateX: move } : { translateY: move }] }]}>{children}</Animated.View>;
}

export function Button({ title, onPress, kind = "main", disabled }: { title: string; onPress: () => void; kind?: "main" | "quiet" | "field" | "danger"; disabled?: boolean }) {
  const bg = { main: C.ink, quiet: C.panel, field: C.fieldInk, danger: C.alert }[kind];
  const fg = { main: C.bg, quiet: C.ink, field: C.field, danger: "#ffffff" }[kind];
  return (
    <Press onPress={onPress} disabled={disabled} style={[s.button, { backgroundColor: bg }]}>
      <T weight="bold" color={fg} size="body">{title}</T>
    </Press>
  );
}

export function Input({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 8 }}>
      <T weight="semi">{label}</T>
      <TextInput style={s.input} placeholderTextColor={C.muted} selectionColor={C.mark} accessibilityLabel={label} maxFontSizeMultiplier={1.4} {...props} />
    </View>
  );
}

export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const { still } = useContext(Feel);
  const v = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    if (still) v.setValue(value ? 1 : 0);
    else Animated.spring(v, { toValue: value ? 1 : 0, useNativeDriver: true, speed: 16, bounciness: 12 }).start();
  }, [value, v, still]);
  return (
    <Press role="switch" selected={value} label={label} onPress={() => onChange(!value)} style={s.row}>
      <T style={{ flex: 1 }}>{label}</T>
      <View style={[s.track, { backgroundColor: value ? C.field : C.line }]}>
        <Animated.View style={[s.knob, { transform: [
          { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, 24] }) },
          { scaleX: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.35, 1], extrapolate: "clamp" }) },
        ] }]} />
      </View>
    </Press>
  );
}

export function LinkRow({ title, note, onPress }: { title: string; note: string; onPress: () => void }) {
  return (
    <Press onPress={onPress} label={`${title}, ${note}`} style={s.row}>
      <View style={{ flex: 1 }}>
        <T size="lead" weight="bold">{title}</T>
        <T size="small" color={C.muted}>{note}</T>
      </View>
      <Icon name="forward" size={22} color={C.muted} />
    </Press>
  );
}

const s = StyleSheet.create({
  button: { minHeight: 56, borderRadius: R, paddingHorizontal: 20, alignItems: "center", justifyContent: "center" },
  input: { minHeight: 56, borderRadius: R, paddingHorizontal: 18, backgroundColor: C.panel, color: C.ink, fontFamily: F.semi, fontSize: 18 },
  row: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: 14, borderTopWidth: 1, borderTopColor: C.line, paddingVertical: 10 },
  track: { width: 58, height: 34, borderRadius: 17, padding: 4 },
  knob: { width: 26, height: 26, borderRadius: 13, backgroundColor: "#ffffff" },
});
