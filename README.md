<p align="center">
  <img src="assets/banner.webp" alt="MyTvPlayer — bannière"/>
</p>

<p align="center">
  <img src="https://img.shields.io/github/package-json/v/DjoAHP/MyTvPlayer?label=version&color=688ED6" alt="Version" />
</p>

> Le badge lit la version de `package.json` **à la racine**. Le compagnon a sa **propre**
> version (`companion/package.json`), indépendante.

# MyTvPlayer

Lire une vidéo sur la TV (Fire TV Cube) depuis le PC. Deux modes :

- **Compagnon local** (`companion/`, lancé par `start.bat`) — **usage principal, chez toi** :
  pilote la TV en ADB et lit tes fichiers vidéo locaux, sans rien ouvrir sur la TV.
- **PWA Netlify** — **secours à distance** : envoie un lien https à la TV quand le PC n'est
  pas allumé (voir « Quel outil utiliser ? » plus bas).

Pages de la PWA :

- `/` : page lecteur, à ouvrir sur la TV
- `/remote.html` : page télécommande, à ouvrir sur le PC (ou le téléphone)
- `/api/lien` : relais (Netlify Function + Blobs) entre les deux

## Quel outil utiliser ?

MyTvPlayer propose **deux façons** de lire une vidéo sur la TV. Dans **95 % des cas**
(ton PC est allumé, tu es chez toi), c'est le **compagnon local** qu'il faut utiliser.

| Situation | Compagnon local (`start.bat`) | PWA Netlify |
|---|---|---|
| Ton PC est allumé, chez toi | ✅ **outil principal** | possible |
| Lire un fichier **du disque du PC** | ✅ | ❌ |
| Clavier / touches / pilotage adb de la TV | ✅ | ❌ |
| PC éteint, ou hors de chez toi (4G, hôtel…) | ❌ | ✅ |
| Envoyer un **lien https en ligne** | ✅ (bouton « Ouvrir une URL ») | ✅ |

**En résumé :**

- **À la maison, PC allumé (cas normal)** → `start.bat`, choisis un dossier, clique un
  fichier. **Rien à ouvrir sur la TV** : le compagnon pilote la TV en ADB et lit la vidéo
  locale.
- **PC éteint ou hors de chez toi** → la PWA Netlify (`/remote.html`), en secours, pour
  envoyer un lien en ligne à la TV.

Le compagnon local est donc l'**outil par défaut** ; les sections Netlify ci-dessous
concernent uniquement le **mode secours à distance**.

## Déploiement sur Netlify

Il faut déployer avec la fonction, donc **pas** de simple glisser-déposer du dossier :

