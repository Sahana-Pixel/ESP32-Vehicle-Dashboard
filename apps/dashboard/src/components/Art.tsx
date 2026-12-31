import type { AssistantMood, Maneuver } from "@cluster/shared";
import { SPRITE, type Layer } from "./sprite";

/** Flat 2D pictures. Colours come from the theme: --field, --field-ink, --deep, --mark. */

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
    <svg className="turn-sign" viewBox="0 0 360 210" aria-hidden>
      <ellipse cx={180} cy={190} rx={62} ry={12} fill="var(--deep)" />
      <path className="pin" d={PIN} fill="var(--mark)" />
      <circle className="pin" cx={180} cy={84} r={27} fill="var(--deep)" />
    </svg>
  );
}

/** The next junction drawn the way a direction sign shows it. */
export function TurnSign({ maneuver }: { maneuver: Maneuver }) {
  const line = { fill: "none", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 28 } as const;
  if (maneuver === "arrive") {
    return (
      <svg className="turn-sign" viewBox="0 0 360 210" aria-hidden>
        <ellipse cx={180} cy={190} rx={62} ry={12} fill="var(--deep)" />
        <path className="pin" d={PIN} fill="var(--mark)" />
        <path d={CHECK} {...line} strokeWidth={16} stroke="var(--deep)" />
      </svg>
    );
  }
  const j = JUNCTIONS[maneuver];
  const [x, y, angle] = j.head;
  return (
    <svg className="turn-sign" viewBox="0 0 360 210" aria-hidden>
      <g transform={j.flip ? "matrix(-1 0 0 1 360 0)" : undefined}>
        {j.other && <path d={j.other} {...line} stroke="var(--deep)" />}
        <path d={j.route} {...line} stroke="var(--mark)" />
        <path d={HEAD} {...line} transform={`translate(${x} ${y}) rotate(${angle})`} stroke="var(--mark)" />
      </g>
    </svg>
  );
}

export type FaceMood = AssistantMood | "sleepy";
const draw = (layer: Layer) => layer.map(([colour, d]) => <path key={colour} fill={colour} d={d} />);

/** The assistant: a pixel sprite whose eyes, mouth and floating arrow carry the mood. */
export function NovaFace({ mood, size, bust }: { mood: FaceMood; size: number; bust?: boolean }) {
  const eyes = mood === "happy" ? SPRITE.eyesHappy : mood === "sleepy" ? SPRITE.eyesClosed : SPRITE.eyesOpen;
  return (
    <svg className={`nova-face mood-${mood}${bust ? " bust" : ""}`} viewBox={bust ? "7 17 50 46" : "0 0 64 64"} width={size} height={size} shapeRendering="crispEdges" aria-hidden>
      {!bust && <g className="nova-arrow">{draw(SPRITE.arrow)}</g>}
      <g className="nova-body">
        {draw(SPRITE.body)}
        <g className="nova-eyes">{draw(eyes)}</g>
        {eyes === SPRITE.eyesOpen && <g className="nova-lids">{draw(SPRITE.eyesClosed)}</g>}
        {mood === "warning" && draw(SPRITE.brows)}
        {mood === "speaking" ? <><g className="nova-talk-a">{draw(SPRITE.mouthOpen)}</g><g className="nova-talk-b">{draw(SPRITE.mouthSmile)}</g></>
          : draw(mood === "warning" || mood === "listening" ? SPRITE.mouthSmall : SPRITE.mouthSmile)}
      </g>
      {mood === "sleepy" && !bust && <g className="nova-zed">{draw(SPRITE.zed)}</g>}
    </svg>
  );
}

/** One flat poster per demo track. */
export function Cover({ index }: { index: number }) {
  const svg = { className: "cover", viewBox: "0 0 300 440", preserveAspectRatio: "xMidYMid slice", "aria-hidden": true } as const;
  if (index === 1) {
    return (
      <svg {...svg}>
        <rect width={300} height={440} fill="#f4a63c" />
        <circle cx={150} cy={214} r={74} fill="#fbe6b0" />
        <path d="M0 220H300V440H0Z" fill="#1c6a78" />
        <path d="M96 246H204M112 272H188M126 298H174" stroke="#fbe6b0" strokeWidth={9} strokeLinecap="round" />
        <path d="M0 356Q70 326 150 356T300 350V440H0Z" fill="#124955" />
        <path d="M262 440Q250 300 214 214" stroke="#0b2d35" strokeWidth={13} fill="none" />
        <path d="M214 214Q168 182 128 214 172 204 214 214ZM214 214Q184 156 134 152 188 178 214 214ZM214 214Q226 152 276 142 236 172 214 214ZM214 214Q266 188 300 220 256 204 214 214Z" fill="#0b2d35" />
      </svg>
    );
  }
  if (index === 2) {
    return (
      <svg {...svg}>
        <rect width={300} height={440} fill="#cfe3dc" />
        <circle cx={224} cy={104} r={36} fill="#d9482b" />
        <path d="M0 214Q80 128 160 198T300 172V440H0Z" fill="#6fa08a" />
        <path d="M0 264Q100 198 190 250T300 240V440H0Z" fill="#2f6b55" />
        <path d="M142 252H160L250 440H40Z" fill="#23282a" />
        <path d="M150 268V286M149 306V332M147 356V394" stroke="#ffcf33" strokeWidth={7} />
      </svg>
    );
  }
  return (
    <svg {...svg}>
      <rect width={300} height={440} fill="#27305c" />
      <circle cx={204} cy={112} r={46} fill="#f3e3bd" />
      <circle cx={184} cy={100} r={42} fill="#27305c" />
      <path d="M0 250 72 176 138 240 204 190 300 262V440H0Z" fill="#1b2246" />
      <path d="M0 270H300V440H0Z" fill="#111632" />
      <path d="M144 270H156L276 440H24Z" fill="#323c70" />
      <path d="M150 284V298M150 316V338M150 362V400" stroke="#f3e3bd" strokeWidth={7} />
    </svg>
  );
}
