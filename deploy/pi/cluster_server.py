#!/usr/bin/env python3
"""Serves the dashboard to the Pi's own browser and links it to the phone app.

Works on Python 3.7 (Raspberry Pi OS Buster), standard library only.
  127.0.0.1:8765  dashboard files, exit button, Bluetooth hand-over, internet assistant, phone apps (this Pi only)
The phone is reached over Bluetooth, see cluster_ble.py.
Fuel and battery come from an Arduino Uno on USB, see cluster_inputs.py.
"""
import collections
import functools
import hmac
import json
import os
import re
import secrets
import subprocess
import threading
import time
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from cluster_inputs import Inputs

HERE = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get("CLUSTER_PORT", "8765"))
MAX_BODY = 16 * 1024
COMMANDS = ("infotainment", "navigation")

lock = threading.Lock()
state = {"data": None, "at": 0.0}
commands = collections.deque(maxlen=20)
failures = collections.deque(maxlen=10)
NO_BLUETOOTH = {"bluetooth": False, "phone": False, "sound": {"state": "none", "name": ""}}
bluetooth = None
inputs = Inputs()


def pairing_code():
    path = os.path.join(HERE, "phone-code")
    try:
        with open(path) as f:
            code = f.read().strip()
        if len(code) == 6 and code.isdigit():
            return code
    except OSError:
        pass
    code = "%06d" % secrets.randbelow(1000000)
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as f:
        f.write(code)
    return code


CODE = pairing_code()


def words(value, limit):
    return " ".join(str(value).split())[:limit] if isinstance(value, (str, int)) else ""


def number(value, low, high):
    good = isinstance(value, (int, float)) and not isinstance(value, bool) and value == value
    return int(min(high, max(low, value))) if good else None


class Phone:
    """What the phone's own apps are doing, and what the car asks the phone to do.

    Everything from the phone is only text to show. It is cut to size here and never run.
    """

    ACTIONS = ("play", "pause", "next", "previous", "volume", "search", "reply", "call", "navigate", "open", "chat", "dial",
               "listen", "hush", "say")

    def __init__(self):
        self.lock = threading.Lock()
        self.next_id = 0
        self.wake = lambda: None
        self.clear()

    def clear(self):
        with self.lock:
            self.data = {"nav": None, "where": None, "icon": "", "media": None, "call": None, "players": []}
            self.messages, self.results = [], collections.deque(maxlen=10)
            self.waiting = collections.deque(maxlen=10)

    def update(self, body):
        """One packet from the phone app. False if it is not one we know."""
        kind = next((k for k in ("nav", "where", "icon", "media", "players", "message", "gone", "call", "done") if k in body), None)
        value = body.get(kind)
        if kind is None or (kind not in ("icon", "gone") and value is not None and not isinstance(value, dict)):
            return False
        with self.lock:
            if kind == "nav":
                self.data["nav"] = value and {k: words(value.get(k), 160) for k in ("title", "text", "sub")}
                if not value:
                    self.data["where"] = None
            elif kind == "where":
                lat, lng = (value or {}).get("lat"), (value or {}).get("lng")
                if number(lat, -90, 90) is not None and number(lng, -180, 180) is not None and abs(lat) <= 90 and abs(lng) <= 180:
                    # Four decimals is about 11 metres, enough to draw a route from.
                    self.data["where"] = {"lat": round(lat, 4), "lng": round(lng, 4)}
            elif kind == "icon":
                self.data["icon"] = value if isinstance(value, str) and re.fullmatch(r"[A-Za-z0-9+/=]{384}", value) else ""
            elif kind == "media":
                self.data["media"] = value and {
                    "app": words(value.get("app"), 40), "title": words(value.get("title"), 90), "artist": words(value.get("artist"), 70),
                    "playing": value.get("playing") is True, "at": time.time(), "volume": number(value.get("vol"), 0, 100),
                    "pos": number(value.get("pos"), 0, 86400), "dur": number(value.get("dur"), 0, 86400)}
            elif kind == "players":
                names = value.get("names") if value else []
                self.data["players"] = [n for n in (words(x, 40) for x in names[:6]) if n] if isinstance(names, list) else []
            elif kind == "call":
                actions = value.get("actions") if value else []
                self.data["call"] = value and {
                    "id": words(value.get("id"), 12), "from": words(value.get("from"), 60),
                    "actions": [words(a, 20) for a in actions[:3]] if isinstance(actions, list) else []}
            elif kind == "message" and value:
                message = {"id": words(value.get("id"), 12), "app": words(value.get("app"), 40), "from": words(value.get("from"), 60),
                           "text": words(value.get("text"), 220), "reply": value.get("reply") is True, "at": time.time()}
                self.messages = ([m for m in self.messages if m["id"] != message["id"]] + [message])[-6:]
            elif kind == "gone":
                self.messages = [m for m in self.messages if m["id"] != str(value)]
            elif kind == "done" and value:
                self.results.append({"id": number(value.get("id"), 0, 10 ** 9), "ok": value.get("ok") is True, "why": words(value.get("why"), 120),
                                     "text": words(value.get("text"), 300)})
        return True

    def ask(self, body):
        """Queues one action for the phone and returns its id, or None if it is not allowed."""
        if body.get("do") not in self.ACTIONS:
            return None
        action = {"do": body["do"]}
        for key, limit in (("to", 12), ("text", 400), ("place", 120), ("app", 40), ("query", 80), ("kind", 10), ("name", 60)):
            if body.get(key):
                action[key] = words(body[key], limit)
        for key in ("level", "choice"):
            if number(body.get(key), 0, 100) is not None:
                action[key] = number(body[key], 0, 100)
        with self.lock:
            self.next_id += 1
            action["id"] = self.next_id
            self.waiting.append((time.monotonic(), action))
        self.wake()
        return action["id"]

    def take(self):
        """The next action for the phone. Old ones are dropped: a late reply or skip would surprise people."""
        with self.lock:
            while self.waiting:
                at, action = self.waiting.popleft()
                if time.monotonic() - at < 15:
                    return action
        return {}

    def view(self):
        with self.lock:
            return {**self.data, "messages": list(self.messages), "results": list(self.results)}


