# Compagnon local — v1.1 : correction d'IP et ergonomie (design)

Date : 2026-12-05
Statut : validé par l'utilisateur
Prédécesseur : `2026-12-04-compagnon-local-v1-design.md` (V1 : fondation)

## 1. Contexte et problème

La V1 du compagnon local (`companion/`) fonctionne : sur le PC, l'UI s'ouvre, la
connexion ADB à la Fire TV Cube réussit, les touches et l'ouverture d'URL distante
marchent. Trois manques ont été constatés :

1. **Bug bloquant — la lecture locale échoue.**
   En cliquant une vidéo locale, le navigateur de la TV tente d'ouvrir
   `http://172.25.144.1:8090/play/...` → « Ce site est inaccessible ».
   `172.25.144.1` est l'adresse d'une **carte réseau virtuelle** (Hyper-V / WSL).
   `ipLocale()` renvoie la *première* carte réseau non interne ; sous Windows,
   celle-ci est souvent virtuelle, donc injoignable depuis la TV.
   L'ouverture d'une URL distante (`/api/open`) fonctionne, ce qui prouve que
   `am start`, le navigateur et le réseau ADB sont corrects : **seule l'IP
   annoncée à la TV est fausse.**

2. **Dossier média figé.** `mediaDir` (défaut `~/Videos`) ne peut être choisi que
   par édition manuelle de `config.json`. L'utilisateur veut **choisir le dossier**
   depuis l'interface.

3. **Télécommande peu lisible.** Le pavé de touches est une simple grille 3 colonnes
   sans logique de télécommande.

## 2. Portée

- **Volet A** : détection fiable de l'adresse IP à annoncer à la TV + override manuel.
- **Volet B** : navigateur de dossiers pour choisir `mediaDir`.
- **Volet C** : disposition de télécommande réaliste (croix directionnelle).

Hors périmètre : historique/playlist, PWA télécommande distante, SSE (restent pour
les versions ultérieures telles que définies dans la feuille de route V1).

## 3. Volet A — Détection d'IP

### 3.1 Nouveau module `companion/lib/reseau.js`

Module pur, sans dépendance à Express, testable. `networkInterfaces` **injectable**.

Exports :

- `listerIpv4(interfaces)` → tableau `{ nom, adresse }` des IPv4 non internes.
- `estVirtuelle(nom, adresse)` → booléen.
  - Vrai si `nom` correspond à `/vEthernet|VirtualBox|VMware|Hyper-V|WSL|docker|br-|Loopback/i`.
  - Vrai si `adresse` ∈ `172.16.0.0/12`, `169.254.0.0/16`, `100.64.0.0/10`.
- `memeSousReseau(ip, cible)` → même `/24`.
- `detecterIpLocale({ tvAddress, lanHost, interfaces })` → chaîne.

### 3.2 Algorithme de `detecterIpLocale`

1. Si `lanHost` est défini et non vide → le retourner.
2. Si `tvAddress` est une IPv4 → retourner la première IP locale `memeSousReseau(ip, tvAddress)`.
3. Sinon / aucun match → parmi les IPv4 **non virtuelles**, préférer `192.168.*`, puis `10.*`, puis les autres.
4. Aucune non virtuelle → première IPv4 non interne.
5. Aucune → `127.0.0.1`.

### 3.3 Intégration serveur (`companion/server.js`)

- `config.json` gagne `lanHost: null` (dans `valeursParDefaut()` de `lib/config.js`).
- `/api/play` : l'URL média est construite avec
  `config.lanHost || detecterIpLocale({ tvAddress: config.tv.address })`
  au lieu de `ipLocale()`.
- `/api/status` : ajoute `lanIp` (IP retenue) et `ipCandidates` (liste des IPv4 avec `virtuel` + `sousReseauTv`).
- Au démarrage (`demarrer()`) : log de l'IP retenue et de la liste des candidats.
- `ipLocale()` reste exportée pour compatibilité, mais n'est plus utilisée pour `/api/play`.

### 3.4 UI (affichage diagnostic)

La section statut affiche « IP pour la TV : `<lanIp>` ». Si l'IP retenue est virtuelle
ou absente du sous-réseau de la TV, un avertissement invite à définir `lanHost`.

## 4. Volet B — Navigateur de dossiers

### 4.1 Routes

