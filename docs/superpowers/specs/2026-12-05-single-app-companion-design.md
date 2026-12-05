# Spec — Fusion en une seule application (compagnon uniquement)

Date : 2026-12-05
Statut : validé (l'utilisateur a approuvé le design)

## But

L'utilisateur n'utilisera jamais la PWA Netlify (usage 100 % local, PC allumé,
fichiers du disque). On supprime la PWA et on ne garde que le **compagnon local**,
comme **unique** application. Version unifiée : **1.0.0**.

## Décisions

- **Structure** : le contenu de `companion/` est déplacé **à la racine** du dépôt.
  Un clone donne directement `start.bat`.
- Les chemins internes du compagnon sont **tous relatifs à son dossier** → ils
  restent valides une fois le dossier déplacé (vérifié par grep).
- Le `config.json` (token, IP TV, dossier média) et `bin/` (adb) sont **ignorés**
  par Git : ils sont déplacés physiquement pour ne rien perdre côté utilisateur.
- Le site Netlify n'est plus configurable depuis le dépôt. L'utilisateur devra le
  **supprimer/déconnecter dans le dashboard Netlify** (hors de portée du dépôt).
- Historique `docs/superpowers/` conservé.

## Arborescence finale

```
start.bat · server.js · allow-firewall.bat
package.json · package-lock.json · .gitignore
AGENTS.md · README.md
lib/ · public/ · scripts/ · test/ · assets/
docs/superpowers/
config.json (local) · bin/ (local) · node_modules/ (local)
```

## Suppressions (PWA)

`index.html`, `remote.html`, `style.css`, `player.js`, `remote.js`, `sw.js`,
`manifest.webmanifest`, `icon.svg`, `logo-mytvplayer.svg` (racine), `netlify.toml`,
`netlify/` (tout), `package.json` + `package-lock.json` PWA.

## Déplacements (companion → racine)

`server.js`, `start.bat`, `allow-firewall.bat`, `lib/`, `public/`, `scripts/`,
`test/`, `package.json`, `package-lock.json`, `assets/logo-mytvplayer.ico`
(→ `assets/`).

## Points sensibles

- `.gitignore` : `companion/config.json` → `config.json` ; `companion/bin/` → `bin/`.
- `package.json` : `name` → `mytvplayer`, `version` → `1.0.0` (2 fois dans le lock).
- `README.md` et `AGENTS.md` réécrits (une seule app). `companion/README.md` supprimé.

## Vérification

1. Suite vitest lancée **sous Windows** à la racine → 100 tests verts.
2. Démarrage réel du serveur sous Windows (`COMPANION_NO_OPEN=1`) → répond en HTTP.
3. `start.bat` exécutable depuis la racine.

## Risques

- Déplacement de fichiers sur le FS Windows : renommages atomiques dans le même
  volume. `bin/` et `node_modules/` déplacés par renommage de dossier.
- Rien de métier n'est modifié : seuls l'emplacement et la documentation changent.
