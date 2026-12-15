"""Vercel function: the wishes wall. GET returns the counts, POST adds a wish or emoji taps."""
import os, sys
from http.server import BaseHTTPRequestHandler
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _core as core


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if not core.store_ready():
            return core.reply(self, 503, {"error": "no store"})
        try:
            # Vercel answers everyone from one copy for 2 s, so a full room stays within the store's quota
            core.reply(self, 200, core.read_wall(), "public, max-age=0, s-maxage=2")
        except OSError as err:
            print("wall read failed:", type(err).__name__)
            core.reply(self, 502, {"error": "store"})

    def do_POST(self):
        if not core.store_ready():
            return core.reply(self, 503, {"error": "no store"})
        try:
            p = core.read_json(self)
            text, emoji, taps = core.parse_reaction(p)
        except (ValueError, TypeError, AttributeError):
            return core.reply(self, 400, {"error": "bad json"})
        if not text and not emoji:
            return core.reply(self, 400, {"error": "empty"})
        try:
            if text and core.too_fast("wish", core.client_ip(self), p.get("cid"), 3, 600):
                return core.reply(self, 429, {"error": "too fast"})
            core.add_reaction(text, emoji, taps)
            core.reply(self, 201, core.read_wall())
        except OSError as err:
            print("wish failed:", type(err).__name__)
            core.reply(self, 502, {"error": "store"})
