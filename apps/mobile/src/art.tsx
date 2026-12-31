import Svg, { Circle, Ellipse, G, Path, Rect } from "react-native-svg";
import { C } from "./theme";

/** The car display's flat pictures (apps/dashboard/src/components/Art.tsx), for React Native. */
export type Maneuver =
  | "depart" | "straight" | "turn-left" | "turn-right" | "slight-left" | "slight-right" | "merge" | "roundabout" | "arrive";

/** A bold arrow, with the roads not taken drawn darker behind it. */
interface Junction { route: string; other?: string; head: [number, number, number]; flip?: boolean }
const UP: Junction = { route: "M180 188V40", head: [180, 28, 0] };
const RIGHT: Junction = { route: "M112 188V116Q112 76 152 76H262", other: "M112 76V28", head: [274, 76, 90] };
const FORK: Junction = { route: "M130 188V146Q130 128 143 115L226 38", other: "M130 128V30", head: [235, 30, 47] };
const JUNCTIONS: Record<Exclude<Maneuver, "arrive">, Junction> = {
  depart: UP,
  straight: UP,
  "turn-right": RIGHT,
  "turn-left": { ...RIGHT, flip: true },
  "slight-right": FORK,
  "slight-left": { ...FORK, flip: true },
  merge: { route: "M108 188V174Q108 142 144 124T180 78V40", other: "M252 188V174Q252 142 216 124", head: [180, 28, 0] },
  // Traffic keeps left in India, so the roundabout is taken clockwise.
  roundabout: { route: "M180 194V172A33 33 0 0 1 180 106V30", other: "M180 106A33 33 0 0 1 180 172M230 139H266M130 139H94", head: [180, 18, 0] },
};
const HEAD = "M-44 44L0 0L44 44";
const PIN = "M180 14C139 14 108 45 108 84C108 132 156 160 180 190C204 160 252 132 252 84C252 45 221 14 180 14Z";
const CHECK = "M150 86L172 108L212 64";

/** Where you're going: the Arrived pin before its tick. */
export function PlacePin() {
  return (
    <Svg viewBox="0 0 360 210" width="100%" height="100%">
      <Ellipse cx={180} cy={190} rx={62} ry={12} fill={C.deep} />
      <Path d={PIN} fill={C.mark} />
      <Circle cx={180} cy={84} r={27} fill={C.deep} />
    </Svg>
  );
}

export function TurnSign({ maneuver }: { maneuver: Maneuver }) {
  const line = { fill: "none", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 28 } as const;
  if (maneuver === "arrive") {
    return (
      <Svg viewBox="0 0 360 210" width="100%" height="100%">
        <Ellipse cx={180} cy={190} rx={62} ry={12} fill={C.deep} />
        <Path d={PIN} fill={C.mark} />
        <Path d={CHECK} {...line} strokeWidth={16} stroke={C.deep} />
      </Svg>
    );
  }
  const j = JUNCTIONS[maneuver] ?? UP;
  const [x, y, angle] = j.head;
  return (
    <Svg viewBox="0 0 360 210" width="100%" height="100%">
      <G transform={j.flip ? "matrix(-1 0 0 1 360 0)" : undefined}>
        {j.other && <Path d={j.other} {...line} stroke={C.deep} />}
        <Path d={j.route} {...line} stroke={C.mark} />
        <Path d={HEAD} {...line} transform={`translate(${x} ${y}) rotate(${angle})`} stroke={C.mark} />
      </G>
    </Svg>
  );
}