phone = Phone()


def assistant_settings():
    """Reads assistant.env each time, so a new key works without a restart."""
    found = {}
    try:
        with open(os.path.join(HERE, "assistant.env")) as f:
            for line in f:
                name, mark, value = line.strip().partition("=")
                if mark and not name.startswith("#"):
                    found[name.strip()] = value.strip().strip("\"'")
    except OSError:
        pass
    return found


def ask_assistant(messages, tools, again=True):
    """Sends the chat to Groq. The key stays in this process and is never sent to the page."""
    settings = assistant_settings()
    key = settings.get("GROQ_API_KEY")
    if not key:
        return {"error": "key"}
    chat = {"model": settings.get("GROQ_MODEL") or "openai/gpt-oss-120b",
            "messages": messages, "max_tokens": 350, "temperature": 0.4}
    if tools:
        chat["tools"] = tools
    if "gpt-oss" in chat["model"]:
        chat["reasoning_effort"] = "low"
    request = urllib.request.Request(
        "https://api.groq.com/openai/v1/chat/completions",
        data=json.dumps(chat).encode(),
        headers={"Content-Type": "application/json", "Authorization": "Bearer " + key, "User-Agent": "car-display/1.0"})
    try:
        with urllib.request.urlopen(request, timeout=20) as reply:
            answer = json.loads(reply.read().decode("utf-8"))["choices"][0]["message"]
        text = (answer.get("content") or "").strip()[:1200]
        # The page checks each call against its own fixed list before doing anything.
        calls = [{"name": c["function"]["name"], "args": json.loads(c["function"]["arguments"] or "{}")}
                 for c in (answer.get("tool_calls") or [])[:3]]
        return {"text": text, "calls": calls} if text or calls else {"error": "failed"}
    except urllib.error.HTTPError as e:
        wait = number(e.headers.get("Retry-After"), 0, 3600)
        if e.code == 429 and again and wait is not None and wait <= 8:
            time.sleep(wait + 0.5)  # the free plan allows only so much a minute
            return ask_assistant(messages, tools, again=False)
        print("assistant: error", e.code, flush=True)
        return {"error": {401: "key", 429: "busy"}.get(e.code, "failed")}
    except OSError as e:
        print("assistant: not reachable:", e, flush=True)
        return {"error": "offline"}
    except (ValueError, KeyError, IndexError, TypeError):
        return {"error": "failed"}