1. Mettre le projet sur GitHub, puis sur Netlify : Add new site > Import an existing project.
2. Laisser les réglages par défaut (le fichier `netlify.toml` s'en occupe).
3. Une fois déployé, ouvrir `https://TON-SITE.netlify.app/`.

Autre option, avec la CLI :

```
npm install
npx netlify deploy --prod
```

## Utilisation de la PWA (secours)

1. Sur la TV : ouvrir `https://TON-SITE.netlify.app/`, choisir un code (ex : `djodjo-salon`).
2. Sur le PC : ouvrir `https://TON-SITE.netlify.app/remote.html`, saisir le même code.
3. Coller le lien `.mp4`, cliquer sur « Envoyer sur la TV ».
4. La vidéo démarre sur la TV en 2 secondes environ.

## Touches de la télécommande Fire TV

- OK : lecture / pause
- Droite / Gauche : +10 s / -10 s
- Haut : plein écran

## Limites à connaître

- Le lien doit être en `https://`.
- Certains sites bloquent la lecture hors de leur page (anti-hotlink) : ça ne marchera pas pour tous.
- Un lien expiré donne une erreur : renvoyer un lien frais.
- Les liens `.m3u8` (HLS) ne sont pas gérés dans cette version.
- Le code sert de « mot de passe » : choisis-en un pas trop évident.

## Compagnon local (usage principal, à la maison)

Le serveur local `companion/` (lancé par un double-clic sur `start.bat`) est l'**outil
principal** : il pilote la TV en ADB (clavier distant, touches, ouverture d'URL) et lit tes
fichiers vidéo locaux. C'est ce que tu utilises dans 95 % des cas, PC allumé chez toi.

Voir `companion/README.md`. La PWA Netlify reste disponible en secours pour envoyer un lien
quand le PC n'est pas allumé, ou depuis l'extérieur.

**Utilisation quotidienne :**

1. **Double-clic sur `companion\start.bat`** (une fois par session PC).
2. La page s'ouvre sur `http://IP_PC:8090/?token=…` → la TV est déjà connectée (sinon bouton
   « Connecter »).
3. Colonne de droite : choisis un dossier (mémorisé), clique un fichier → **il joue sur la TV**.

Tu peux aussi ouvrir l'interface depuis un **téléphone** (même Wi-Fi) : elle est responsive.

## Installer sur un autre ordinateur

Le compagnon est portable : sur un autre PC, il n'y a **rien à configurer à part Node.js** —
pas besoin de créer de bases, de comptes ou de réglages manuels. `start.bat` fait le reste.

**Prérequis (sur le nouveau PC) :**

- **Windows 10/11** (le compagnon pilote ADB et le sélecteur de dossier est natif Windows).
- **Node.js 20 ou plus** : télécharge le MSI « LTS » sur <https://nodejs.org> et installe-le
  (coche bien la case d'ajout au `PATH`). Vérifie ensuite dans un terminal : `node -v`.
- Le **projet** lui-même : soit `git clone https://github.com/DjoAHP/MyTvPlayer.git`, soit
  « Code → Download ZIP » sur GitHub, puis décompresse le dossier.

**Étapes :**

1. Double-clique sur **`companion\start.bat`**. Au premier lancement, il fait tout :
   - `npm install` (dépendances Node),
   - `npm run get-adb` (télécharge automatiquement **adb / Android Platform Tools**),
   - démarre le serveur et **ouvre l'interface** dans le navigateur.
2. Sur la Fire TV : Paramètres → Ma Fire TV → Options développeur → **Débogage ADB** activé
   (et **Débogage réseau** pour les modèles récents).
3. Dans le compagnon, saisis l'**adresse IP de la TV** (visible sur la TV, Wi-Fi → Réseau)
   et clique sur **« Connecter »**. Sur Fire OS 8 / Android 11+, utilise plutôt
   **« Appairer (sans fil) »** avec le port et le code affichés par la TV.
4. **Autorise la connexion sur la TV** : la première fois, elle affiche une demande du type
   « *Autoriser le débogage ?* » → **Accepte** (coche « Toujours autoriser »).
5. Colonne de droite : clique sur **« 📁 Choisir un dossier… »** (ou colle un chemin), puis
   clique un fichier → **la vidéo joue sur la TV**.

**Bon à savoir :**

- `companion\config.json` et `companion\bin\` ne sont **pas** dans le dépôt : chaque PC a son
  **propre fichier `config.json`** (avec un **token différent** et sa propre adresse de TV).
  Tu reconnecteras donc la TV et rechoisiras le dossier sur le nouveau PC — c'est normal.
- L'**URL d'interface change** d'un PC à l'autre (elle contient le token local). Utilise le
  raccourci bureau ou l'ouverture automatique du navigateur, pas une URL recopiée.
- Raccourci bureau : double-clic sur `companion\scripts\creer-raccourci.bat` (voir
  `companion/README.md`).
- **Pas de pare-feu à ouvrir** : la lecture passe par un tunnel `adb reverse`, donc aucun
  port entrant n'est requis. (`allow-firewall.bat` sert seulement à ouvrir l'interface depuis
  un autre appareil, ex. ton téléphone.)
- L'autre PC doit être sur le **même réseau Wi-Fi/LAN** que la TV.
- **PWA Netlify** : elle ne s'installe pas — ouvre simplement `https://TON-SITE.netlify.app/`
  dans le navigateur du PC, rien à installer.
- Le compagnon vise **Windows**. Sur macOS/Linux, Node.js fonctionne, mais il faut fournir
  `adb` soi-même (le téléchargement automatique de `start.bat` est un binaire Windows).

## Structure du dépôt

```
.
├── index.html / remote.html / style.css / player.js / remote.js   # PWA (racine)
├── sw.js / manifest.webmanifest / icon.svg / logo-mytvplayer.svg  # PWA (SW, manifest, logo)
├── netlify/functions/lien.mjs                                     # relais API (Blobs)
├── assets/                                                        # bannière + logo (README)
└── companion/                                                     # compagnon local (Windows)
    ├── start.bat                       # lancement (Windows)
    ├── server.js                       # serveur Express
    ├── lib/                            # adb.js, reseau.js
    ├── public/                         # interface web (3 colonnes)
    ├── test/                           # suite vitest (89 tests)
    └── config.json                     # local, NON versionné (token, IP, dossier)
```
