# Nadiyah & Ildaris — Wedding Card

A simple, elegant one-page wedding invitation (งานวะลีมะฮฺ, 9 January 2027).

- **Envelope open animation**: tap the wax seal → the flap opens → the card slides out and settles in the center, with falling petals
- **Details on scroll**: date and live countdown, families, venue with QR and Google Maps, theme colours
- **Add to calendar** (.ics), mobile-first, respects `prefers-reduced-motion`

## Run locally
```bash
python3 dev_server.py
```
Then open http://localhost:5173

## Files
- `index.html`, `style.css`, `script.js`: static site, no build step
- `assets/card.jpg`: the card artwork, exported from the original PDF
- `assets/qr.png`: the map QR code
- `api/`: Vercel functions for the wishes wall and the private letters
- `dev_server.py`: the same API for local use, saving to `data/` (git-ignored)

## Wishes and letters on Vercel
Each part stays hidden on the page until it is set up on the project (redeploy after changing them):
- **Wishes wall**: connect an Upstash Redis store (sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`)
- **Letters by email**: add `BRIDE_EMAIL`, `SMTP_USER` and `SMTP_PASSWORD` (a Gmail app password)
