import { useEffect, useRef, useState, type PointerEvent } from "react";
import Icon from "./Icons";

const LETTERS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
const SYMBOLS = ["1234567890", "@#&-+()/:", "'\"!?_=%"];
const isText = (el: EventTarget | null): el is HTMLInputElement =>
  el instanceof HTMLInputElement && ["text", "search", "url"].includes(el.type);
const wantsCapital = (el: HTMLInputElement) =>
  el.autocapitalize !== "none" && /(^|[.!?]\s)$/.test(el.value.slice(0, el.selectionStart ?? undefined));

/** Opens by itself when a text box is tapped. It covers the box, so the typed text is shown on top. */
export function Keyboard() {
  const [box, setBox] = useState<HTMLInputElement | null>(null);
  const [text, setText] = useState("");
  const [shift, setShift] = useState(false);
  const [symbols, setSymbols] = useState(false);
  const repeat = useRef(0);
  const line = useRef<HTMLSpanElement>(null);

  const stopRepeat = () => window.clearTimeout(repeat.current);

  useEffect(() => {
    const open = (e: FocusEvent) => {
      const el = e.target;
      if (!isText(el)) return setBox(null);
      el.setSelectionRange(el.value.length, el.value.length);
      setBox(el);
      setText(el.value);
      setSymbols(false);
      setShift(wantsCapital(el));
    };
    const close = () => { stopRepeat(); setBox(null); };
    const typed = (e: Event) => {
      if (!isText(e.target)) return;
      setText(e.target.value);
      setShift(wantsCapital(e.target));
    };
    document.addEventListener("focusin", open);
    document.addEventListener("focusout", close);
    document.addEventListener("input", typed);
    return () => {
      stopRepeat();
      document.removeEventListener("focusin", open);
      document.removeEventListener("focusout", close);
      document.removeEventListener("input", typed);
    };
  }, []);

  useEffect(() => { if (line.current) line.current.scrollLeft = line.current.scrollWidth; }, [text, box]);

  if (!box) return null;

  const erase = (wait: number) => {
    document.execCommand("delete");
    repeat.current = window.setTimeout(() => erase(80), wait);
  };
  const press = (key: string) => {
    if (key === "shift") setShift((s) => !s);
    else if (key === "symbols") setSymbols((s) => !s);
    else if (key === "erase") erase(450);
    else if (key === "hide") box.blur();
    else if (key === "enter") {
      box.form?.requestSubmit();
      box.blur();
    } else document.execCommand("insertText", false, key);
  };
  // Acting on touch-down feels quicker, and keeps the text box focused.
  const down = (e: PointerEvent) => {
    e.preventDefault();
    stopRepeat();
    const key = (e.target as Element).closest<HTMLElement>("[data-key]")?.dataset.key;
    if (key) press(key);
  };
  const key = (k: string) => {
    const shown = shift && !symbols ? k.toUpperCase() : k;
    return <button key={k} type="button" tabIndex={-1} data-key={shown}>{shown}</button>;
  };
  const rows = symbols ? SYMBOLS : LETTERS;

  return (
    <div
      className="keyboard" role="group" aria-label="Keyboard"
      onPointerDown={down} onPointerUp={stopRepeat} onPointerCancel={stopRepeat} onPointerLeave={stopRepeat}
      onMouseDown={(e) => e.preventDefault()} onContextMenu={(e) => e.preventDefault()}
    >
      <div className="typed">
        <span ref={line}>{text ? <>{text}<i /></> : <><i /><em>{box.placeholder}</em></>}</span>
        <button type="button" tabIndex={-1} data-key="hide">Hide</button>
      </div>
      <div className="keys">{[...rows[0]].map(key)}</div>
      <div className="keys">{[...rows[1]].map(key)}</div>
      <div className="keys">
        <button type="button" tabIndex={-1} className={`wide ${shift && !symbols ? "on" : ""}`} data-key="shift" aria-label="Capital letters" disabled={symbols}><Icon name="shift" size={26} /></button>
        {[...rows[2]].map(key)}
        <button type="button" tabIndex={-1} className="wide" data-key="erase" aria-label="Delete"><Icon name="erase" size={28} /></button>
      </div>
      <div className="keys">
        <button type="button" tabIndex={-1} className="wide" data-key="symbols">{symbols ? "abc" : "123"}</button>
        {key(",")}
        <button type="button" tabIndex={-1} className="space" data-key=" " aria-label="Space">space</button>
        {key(".")}
        <button type="button" tabIndex={-1} className="enter" data-key="enter">{box.dataset.enter ?? "Done"}</button>
      </div>
    </div>
  );
}
