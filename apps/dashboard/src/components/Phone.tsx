import { useMemo, useState } from "react";
import Icon from "./Icons";

/** What the phone's own apps are doing, as the launcher (deploy/pi) hands it over. */
export interface PhoneApps {
  nav: { title: string; text: string; sub: string } | null;
  /** Where the phone is, only while Google Maps gives directions. Phone app 0.6.0 and newer. */
  where?: { lat: number; lng: number } | null;
  /** Google Maps' own arrow: 48 x 48, one bit per dot. */
  icon: string;
  media: { app: string; title: string; artist: string; playing: boolean; at: number; volume: number | null; pos: number | null; dur: number | null } | null;
  /** Music apps on the phone, open or closed, the last one used first. Phone app 0.5.0 and newer. */
  players?: string[];
  messages: PhoneMessage[];
  call: { id: string; from: string; actions: string[] } | null;
  results: { id: number | null; ok: boolean; why: string; text?: string }[];
}
export interface PhoneMessage { id: string; app: string; from: string; text: string; reply: boolean; at: number }

const QUICK_REPLIES = ["I'm driving. I'll call you back soon.", "On my way", "OK"];

export function MapsArrow({ icon }: { icon: string }) {
  const path = useMemo(() => {
    let bits: string;
    try { bits = atob(icon); } catch { return ""; }
    let d = "";
    for (let y = 0; y < 48; y++) {
      for (let x = 0, from = -1; x <= 48; x++) {
        const on = x < 48 && (bits.charCodeAt(y * 6 + (x >> 3)) >> (7 - (x & 7))) & 1;
        if (on && from < 0) from = x;
        if (!on && from >= 0) { d += `M${from} ${y}h${x - from}v1h${from - x}z`; from = -1; }
      }
    }
    return d;
  }, [icon]);
  return <svg className="turn-sign" viewBox="0 0 48 48" aria-hidden><path d={path} fill="var(--mark)" /></svg>;
}

export function MessageBanner({ message, onReply, onClose }: { message: PhoneMessage; onReply: (text: string) => void; onClose: () => void }) {
  const [replying, setReplying] = useState(false);
  return (
    <div className="banner" role="status">
      <div className="banner-text">
        <strong>{message.from || message.app}</strong><small>{message.app}</small>
        <p>{message.text}</p>
      </div>
      {replying ? (
        <div className="banner-replies">{QUICK_REPLIES.map((t) => <button key={t} onClick={() => onReply(t)}>{t}</button>)}</div>
      ) : (
        <div className="banner-buttons">
          {message.reply && <button className="main" onClick={() => setReplying(true)}>Reply</button>}
          <button onClick={onClose}>Close</button>
        </div>
      )}
    </div>
  );
}

export function CallBanner({ call, onChoice }: { call: NonNullable<PhoneApps["call"]>; onChoice: (index: number) => void }) {
  return (
    <div className="banner call" role="alert">
      <Icon name="phone" size={34} />
      <div className="banner-text"><strong>{call.from || "Phone call"}</strong><p>Phone call</p></div>
      <div className="banner-buttons">
        {call.actions.map((a, i) => <button key={a + i} className={/answer|accept/i.test(a) ? "main" : ""} onClick={() => onChoice(i)}>{a}</button>)}
      </div>
    </div>
  );
}
