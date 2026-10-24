# AGENTS.md — Lecteur TV

## Quick Reference

| Task | Command |
|------|---------|
| Local dev (Netlify CLI) | `npx netlify dev` |
| Deploy prod | `npx netlify deploy --prod` |
| Install deps | `npm install` |

## Architecture

- **Static site** (no build step) — `index.html`, `remote.html`, `style.css`, `player.js`, `remote.js`, `sw.js`, `manifest.webmanifest`
- **Netlify Function** at `/api/lien` (`netlify/functions/lien.mjs`) — relays video URLs between TV and PC via Netlify Blobs
- **PWA** — installable, fullscreen landscape, service worker caches app shell only (not API/video)
- **Pairing** via 6-40 char code (alphanum + `_-`, blacklist in both client/server)

## Key Conventions

- **No build step** — `netlify.toml` sets `command = "echo 'No build step needed'"`
- **Node 20** — specified in `netlify.toml` and `package.json` (via netlify-cli)
- **ESM** — function uses `.mjs`; client scripts are plain ES modules (no bundler)
- **Rate-limiting** — 30 req/min/IP, 10 req/min/code via Netlify Blobs store `lecteur-tv-ratelimit`
- **TTL** — video links auto-expire after 1h in Blobs store `lecteur-tv`

## Developer Gotchas

- **Deploy via Git/CLI only** — drag-and-drop won't deploy the function (see README)
- **Function bundler** — esbuild (set in `netlify.toml`)
- **CSP headers** — strict; `connect-src 'self' https:` allows API + video streams; `media-src 'self' blob: https:` for video playback
- **Service worker** — caches `/`, `/index.html`, `/remote.html`, CSS, JS, manifest, icon; **excludes** `/api/*`, `.mp4`, `.m3u8`, non-GET
- **Fire TV keys** — OK=play/pause, ←/→=±10s, ↑=fullscreen (handled in `player.js`)

## Testing / Verification

No formal test suite exists. Manual verification:
1. `npx netlify dev` → open `http://localhost:8888/` (TV) and `http://localhost:8888/remote.html` (PC)
2. Use same code on both, paste `.mp4` HTTPS link on PC → video plays on TV in ~2s
3. Test rate-limiting: rapid requests → 429 response
4. Test invalid codes → rejected client + server side

## Files to Know

| File | Purpose |
|------|---------|
| `netlify.toml` | Build config, headers, CSP, function settings |
| `netlify/functions/lien.mjs` | API relay + rate-limiting + validation |
| `player.js` | TV page: polling, video playback, Fire TV keys, error handling |
| `remote.js` | PC page: form validation, send/clear link |
| `sw.js` | Service worker (stale-while-revalidate for app shell) |
| `manifest.webmanifest` | PWA config (fullscreen, landscape, shortcuts) |