<p align="center">
  <img src="assets/banner.webp" alt="MyTvPlayer — bannière"/>
</p>

<p align="center">
  <img src="https://img.shields.io/github/package-json/v/DjoAHP/MyTvPlayer?label=version&color=688ED6" alt="Version" />
</p>

# MyTvPlayer

Pilote une **Fire TV** (Fire TV Cube) depuis ton PC : lis tes fichiers vidéo locaux sur la
TV et contrôle la télécommande (touches, clavier, URL) — **sans rien installer sur la TV**.

C'est une application **locale** : elle tourne sur ton PC Windows, à la maison. Le PC pilote
la TV en **ADB** et lui sert les vidéos du disque, via un **tunnel adb** (aucun pare-feu à
ouvrir).

## Prérequis

- **Windows 10/11**.
- **Node.js 20 ou plus** : MSI « LTS » sur <https://nodejs.org> (coche l'ajout au `PATH`).
  Vérifie ensuite : `node -v`.
- La **Fire TV** sur le **même réseau Wi-Fi/LAN**, avec le **débogage ADB** activé
  (Paramètres → Ma Fire TV → Options développeur → *Débogage ADB*, et *Débogage réseau*
  pour les modèles récents).

## Installation (une seule fois)

1. Récupère le projet : `git clone https://github.com/DjoAHP/MyTvPlayer.git`, ou
   « Code → Download ZIP » sur GitHub, puis décompresse.
2. Double-clique sur **`start.bat`**. Au premier lancement, il fait tout seul :
   - `npm install` (dépendances Node),
   - `npm run get-adb` (télécharge **adb / Android Platform Tools**),
   - **crée le raccourci « MyTvPlayer » sur le bureau** (une seule fois),
   - démarre le serveur et **ouvre l'interface** dans le navigateur.

C'est tout : une seule fois `start.bat`, et ensuite tu passes par l'icône du bureau.

## Utilisation quotidienne

1. **Double-clic sur le raccourci « MyTvPlayer » du bureau** (ou sur `start.bat`). L'interface
   s'ouvre **toute seule** — pas besoin de copier une URL.
2. Si la TV n'est pas déjà connectée : saisis son **adresse IP** et clique sur **« Connecter »**
   (ou **« Appairer (sans fil) »** — voir plus bas).
3. La **première fois**, la TV affiche une demande « *Autoriser le débogage ?* » :
   **Accepte** (coche « Toujours autoriser »).
4. Colonne de droite : clique **« 📁 Choisir un dossier… »** (ou colle un chemin), puis clique
   un fichier → **la vidéo joue sur la TV**.

Tu peux aussi ouvrir l'interface depuis un **téléphone** (même Wi-Fi) : elle est responsive.

## Raccourci sur le bureau

Le raccourci **MyTvPlayer** (icône du projet) est **créé automatiquement** au premier
lancement de `start.bat` — tu n'as rien à faire. Il n'est réécrit que s'il **manque** :
tes éventuels réglages du raccourci sont donc préservés.

Pour le (re)créer **manuellement** (par exemple si tu l'as supprimé) : double-clic sur
`scripts\creer-raccourci.bat`, ou en PowerShell depuis la racine :

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\creer-raccourci.ps1
```

L'icône utilisée est `assets\logo-mytvplayer.ico`.

## Configuration

Le fichier `config.json` (créé au premier lancement, **non versionné**) contient le token,
l'adresse de la TV et le dossier média. Le plus simple : choisis le dossier via
**« 📁 Choisir un dossier… »** (le sélecteur natif Windows s'ouvre **sur le PC**).

Ajoute `lanHost` pour forcer l'**accès direct** par le réseau (sans tunnel adb) :

```json
{ "lanHost": "192.168.1.20" }
```

Utile seulement si le tunnel `adb reverse` rame sur de gros fichiers. Sinon laisse `lanHost`
à `null`.

## Comment la TV lit tes fichiers

Le compagnon ouvre les vidéos par un **tunnel adb** (`adb reverse`) : il renvoie le port 8090
de la TV vers le PC *à travers la connexion adb déjà établie*. Le trafic n'est donc jamais une
**connexion entrante** → **aucun pare-feu** (Windows, McAfee, Bitdefender…) ne peut le bloquer.
C'est automatique : la TV lit sur `http://127.0.0.1:8090/...`.

Si tu veux l'**accès direct** par le réseau (par ex. si le tunnel rame), définis `lanHost`
(voir « Configuration »). Dans ce mode, la TV entre directement dans le PC : il faut alors
autoriser le port 8090 dans **tous** les pare-feux du PC (`allow-firewall.bat` pour Windows).

## Appairage sans fil (Fire OS 8 / Android 11+)

Sur la TV : Options développeur → **Débogage sans fil** → *Appairer avec un code*. Recopie le
port et le code dans le compagnon (bouton « Appairer »), puis valide.

## Touches de la télécommande Fire TV

- **OK** : lecture / pause
- **Droite / Gauche** : +10 s / −10 s
- **Haut** : plein écran

## Dépannage

- **« Ce site est inaccessible » sur la TV** (mode tunnel) : vérifie que la TV est connectée
  dans le compagnon. Le tunnel est recréé à chaque lecture.
- **Accès direct (`lanHost`) bloqué** : c'est le pare-feu du PC. Correctif Windows une fois, en
  administrateur : double-clic sur `allow-firewall.bat`. Un pare-feu **tiers** (McAfee…) doit
  autoriser `node.exe` séparément — raison pour laquelle le tunnel adb est le mode par défaut.
- **`get-adb` échoue** : relance `start.bat` (ou `npm run get-adb`) ; le script utilise le `tar`
  de Windows, insensible à l'ordre du `PATH`.

## Limites à connaître

- L'application tourne **sur ton PC** : PC éteint = rien. Il faut être sur le **même réseau**
  que la TV.
- `input text` d'Android gère mal les accents : le texte ASCII est fiable, les accents sont
  best-effort. Pour un site, préfère « Ouvrir une URL ».
- Le compagnon vise **Windows**. Sur macOS/Linux, Node fonctionne mais `adb` doit être fourni
  soi-même.

## Structure du dépôt

```
.
├── start.bat / allow-firewall.bat        # lancement (Windows)
├── server.js                             # serveur Express (routes /api/*)
├── lib/                                  # adb.js, reseau.js, media.js, navigateur.js…
├── public/                               # interface web (index.html, app.js, app.css, logo)
├── scripts/                              # get-adb.mjs, creer-raccourci.ps1, allow-firewall.ps1
├── test/                                 # suite vitest (100 tests)
├── assets/                               # bannière, logo (README) + icône .ico
├── package.json / package-lock.json      # projet Node (express, vitest)
├── config.json                           # local, NON versionné (token, IP TV, dossier)
└── bin/                                  # local, NON versionné (adb téléchargé)
```
