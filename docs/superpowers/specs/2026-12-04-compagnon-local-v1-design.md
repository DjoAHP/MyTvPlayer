# Spec de conception — Compagnon local V1

- **Projet** : Lecteur TV (MyTvPlayer)
- **Date** : 2026-12-04
- **Statut** : validé (design approuvé, en attente de relecture du spec)
- **Périmètre** : V1 — fondation

---

## 1. Contexte

Le projet existant est une PWA statique hébergée sur Netlify. Elle relaie un lien vidéo
`.mp4` saisi sur le PC vers la TV via une Netlify Function (`/api/lien`) et Netlify Blobs
(clé = code partagé, TTL 1 h). La page TV (`index.html` + `player.js`) interroge l'API en
polling toutes les 2 s et lit la vidéo dans un `<video>` natif.

### Limites identifiées (motivation de la V1)

1. Impossible d'envoyer un **fichier local** sans l'héberger d'abord en ligne.
2. **Appairage** fastidieux (taper un code à la télécommande).
3. Pas de **contrôle de la TV elle-même** (impossible d'écrire dans la barre d'adresse du
   navigateur ou dans un champ de recherche, comme le fait l'appli Fire TV).
4. Formats limités, pas de sous-titres, pas d'historique (hors périmètre V1, voir §10).

### Objectif V1

Offrir, quand le PC et la TV sont sur le même réseau local, un **compagnon** qui :

- parle le protocole **ADB** à la Fire TV pour injecter du texte et des touches au niveau
  système (donc dans n'importe quelle app : navigateur, recherche, formulaire) ;
- permette d'**ouvrir directement une URL** sur la TV ;
- **serve les fichiers vidéo locaux** du PC à la TV, avec avance/recul (HTTP Range) ;
- expose une **interface de commande** accessible depuis le PC ou le téléphone.

L'application Netlify existante reste **inchangée** et continue de servir le scénario
« envoyer un lien web depuis n'importe où ».

---

## 2. Décisions d'architecture

- **Approche retenue** : « mini-app locale ». Le compagnon sert sa propre interface en
  **HTTP sur le LAN** (`http://IP_PC:8090`). Cela évite le blocage *mixed content* (une page
  HTTPS ne peut pas appeler un serveur HTTP local), supprime la latence cloud et permet de
  servir les fichiers locaux nativement.
- **Serveur compagnon** : Node.js exécuté **sur Windows** (et non dans WSL), afin que la TV
  et le téléphone atteignent facilement l'IP du PC sur le réseau local.
- **Dossier autonome** : le compagnon vit dans `companion/` avec son propre `package.json`,
  pour ne pas polluer le déploiement Netlify.
- **Aucune modification** des fichiers existants (`index.html`, `player.js`, `remote.html`,
  `remote.js`, `netlify/functions/lien.mjs`, `sw.js`), sauf la documentation.

### Décision : brique ADB

Deux candidats ont été évalués : la librairie pure-JavaScript `@yume-chan/adb` (Tango ADB) et
l'outil officiel `adb`. Retenu : **l'outil officiel**, car il est éprouvé, documenté par
Google, gère nativement l'appairage Android 11+ (`adb pair`) et la connexion directe
(`adb connect`), et c'est ce qu'utilisent tous les guides Fire TV. Pour supprimer la
contrainte d'installation, le compagnon **télécharge automatiquement** Platform Tools dans
`companion/bin/` (zip officiel `platform-tools-latest-windows.zip`).

### Approches écartées

| Approche | Raison du rejet pour la V1 |
|---|---|
| Agent connecté au cloud (SSE via Netlify) | Latence, complexité, ne règle pas le fichier local |
| Tunnel public (ngrok/cloudflared) | Sécurité (exposer ADB), dépendance externe, surdimensionné |

---

## 3. Architecture et composants

```
   PC / Téléphone (navigateur)
        │  http://IP_PC:8090  (réseau local)
        ▼
   ┌──────────────────────────────┐
   │  COMPAGNON (Node.js, Windows) │
   │  • UI de commande             │
   │  • Client ADB → Fire TV       │
   │  • Service de fichiers locaux │
   └───────┬───────────────┬───────┘
           │ ADB (Wi-Fi)   │ HTTP (LAN)
           ▼               ▼
      ┌─────────┐     ┌────────────────┐
      │ FIRE TV │     │ FIRE TV        │
      │ touches │     │ lit la vidéo   │
      │ /texte  │     │ locale (Range) │
      └─────────┘     └────────────────┘
```

### Arborescence

```
companion/
├── package.json          # deps: express (aucune dépendance ADB native)
├── server.js             # bootstrap HTTP + montage des routes
├── scripts/
│   └── get-adb.mjs       # télécharge Android Platform Tools dans companion/bin (1re fois)
├── bin/                  # adb.exe auto-téléchargé (gitignoré)
├── lib/
│   ├── config.js         # lecture/écriture de config.json (token, IP TV, dossier média)
│   ├── adb-locate.js     # localise adb : config → PATH → companion/bin
│   ├── adb.js            # appairage, connexion, inputText, sendKey, openUrl (via adb officiel)
│   ├── media.js          # scan du dossier média + service des fichiers avec Range
│   ├── escape.js         # échappement du texte destiné à `input text`
│   └── auth.js           # génération et vérification du token (temps constant)
├── public/
│   ├── index.html        # UI de commande
│   ├── app.js
│   └── app.css
├── start.bat             # démarrage Windows (double-clic)
├── config.example.json   # modèle de config (le vrai config.json est gitignoré)
└── test/                 # tests unitaires + intégration
```

---

## 4. Modèle de données / configuration

`companion/config.json` (généré au premier lancement, **gitignoré**) :

```json
{
  "token": "chaine-aleatoire-32-caracteres",
  "tv": {
    "address": "192.168.1.42",
    "connectPort": 5555,
    "pairingPort": null,
    "serial": null
  },
  "mediaDir": "C:\\Users\\<user>\\Videos",
  "port": 8090
}
```

- `token` : généré via `crypto.randomBytes` au premier lancement.
- `tv` : renseigné après un appairage réussi, réutilisé pour la reconnexion automatique.
- `mediaDir` : dossier à scanner pour les fichiers vidéo.
- `port` : port d'écoute du compagnon (défaut 8090).

Le fichier `config.json` n'est **jamais** committé (clés ADB et token = secrets).

---

## 5. Interface (routes) du compagnon

Toutes les routes `/api/*` et `/media/*` exigent le token (voir §6).

| Méthode | Route | Corps / paramètres | Effet |
|---|---|---|---|
| `GET` | `/` | — | Sert l'UI de commande (`public/index.html`) |
| `GET` | `/api/status` | — | État : TV connectée ?, adresse, dossier média |
| `POST` | `/api/pair` | `{ address, pairingPort?, code? }` | Appaire puis connecte la TV, persiste dans la config |
| `POST` | `/api/connect` | `{ address? }` | (Re)connecte la TV (mode direct 5555 ou appairée) |
| `POST` | `/api/type` | `{ text }` | `adb shell input text "<texte échappé>"` |
| `POST` | `/api/key` | `{ key }` | `adb shell input keyevent <code>` (liste blanche) |
| `POST` | `/api/open` | `{ url }` | `am start -a android.intent.action.VIEW -d <url>` |
| `GET` | `/api/files` | — | Liste des fichiers vidéo du dossier média |
| `POST` | `/api/play` | `{ file }` | Ouvre `http://IP_PC:8090/play/<id>` sur la TV |
| `GET` | `/play/:id` | — | Page lecteur plein écran pour la TV |
| `GET` | `/media/:id` | — | Sert le fichier vidéo avec support **Range** (seek) |

### Touches autorisées (`/api/key`)

Liste blanche (codes `keyevent` Android) : `BACK` (4), `HOME` (3), `ENTER` (66),
`DPAD_UP` (19), `DPAD_DOWN` (20), `DPAD_LEFT` (21), `DPAD_RIGHT` (22), `DPAD_CENTER` (23),
`DEL` (67, backspace), `MENU` (82), `MEDIA_PLAY_PAUSE` (85),
`MEDIA_REWIND` (89), `MEDIA_FORWARD` (90), `VOLUME_UP` (24), `VOLUME_DOWN` (25).
Toute autre valeur est rejetée (400).

### Identifiants de médias (`:id`)

L'`id` est le **chemin relatif du fichier encodé en base64url**, par rapport à `mediaDir`
(ex. `films/mon-film.mp4` → `ZmlsbXMvbW9uLWZpbG0ubXA0`). Le serveur le décode, résout le
chemin absolu, puis **vérifie que le résultat est bien contenu dans `mediaDir`** (protection
contre la traversée de répertoire : `..`, chemins absolus, liens symboliques hors dossier).
Toute tentative hors dossier renvoie `403`.

---

## 6. Sécurité

- **Token** : généré au premier lancement, écrit dans `config.json`, **affiché dans le
  terminal** sous forme d'URL prête à cliquer : `http://IP_PC:8090/?token=XXXX`.
- **Vérification** : présent dans le header `Authorization: Bearer <token>` ou le query
  `?token=`, comparé en **temps constant** (`crypto.timingSafeEqual`). Absent/invalide →
  `401`.
- **Écoute LAN uniquement** : le serveur écoute sur `0.0.0.0:8090` (accessible sur le
  réseau local), jamais exposé publiquement. Aucun tunnel dans la V1.
- **Validation stricte des entrées** : URL (`https?://` requis), chemins (confinement),
  touches (liste blanche), texte (longueur bornée).
- `.gitignore` : ajouter `companion/config.json`, `companion/node_modules/`, `companion/bin/`.

---

## 7. Gestion des erreurs et cas limites

| Cas | Comportement |
|---|---|
| TV non connectée | `/api/status` renvoie `connected: false` ; l'UI grise les commandes et propose « Connecter » |
| Reconnexion | Au démarrage, si `config.tv` existe, tentative de reconnexion automatique |
| ADB occupé / en cours | Sérialisation des commandes ADB (une file d'attente courte) |
| Texte non-ASCII (accents) | `input text` Android gère mal l'Unicode : ASCII + ponctuation fiables, accents *best-effort*. L'UI l'indique et propose « Ouvrir une URL » comme contournement |
| Fichier introuvable | `404` explicite |
| Fichier hors dossier média | `403` |
| Dossier média non configuré | `config.js` échoue proprement ; l'UI invite à le configurer |
| Token invalide | `401` |

---

## 8. Tests

- **Unitaires** (`vitest`) :
  - `escape.js` : espaces, apostrophes, guillemets, caractères shell dangereux, texte long,
    accents (comportement attendu documenté).
  - `auth.js` : génération (longueur, unicité), vérification valide/invalide, temps constant.
  - `media.js` : filtrage d'extensions vidéo, confinement des chemins (traversée de
    répertoire refusée), parsing de l'en-tête `Range`.
  - `adb.js` : construction des commandes shell (mock du transport ADB).
- **Intégration HTTP** (supertest ou `http` natif) :
  - `401` sans token sur `/api/*` et `/media/*`.
  - `200` avec token.
  - Codes d'erreur des routes (400 sur clé inconnue, 403 hors dossier, 404 introuvable).
- **Manuel** (TV réelle) : appairage, écriture dans la TV, ouverture d'URL, lecture d'un
  fichier local avec avance/recul.

---

## 9. Lancement (Windows)

Première fois :
```powershell
cd C:\dev\11_MyTvPlayer\MyTvPlayer_app\companion
npm install
```

Ensuite : double-clic sur `start.bat`, ou `npm start`. Le terminal affiche l'URL à ouvrir
(`http://IP_PC:8090/?token=XXXX`). Au tout premier lancement, le compagnon télécharge `adb`
dans `companion/bin/` (une seule fois, ~15 Mo).

---

## 10. Hors périmètre V1 (YAGNI — volontairement exclu)

- Historique / playlist / reprise de lecture (→ V2).
- Télécommande réelle du lecteur web (PWA) + feedback temps réel via SSE (→ V3).
- Sous-titres, HLS/DASH côté compagnon (→ plus tard).
- Packaging `.exe`, mode « service »/tray, PWA installable côté compagnon.
- Modification du relais Netlify ou de l'app existante.

---

## 11. Risques identifiés

| Risque | Mitigation |
|---|---|
| Appairage ADB variable selon la version de Fire OS (Cube 2 = Fire OS 7 ; Cube 3 = Fire OS 8) | Supporter les deux : appairage sans fil (Android 11+) et connexion directe `:5555`, avec repli |
| Forte dépendance à `@yume-chan/adb` (API mouvante) | Écarté : on utilise l'outil officiel `adb` (voir §2), isolé dans `lib/adb.js` |
| `input text` limité sur l'Unicode | Documenter la limite, contourner via « Ouvrir une URL » |
| IP de la TV changeante (DHCP) | Mémoriser l'adresse, prévoir une réservation DHCP côté box ; reconnexion manuelle possible |
| Sécurité du serveur LAN | Token obligatoire, confinement des chemins, liste blanche des touches |
