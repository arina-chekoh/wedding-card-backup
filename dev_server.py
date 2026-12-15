"""Local dev server: serves the site and a tiny reactions API.

    python3 dev_server.py            # http://localhost:5173

GET  /api/reactions  -> {"wishes": {"text": count, ...}, "emojis": {"🤍": count, ...}, "total": wishes sent}
POST /api/reactions  <- {"text": "บาร็อกัลลอฮ์", "emoji": "🤍", "n": 1, "cid": "device id"}
                        (text or emoji may be empty, not both; n = number of emoji taps)

POST /api/letters    <- {"text": "long letter", "name": "sender", "cid": "device id"}
                     -> {"emailed": true|false}   private: emailed to the bride, never listed

Letters are saved to data/letters.json first, then emailed using the settings in .env
(see .env.example). Without those settings they are only saved.

Reactions are kept in data/reactions.json (git-ignored). This is for local testing only;
the deployed site uses api/*.py with a hosted store instead.
"""
import json, smtplib, sys, threading, time
from collections import Counter
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "api"))
from _core import clean, clean_letter, email_letter, parse_reaction, tally

DATA = ROOT / "data" / "reactions.json"
LETTERS = ROOT / "data" / "letters.json"
LOCK = threading.Lock()
LAST_POST = {}  # (ip, device id) -> time; guests at the venue share one wifi IP


def load(path=DATA):
    try:
        return json.loads(path.read_text("utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return []


def save(path, items):
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(items, ensure_ascii=False, indent=1), "utf-8")


def settings():
    """Read .env on every use, so filling it in needs no restart."""
    try:
        lines = (ROOT / ".env").read_text("utf-8").splitlines()
    except FileNotFoundError:
        return {}
    pairs = (l.split("=", 1) for l in lines if "=" in l and not l.lstrip().startswith("#"))
    return {k.strip(): v.strip().strip("\"'") for k, v in pairs}


def summary(items):
    wishes, shown = Counter(), {}
    for it in items:
        t = it.get("text")
        if t:
            key = t.casefold()
            wishes[key] += 1
            shown.setdefault(key, t)  # keep first spelling for display
    emojis = Counter()
    for it in items:
        if it.get("emoji"):
            emojis[it["emoji"]] += it.get("n", 1)
    return tally(wishes, shown, emojis)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")  # always show the latest edit
        super().end_headers()

    def send_json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.split("?")[0] == "/api/reactions":
            with LOCK:
                return self.send_json(200, summary(load()))
        if self.path.split("?")[0] == "/api/letters":
            return self.send_json(200, {"ready": True})
        return super().do_GET()

    def send_head(self):
        # Never serve stored wishes, letters, settings or source files
        rel = Path(self.translate_path(self.path)).resolve().relative_to(ROOT)
        if rel.parts and (rel.parts[0] == "data" or rel.suffix == ".py" or any(x.startswith(".") for x in rel.parts)):
            return self.send_error(404)
        return super().send_head()

    def do_POST(self):
        route = self.path.split("?")[0]
        if route not in ("/api/reactions", "/api/letters"):
            return self.send_error(404)
        ip = self.client_address[0]
        try:
            n = int(self.headers.get("Content-Length", 0))
            payload = json.loads(self.rfile.read(min(n, 32768)) or b"{}")
            text, emoji, taps = parse_reaction(payload)
        except (ValueError, TypeError, AttributeError):
            return self.send_json(400, {"error": "bad json"})
        if route == "/api/letters":
            return self.post_letter(payload, ip)
        if not text and not emoji:
            return self.send_json(400, {"error": "empty"})
        with LOCK:
            if text:  # emoji taps are meant to be rapid, written wishes are not
                who = (ip, str(payload.get("cid") or "")[:40])
                if time.time() - LAST_POST.get(who, 0) < 3:
                    return self.send_json(429, {"error": "too fast"})
                LAST_POST[who] = time.time()
            items = load()
            items.append({"text": text, "emoji": emoji, "n": taps, "at": int(time.time())})
            save(DATA, items)
            return self.send_json(201, summary(items))

    def post_letter(self, payload, ip):
        text, name = clean_letter(payload.get("text")), clean(payload.get("name")) or "แขกไม่ระบุชื่อ"
        if not text:
            return self.send_json(400, {"error": "empty"})
        who = ("letter", ip, str(payload.get("cid") or "")[:40])
        with LOCK:
            if time.time() - LAST_POST.get(who, 0) < 10:
                return self.send_json(429, {"error": "too fast"})
            LAST_POST[who] = time.time()
            letter = {"name": name, "text": text, "at": int(time.time()), "emailed": False}
            items = load(LETTERS) + [letter]
            save(LETTERS, items)  # kept even if the email fails
        try:
            sent = email_letter(settings(), text, name)
        except (OSError, smtplib.SMTPException, ValueError) as err:
            print("Letter saved, but email failed:", type(err).__name__, err, flush=True)
            sent = False
        if sent:
            with LOCK:
                items = load(LETTERS)
                for it in items:
                    if it == letter:
                        it["emailed"] = True
                save(LETTERS, items)
        return self.send_json(201, {"emailed": sent})


if __name__ == "__main__":
    print("Serving on http://localhost:5173")
    ThreadingHTTPServer(("127.0.0.1", 5173), Handler).serve_forever()
