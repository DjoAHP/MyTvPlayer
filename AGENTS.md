# AGENTS.md — MyTvPlayer

**Une seule application** : le **compagnon local**. Un serveur Node (lancé par `start.bat`)
qui pilote la **Fire TV** en **ADB** et sert les vidéos du PC à la TV, sans rien ouvrir sur
la TV. Usage local, à la maison, PC allumé.

## Quick Reference

| Task | Command |
|------|---------|
| Lancer le compagnon (Windows) | `start.bat` (ou `npm start`) |
| Créer/forcer le raccourci bureau | `scripts\creer-raccourci.bat` (sinon auto au 1er `start.bat`) |
| Tests (vitest) | `npm test` |
| Install adb (une fois) | `npm run get-adb` |
| Règle pare-feu (mode lanHost / téléphone) | `allow-firewall.bat` |

## Workflow Git — une branche distante par modification

Pas de commit direct sur `main`. Chaque modification suit ce cycle :

1. **Partir à jour** depuis `main` :
   ```bash
   git switch main && git pull
   ```
2. **Créer une branche dédiée** — nommage : `feat/…` (nouveau), `fix/…`
   (correctif), `chore/…` (maintenance), `docs/…`, `refactor/…` (minuscules, tirets) :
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

`config.json` (token + IP de la TV + dossier), `bin/` (adb), `node_modules/`, `.worktrees/`.

## Application — le compagnon local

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
- **Lancement confortable** : `start.bat` **crée automatiquement** le raccourci
  **MyTvPlayer** sur le bureau au premier lancement (via `scripts/creer-raccourci.ps1
  -SiAbsent` : ne le recrée que s'il manque ; icône `assets/logo-mytvplayer.ico`) ; le
  raccourci relance `start.bat`. Au démarrage, le serveur **ouvre l'interface dans le
  navigateur** (`lib/navigateur.js`, désactivable via `COMPANION_NO_OPEN=1`).

Fichiers : `server.js` (routes), `lib/adb.js` (client adb), `lib/reseau.js` (détection IP),
`lib/navigateur.js` (ouverture du navigateur), `lib/extraire.js` (extraction adb),
`lib/media.js` (listing vidéos), `public/` (interface), `scripts/` (adb, raccourci, pare-feu).

## Key Conventions

- **Node 20** — `package.json` (`engines`) et `start.bat`.
- **ESM** — `"type": "module"` ; scripts serveur en ES modules.
- **Pas de build** — site statique servi par Express ; aucune étape de compilation.

## Developer Gotchas

- **Code dans WSL, exécution/verification dans Windows** : `node_modules` est installé côté
  Windows (binaires natifs). Lancer `npm test` via `cmd.exe`, pas depuis WSL.
- **`get-adb`** utilise le **`tar` de Windows** (`C:\Windows\System32\tar.exe`, bsdtar) : le
  `tar` du `PATH` peut être un GNU tar (msys2/devkitPro) qui refuse les `.zip` et voit les
  chemins `C:\…` comme une cible distante. Voir `lib/extraire.js`.
- **Tunnel adb** : repli sur l'IP LAN si `reverse` échoue (adbd ancien, adb déconnecté).
- **`COMPANION_NO_OPEN=1`** : n'ouvre pas le navigateur au démarrage (tests / CI).
- **`config.json`** : régénéré avec un **nouveau token** par machine, jamais partagé.

## Testing / Verification

Suite vitest (100 tests) — **lancer sous Windows** :

```bash
npm test     # vitest run
```

Elle couvre le client adb (dont `reverse`), la détection d'IP, l'extraction du zip adb,
l'ouverture du navigateur, et l'API Express (`/api/connect`, `/api/pick-folder`, `/api/play`…)
via supertest. Pour une vérification manuelle : `start.bat` → connecter la TV → lire un fichier.

## Files to Know

| File | Purpose |
|------|---------|
| `start.bat` | Lancement Windows (install + get-adb + start) |
| `server.js` | Serveur Express : connexion TV, touches, fichiers, lecture |
| `lib/adb.js` | Client adb (`reverse`, touches, clavier, ouverture d'URL) |
| `lib/navigateur.js` | Ouvre l'interface dans le navigateur au démarrage |
| `lib/extraire.js` | Extraction du zip adb via le `tar` de Windows |
| `lib/reseau.js` | Détection de l'IP locale annoncée à la TV |
| `lib/media.js` | Liste des vidéos du dossier média |
| `public/` | Interface web (3 colonnes, glassmorphism, logo) |
| `scripts/creer-raccourci.ps1` | Crée le raccourci « MyTvPlayer » sur le bureau |
| `scripts/get-adb.mjs` | Télécharge adb / Android Platform Tools |
| `assets/logo-mytvplayer.ico` | Icône Windows du raccourci |
| `config.json` | Local, non versionné : token, IP TV, dossier |
| `package.json` | Projet Node (`mytvplayer`), scripts, dépendances |
