# AGENTS.md — MyTvPlayer

Ce dépôt contient **deux applications** qui lisent une vidéo sur la TV (Fire TV Cube) :

- **Compagnon local** (`companion/`) — **outil principal, à la maison** : serveur Node lancé
  par `start.bat`, il pilote la TV en **ADB** et lit les fichiers vidéo locaux du PC. Aucune
  app à ouvrir sur la TV.
- **PWA Netlify** (racine du dépôt) — **secours à distance** : relais de liens vidéo https
  (TV ↔ PC) via Netlify Blobs, quand le PC n'est pas allumé ou depuis l'extérieur.

Voir le `README.md` (« Quel outil utiliser ? ») pour le comparatif détaillé.

## Quick Reference

| Task | Command |
|------|---------|
| Lancer le compagnon (Windows) | `companion\start.bat` (ou `cd companion && npm start`) |
| Créer le raccourci bureau | `companion\scripts\creer-raccourci.bat` |
| Tests du compagnon (vitest) | `cd companion && npm test` |
| Install adb (compagnon, une fois) | `cd companion && npm run get-adb` |
| Local dev PWA (Netlify CLI) | `npx netlify dev` |
| Deploy PWA prod | `npx netlify deploy --prod` |
| Install deps (PWA) | `npm install` |

## Workflow Git — une branche distante par modification

Pas de commit direct sur `main`. Chaque modification suit ce cycle :

1. **Partir à jour** depuis `main` :
   ```bash
   git switch main && git pull
   ```
2. **Créer une branche dédiée** — nommage : `feat/…` (nouveau), `fix/…`
   (correctif), `chore/…` (maintenance), `docs/…`, `refactor/…` (minuscules,
   tirets) :
   ```bash
   git switch -c feat/mon-sujet
   ```
3. **Committer**, puis **pousser la branche** sur GitHub :
   ```bash
   git add <fichiers> && git commit -m "…"
   git push -u origin feat/mon-sujet
   ```
4. **Merger dans `main`** une fois la modification validée (tests verts) :
   ```bash
   git switch main && git merge --ff-only feat/mon-sujet && git push origin main
   ```
5. **Supprimer la branche** (locale + distante) :
   ```bash
   git branch -d feat/mon-sujet && git push origin --delete feat/mon-sujet
   ```

### À ne jamais committer (fichiers locaux, déjà dans `.gitignore`)

`companion/config.json` (token + IP de la TV), `companion/bin/` (adb),
`node_modules/`, `.worktrees/`.

## Compagnon local — l'outil principal

Serveur Node **exécuté sur Windows** (pas dans WSL) qui pilote la Fire TV en ADB et sert
les vidéos du PC à la TV.

- **Sélection du dossier média** : sélecteur natif Windows (`/api/pick-folder`) avec champ
  texte de secours.
- **Lecture locale via tunnel `adb reverse`** (`lib/adb.js` → `reverse()`) : par défaut la
  TV lit sur `http://127.0.0.1:8090/...` **à travers le canal adb**, donc **aucun pare-feu
  entrant** (McAfee, Windows…) ne peut la bloquer. Repli automatique sur l'IP LAN si le
  tunnel échoue ; `lanHost` dans `config.json` force l'accès direct.
- **Appairage sans fil** (Fire OS 8 / Android 11+) via la page `/api/pair`.
- **UI** : 3 colonnes sans scroll, thème glassmorphism, logo MyTvPlayer.
- **Lancement confortable** : raccourci **MyTvPlayer** sur le bureau (`scripts/creer-raccourci.ps1`,
  icône `assets/logo-mytvplayer.ico`) qui lance `start.bat` ; au démarrage, le serveur **ouvre
  l'interface dans le navigateur** (`lib/navigateur.js`, désactivable via `COMPANION_NO_OPEN=1`).

Fichiers : `companion/server.js` (routes), `companion/lib/adb.js` (client adb),
`companion/lib/reseau.js` (détection IP locale), `companion/lib/navigateur.js` (ouverture du
navigateur), `companion/public/` (interface), `companion/scripts/creer-raccourci.ps1`
(raccourci bureau), `companion/assets/logo-mytvplayer.ico` (icône Windows).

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

**Compagnon local** — suite vitest (89 tests) :

```bash
cd companion && npm test     # vitest run
```

Elle couvre le client adb (dont `reverse`), la détection d'IP, l'API Express
(`/api/connect`, `/api/pick-folder`, `/api/play`…) via supertest.

**PWA (racine)** — pas de suite automatisée ; vérification manuelle :

1. `npx netlify dev` → ouvrir `http://localhost:8888/` (TV) et `http://localhost:8888/remote.html` (PC)
2. Même code des deux côtés, coller un lien `.mp4` https sur le PC → la vidéo démarre sur la TV en ~2 s
3. Rate-limiting : requêtes rapides → réponse `429`
4. Codes invalides → rejetés côté client **et** serveur

## Files to Know

| File | Purpose |
|------|---------|
| `netlify.toml` | Build config, headers, CSP, function settings |
| `netlify/functions/lien.mjs` | API relay + rate-limiting + validation |
| `player.js` | TV page: polling, video playback, Fire TV keys, error handling |
| `remote.js` | PC page: form validation, send/clear link |
| `sw.js` | Service worker (stale-while-revalidate for app shell) |
| `manifest.webmanifest` | PWA config (fullscreen, landscape, shortcuts) |
| `logo-mytvplayer.svg` | Logo (dégradé) de la PWA et de son icône |
| `icon.svg` | Icône PWA : logo sur fond sombre (favicon + install + raccourci) |
| `assets/` | Bannière et logo source pour le README |
| `companion/server.js` | Compagnon : serveur Express (connexion TV, lecture, fichiers) |
| `companion/lib/adb.js` | Compagnon : client adb (`reverse`, touches, clavier, ouverture d'URL) |
| `companion/lib/navigateur.js` | Compagnon : ouvre l'interface dans le navigateur au démarrage |
| `companion/lib/reseau.js` | Compagnon : détection de l'IP locale annoncée à la TV |
| `companion/public/` | Compagnon : interface web (3 colonnes, glassmorphism) |
| `companion/scripts/creer-raccourci.ps1` | Compagnon : crée le raccourci « MyTvPlayer » sur le bureau |
| `companion/assets/logo-mytvplayer.ico` | Compagnon : icône Windows du raccourci |