def valid_chat(messages):
    return (isinstance(messages, list) and 0 < len(messages) <= 12 and all(
        isinstance(m, dict) and set(m) == {"role", "content"} and m["role"] in ("system", "user", "assistant")
        and isinstance(m["content"], str) for m in messages))


class JsonMixin:
    timeout = 10

    def _json(self, code, body):
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _body(self):
        """The JSON object sent with the request, or None if it is not one."""
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= MAX_BODY:
                return None
            body = json.loads(self.rfile.read(size).decode("utf-8"))
            return body if isinstance(body, dict) else None
        except ValueError:
            return None

    def log_message(self, *args):
        pass


class Dashboard(JsonMixin, SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".woff2": "font/woff2"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def _local(self):
        return self.headers.get("Host") in ("127.0.0.1:%d" % PORT, "localhost:%d" % PORT)

    def do_GET(self):
        if self.path == "/__cluster/status":
            if not self._local():
                return self._json(403, {"error": "forbidden"})
            return self._json(200, {"kiosk": True, "phoneCode": CODE, "assistant": bool(assistant_settings().get("GROQ_API_KEY"))})
        return super().do_GET()

    def do_POST(self):
        # Other web pages cannot send this header without a preflight, which is never granted.
        if not self._local() or self.headers.get("X-Cluster") != "1":
            return self._json(403, {"error": "forbidden"})
        if self.path == "/__cluster/exit":
            self._json(200, {"ok": True})
            subprocess.Popen([os.path.join(HERE, "cluster"), "stop"], start_new_session=True)
            return None
        if self.path == "/__cluster/sync":
            body = self._body()
            if body is None:
                return self._json(400, {"error": "bad request"})
            with lock:
                state["data"], state["at"] = body, time.monotonic()
                waiting = list(commands)
                commands.clear()
            now = bluetooth.status() if bluetooth else NO_BLUETOOTH
            return self._json(200, {"commands": waiting, "inputs": inputs.view(), **now, "apps": phone.view() if now["phone"] else None})
        if self.path == "/__cluster/sound":
            want = (self._body() or {}).get("do")
            if want not in ("pair", "stop", "forget", "car", "phone"):
                return self._json(400, {"error": "bad request"})
            if not (bluetooth and bluetooth.status()["bluetooth"]):
                return self._json(200, {"error": "bluetooth"})
            if want == "forget":
                bluetooth.forget_sound()
            elif want in ("car", "phone"):
                bluetooth.switch_sound(want == "car")
            else:
                bluetooth.pair_sound(want == "pair")
            return self._json(200, {"ok": True})
        if self.path == "/__cluster/ask":
            body = self._body()
            if body is None or not valid_chat(body.get("messages")):
                return self._json(400, {"error": "bad request"})
            tools = body.get("tools")
            return self._json(200, ask_assistant(body["messages"], tools if isinstance(tools, list) else None))
        if self.path == "/__cluster/phone":
            body = self._body()
            if not (bluetooth and bluetooth.status()["phone"]):
                return self._json(200, {"error": "phone"})
            asked = phone.ask(body) if body else None
            return self._json(200, {"id": asked}) if asked else self._json(400, {"error": "bad request"})
        return self._json(404, {"error": "not found"})


class Link:
    """What the Bluetooth side may see and do."""

    def state(self):
        with lock:
            return state["data"] if time.monotonic() - state["at"] < 6 else None

    phone = phone

    def command(self, body):
        if body.get("type") == "phone":
            return phone.update(body)
        if body.get("type") not in COMMANDS:
            return False
        with lock:
            commands.append(body)
        return True

    def check(self, code):
        now = time.monotonic()
        with lock:
            # Ten wrong codes within a minute locks every phone out until the minute passes.
            if len(failures) == failures.maxlen and now - failures[0] < 60:
                return "locked"
            if hmac.compare_digest(code.encode("utf-8", "replace"), CODE.encode()):
                return "ok"
            failures.append(now)
            return "wrong"


if __name__ == "__main__":
    inputs.start()
    try:
        import cluster_ble
        bluetooth = cluster_ble.Bluetooth(Link())
        bluetooth.start()
    except ImportError as e:
        print("bluetooth: not available:", e, flush=True)
    handler = functools.partial(Dashboard, directory=os.path.join(HERE, "app"))
    ThreadingHTTPServer(("127.0.0.1", PORT), handler).serve_forever()