- `GET /api/browse?path=<absolu>` (auth requise)
  - `path` absent → point de départ `config.mediaDir`, sinon `os.homedir()`.
  - Résout le chemin absolu, vérifie qu'il existe et est un dossier.
  - Réponse : `{ chemin, parent, dossiers: [{ nom, chemin, nbVideos }] }`.
    - `dossiers` : sous-dossiers **uniquement**, triés par nom (insensible à la casse).
    - `nbVideos` : nombre de vidéos (extensions de `EXTENSIONS_VIDEO`) directement dans ce sous-dossier (profondeur 1).
  - Erreurs : `404` si inexistant, `403` si ce n'est pas un dossier, `400` si le chemin est relatif.
- `POST /api/settings` (auth requise), corps `{ mediaDir }`
  - Vérifie que le dossier existe et est accessible.
  - Enregistre `config.mediaDir` via `sauverConfig`.
  - Réponse : `{ ok: true, mediaDir }`. Erreurs : `400` (manquant/relatif), `404` (inexistant).

### 4.2 UI

Nouvelle section « Dossier des vidéos » :
- Fil d'Ariane (chemin courant).
- Bouton `⬆ Dossier parent` (désactivé si `parent` est `null`).
- Liste des sous-dossiers cliquables (entrer dans le dossier) avec le compteur `nbVideos`.
- Bouton **« Choisir ce dossier »** → `POST /api/settings`.
- Après validation, la liste des vidéos (section existante) est rafraîchie.

### 4.3 Sécurité

- Token obligatoire (même middleware `auth`).
- La navigation est volontairement non confinée (choisir n'importe quel dossier du PC),
  mais seuls les **noms de dossiers** sont exposés — jamais le contenu des fichiers.
- Aucune écriture hors `config.json`.

## 5. Volet C — Télécommande

Disposition en grille (CSS Grid) reproduisant une télécommande :

- Ligne haute : `HOME`, `BACK`, `MENU`.
- Croix directionnelle centrale : `▲` / `◀ ⬤ OK ▶` / `▼`.
- Colonne latérale : `VOL−`, `VOL+`.
- Ligne basse : `⏪`, `⏯`, `⏩`.

Chaque bouton conserve `data-key` et déclenche `POST /api/key` (logique V1 inchangée).
Focus clavier visible (`:focus-visible`). Tailles de boutons augmentées.

## 6. Configuration (`config.json`)

Champs ajoutés :
- `lanHost: null` — override manuel de l'IP annoncée à la TV.

Champs existants inchangés : `token`, `port`, `mediaDir`, `adbPath`, `tv`.

## 7. Gestion des erreurs (récapitulatif)

| Cas | Réponse |
|-----|---------|
| Token invalide | `401` |
| TV non connectée (`/api/play`) | `409` |
| adb absent | `503` |
| `/api/browse` chemin relatif | `400` |
| `/api/browse` inexistant | `404` |
| `/api/browse` non-dossier | `403` |
| `/api/settings` dossier inexistant | `404` |
| Média hors dossier | `403` (V1 inchangé) |

## 8. Tests

- `companion/test/reseau.test.js` : sélection par sous-réseau TV, filtrage virtuel,
  override `lanHost`, préférence `192.168` > `10`, repli `127.0.0.1`.
- `companion/test/browse.test.js` (via supertest) : absence de query → dossier par
  défaut ; dossier valide → sous-dossiers + `nbVideos` ; chemin relatif → 400 ;
  inexistant → 404 ; fichier → 403 ; `POST /api/settings` valide/refuse.
- Suite V1 (8 fichiers, 48 tests) doit rester verte.

## 9. Fichiers touchés

- Créer : `companion/lib/reseau.js`
- Créer : `companion/test/reseau.test.js`
- Créer : `companion/test/browse.test.js`
- Modifier : `companion/lib/config.js` (ajout `lanHost`)
- Modifier : `companion/server.js` (IP, routes `/api/browse` et `/api/settings`, `/api/status`)
- Modifier : `companion/lib/media.js` (ajout de `compterVideos(dossier)`, profondeur 1)
- Modifier : `companion/public/index.html`, `companion/public/app.js`, `companion/public/app.css`
- Modifier : `companion/README.md` (section dépannage IP)

## 10. Critères de réussite

1. Sur la machine Windows de l'utilisateur, l'IP affichée pour la TV est l'IP LAN
   réelle (même sous-réseau que la TV), et la lecture d'un fichier local démarre sur la TV.
2. L'utilisateur peut choisir son dossier média entièrement depuis l'interface,
   et la liste des vidéos se met à jour.
3. La télécommande a une disposition en croix lisible.
4. Toute la suite de tests est verte.
