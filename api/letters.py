"""Vercel function: private letters, emailed to the bride. GET only says whether sending works."""
import json, os, smtplib, sys, time
from http.server import BaseHTTPRequestHandler
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _core as core


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        core.reply(self, 200, {"ready": core.email_ready(os.environ)})

    def do_POST(self):
        if not core.email_ready(os.environ):
            return core.reply(self, 503, {"error": "not set up"})
        try:
            p = core.read_json(self)
        except ValueError:
            return core.reply(self, 400, {"error": "bad json"})
        text, name = core.clean_letter(p.get("text")), core.clean(p.get("name")) or "แขกไม่ระบุชื่อ"
        if not text:
            return core.reply(self, 400, {"error": "empty"})
        saved = core.store_ready()  # with a store, letters are kept even if the email fails
        if saved:
            try:
                if core.too_fast("letter", core.client_ip(self), p.get("cid"), 10, 60):
                    return core.reply(self, 429, {"error": "too fast"})
                core.redis(["RPUSH", "letters", json.dumps({"name": name, "text": text, "at": int(time.time())}, ensure_ascii=False)])
            except OSError as err:
                print("letter not saved:", type(err).__name__)
                saved = False
        try:
            sent = core.email_letter(os.environ, text, name)
        except (OSError, smtplib.SMTPException, ValueError) as err:
            print("email failed, saved:", saved, type(err).__name__)
            sent = False
        if not sent and not saved:
            return core.reply(self, 502, {"error": "not sent"})  # the page keeps the draft
        core.reply(self, 201, {"emailed": sent})