export function Cover({ index }: { index: number }) {
  const box = { viewBox: "0 0 300 440", width: "100%", height: "100%", preserveAspectRatio: "xMidYMid slice" } as const;
  if (index === 1) {
    return (
      <Svg {...box}>
        <Rect x={-300} width={900} height={440} fill="#f4a63c" />
        <Circle cx={150} cy={214} r={74} fill="#fbe6b0" />
        <Path d="M-300 220H600V440H-300Z" fill="#1c6a78" />
        <Path d="M96 246H204M112 272H188M126 298H174" stroke="#fbe6b0" strokeWidth={9} strokeLinecap="round" />
        <Path d="M-300 356H0Q70 326 150 356T300 350H600V440H-300Z" fill="#124955" />
        <Path d="M262 440Q250 300 214 214" stroke="#0b2d35" strokeWidth={13} fill="none" />
        <Path d="M214 214Q168 182 128 214 172 204 214 214ZM214 214Q184 156 134 152 188 178 214 214ZM214 214Q226 152 276 142 236 172 214 214ZM214 214Q266 188 300 220 256 204 214 214Z" fill="#0b2d35" />
      </Svg>
    );
  }
  if (index === 2) {
    return (
      <Svg {...box}>
        <Rect x={-300} width={900} height={440} fill="#cfe3dc" />
        <Circle cx={224} cy={104} r={36} fill="#d9482b" />
        <Path d="M-300 214H0Q80 128 160 198T300 172H600V440H-300Z" fill="#6fa08a" />
        <Path d="M-300 264H0Q100 198 190 250T300 240H600V440H-300Z" fill="#2f6b55" />
        <Path d="M142 252H160L250 440H40Z" fill="#23282a" />
        <Path d="M150 268V286M149 306V332M147 356V394" stroke="#ffcf33" strokeWidth={7} />
      </Svg>
    );
  }
  return (
    <Svg {...box}>
      <Rect x={-300} width={900} height={440} fill="#27305c" />
      <Circle cx={204} cy={112} r={46} fill="#f3e3bd" />
      <Circle cx={184} cy={100} r={42} fill="#27305c" />
      <Path d="M-300 262H-14L72 176 138 240 204 190 300 262H600V440H-300Z" fill="#1b2246" />
      <Path d="M-300 270H600V440H-300Z" fill="#111632" />
      <Path d="M144 270H156L276 440H24Z" fill="#323c70" />
      <Path d="M150 284V298M150 316V338M150 362V400" stroke="#f3e3bd" strokeWidth={7} />
    </Svg>
  );
}

const ICONS = {
  car: "M6.4 5.5h11.2a2 2 0 0 1 1.9 1.4l1.4 4.3a2 2 0 0 1 1.1 1.8v4a1 1 0 0 1-1 1H20v1.5a1 1 0 0 1-1 1h-1.5a1 1 0 0 1-1-1V18h-9v1.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V18h-1a1 1 0 0 1-1-1v-4a2 2 0 0 1 1.1-1.8l1.4-4.3a2 2 0 0 1 1.9-1.4zM6.6 7.5 5.5 11h13l-1.1-3.5z",
  route: "M12 2.2 4.2 21.2 12 17l7.8 4.2z",
  music: "M20.5 2.8v12.9a3.2 3.2 0 1 1-2.2-3V7.5L10 9.1v8.6a3.2 3.2 0 1 1-2.2-3V5.6z",
  settings: "M10.3 2h3.4l.5 2.7a7.8 7.8 0 0 1 2.1 1.2l2.6-1 1.7 3-2.1 1.8a7.9 7.9 0 0 1 0 2.5l2.1 1.8-1.7 3-2.6-1a7.8 7.8 0 0 1-2.1 1.2l-.5 2.8h-3.4l-.5-2.8a7.8 7.8 0 0 1-2.1-1.2l-2.6 1-1.7-3 2.1-1.8a7.9 7.9 0 0 1 0-2.5L3.4 7.9l1.7-3 2.6 1a7.8 7.8 0 0 1 2.1-1.2zM12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z",
  alert: "M12 2.5a1.6 1.6 0 0 1 1.4.8l8.8 15.6a1.6 1.6 0 0 1-1.4 2.4H3.2a1.6 1.6 0 0 1-1.4-2.4l8.8-15.6a1.6 1.6 0 0 1 1.4-.8zM10.9 8.6v6h2.2v-6zM10.9 16.4v2.2h2.2v-2.2z",
  prev: "M5 5h2.4v14H5zM19 5.5v13L8.6 12z",
  next: "M16.6 5H19v14h-2.4zM5 5.5v13L15.4 12z",
  play: "M7 4.5v15l12-7.5z",
  pause: "M6.5 5H10v14H6.5zM14 5h3.5v14H14z",
  back: "M15.5 3.6 7.1 12l8.4 8.4 1.8-1.8L10.7 12l6.6-6.6z",
  forward: "M8.5 3.6 6.7 5.4l6.6 6.6-6.6 6.6 1.8 1.8 8.4-8.4z",
};
export type IconName = keyof typeof ICONS;
export function Icon({ name, size = 26, color = C.ink }: { name: IconName; size?: number; color?: string }) {
  return <Svg viewBox="0 0 24 24" width={size} height={size}><Path d={ICONS[name]} fill={color} fillRule="evenodd" /></Svg>;
}
