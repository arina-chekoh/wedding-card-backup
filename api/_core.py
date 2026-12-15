"""Rules shared by the Vercel functions (reactions.py, letters.py) and dev_server.py."""
import hashlib, html, json, os, re, smtplib, time, unicodedata, urllib.request
from collections import Counter
from email.message import EmailMessage

EMOJIS = ["🤍", "🤲", "🌸", "🎉", "✨"]  # always shown; guests can add any other emoji
_PIC = "[\u203c\u2049\u2190-\u21ff\u2300-\u23ff\u2600-\u27bf\u2b00-\u2bff\U0001F000-\U0001F1E5\U0001F200-\U0001F3FA\U0001F400-\U0001FAFF]"
_ONE = _PIC + "[\ufe0f\U0001F3FB-\U0001F3FF]?"
ONE_EMOJI = re.compile(f"[\U0001F1E6-\U0001F1FF]{{2}}|{_ONE}(?:\u200d{_ONE}){{0,5}}")
BLOCKED = ("🖕",)
MAX_CUSTOM = 25  # most-used guest emoji shown on the wall
MAX_LEN = 40
MAX_LETTER = 2000
MAX_TAPS = 20
MAX_BODY = 32768


def clean(text):
    text = unicodedata.normalize("NFC", str(text or ""))
    text = re.sub(r"[\x00-\x1f\x7f<>]", "", text)
    return re.sub(r"\s+", " ", text).strip()[:MAX_LEN]


def clean_letter(text):
    text = unicodedata.normalize("NFC", str(text or "")).replace("\r\n", "\n")
    return re.sub(r"[\x00-\x09\x0b-\x1f\x7f]", "", text).strip()[:MAX_LETTER]


def email_ready(cfg):
    return all(cfg.get(k) for k in ("BRIDE_EMAIL", "SMTP_USER", "SMTP_PASSWORD"))


def email_letter(cfg, text, name):
    """True if sent, False if email is not set up. Raises if the mail server refuses."""
    if not email_ready(cfg):
        return False
    to, user = cfg["BRIDE_EMAIL"].strip(), cfg["SMTP_USER"].strip()
    m = EmailMessage()
    m["Subject"] = f"💌 คำอวยพรจาก {name}"
    m["From"], m["To"] = user, to
    m.set_content(f"{text}\n\n— {name}\n\nส่งจากการ์ดแต่งงาน Nadiyah & Ildaris")
    body = html.escape(text).replace("\n", "<br>")
    m.add_alternative(f"""<div style="background:#f6efe7;padding:32px 16px;font-family:Georgia,serif;color:#4a3328">
<div style="max-width:520px;margin:auto;background:#fffdf8;border-radius:16px;padding:32px">
<p style="margin:0 0 20px;color:#a65c66;font-size:20px">Nadiyah &amp; Ildaris</p>
<p style="font-size:17px;line-height:1.8;margin:0 0 24px">{body}</p>
<p style="margin:0;text-align:right">— {html.escape(name)}</p></div></div>""", subtype="html")
    with smtplib.SMTP_SSL(cfg.get("SMTP_HOST", "smtp.gmail.com"), int(cfg.get("SMTP_PORT", 465)), timeout=15) as srv:
        srv.login(user, cfg["SMTP_PASSWORD"].replace(" ", ""))
        srv.send_message(m)
    return True


def valid_emoji(e):
    return isinstance(e, str) and bool(ONE_EMOJI.fullmatch(e)) and not e.startswith(BLOCKED)


def tally(wishes, shown, emojis):
    """wishes: casefolded text -> count; shown: casefolded text -> first spelling."""
    custom = [e for e, _ in emojis.most_common() if e not in EMOJIS][:MAX_CUSTOM]
    return {
        "wishes": {shown.get(k, k): n for k, n in wishes.most_common(150)},
        "emojis": {e: emojis.get(e, 0) for e in EMOJIS + custom},
        "total": sum(wishes.values()),
    }


def parse_reaction(p):
    """-> (text, emoji, taps); raises ValueError/TypeError/AttributeError on a bad payload."""
    taps = max(1, min(int(p.get("n") or 1), MAX_TAPS))
    return clean(p.get("text")), p.get("emoji") if valid_emoji(p.get("emoji")) else None, taps


# ---------- Hosted store (Upstash Redis over HTTPS), used on Vercel ----------
def _redis():
    env = os.environ
    return (env.get("KV_REST_API_URL") or env.get("UPSTASH_REDIS_REST_URL"),
            env.get("KV_REST_API_TOKEN") or env.get("UPSTASH_REDIS_REST_TOKEN"))


def store_ready():
    return all(_redis())


def redis(*commands):
    url, token = _redis()
    req = urllib.request.Request(url.rstrip("/") + "/pipeline", json.dumps(commands).encode(),
                                 {"Authorization": "Bearer " + token, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=8) as r:
        out = json.load(r)
    for o in out:
        if "error" in o:
            raise OSError(o["error"])
    return [o.get("result") for o in out]


def too_fast(kind, ip, cid, seconds, per_hour):
    """One send per device every few seconds, plus an hourly cap per address (venue guests share one)."""
    who = hashlib.sha256(f"{ip}|{str(cid or '')[:40]}".encode()).hexdigest()[:24]
    addr = hashlib.sha256(ip.encode()).hexdigest()[:24]
    hour = f"cap:{kind}:{addr}:{int(time.time() // 3600)}"
    ok, count, _ = redis(["SET", f"gap:{kind}:{who}", "1", "NX", "EX", seconds], ["INCR", hour], ["EXPIRE", hour, 3700])
    return ok is None or count > per_hour


def read_wall():
    w, s, e = redis(["HGETALL", "wishes"], ["HGETALL", "wishes:shown"], ["HGETALL", "emojis"])
    pairs = lambda flat: dict(zip(flat[::2], flat[1::2])) if isinstance(flat, list) else dict(flat or {})
    count = lambda flat: Counter({k: int(n) for k, n in pairs(flat).items()})
    return tally(count(w), pairs(s), count(e))


def add_reaction(text, emoji, taps):
    cmds = [["RPUSH", "log", json.dumps({"text": text, "emoji": emoji, "n": taps, "at": int(time.time())}, ensure_ascii=False)]]
    if text:
        cmds += [["HINCRBY", "wishes", text.casefold(), 1], ["HSETNX", "wishes:shown", text.casefold(), text]]
    if emoji:
        cmds += [["HINCRBY", "emojis", emoji, taps]]
    redis(*cmds)


# ---------- Small HTTP helpers for the Vercel handlers ----------
def reply(h, code, obj, cache="no-store"):
    body = json.dumps(obj, ensure_ascii=False).encode()
    h.send_response(code)
    h.send_header("Content-Type", "application/json; charset=utf-8")
    h.send_header("Cache-Control", cache)
    h.send_header("Content-Length", str(len(body)))
    h.end_headers()
    h.wfile.write(body)


def read_json(h):
    n = int(h.headers.get("Content-Length") or 0)
    if n > MAX_BODY:
        raise ValueError("too large")
    p = json.loads(h.rfile.read(n) or b"{}")
    if not isinstance(p, dict):
        raise ValueError("not an object")
    return p


def client_ip(h):
    return (h.headers.get("x-real-ip") or h.headers.get("x-forwarded-for") or "?").split(",")[0].strip()
