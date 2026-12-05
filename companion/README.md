# Compagnon local MyTvPlayer

Serveur local qui pilote la Fire TV en ADB (clavier distant, touches, ouverture d'URL)
et sert tes fichiers vidéo du PC à la TV. C'est l'**outil principal** à la maison (voir le
`README.md` à la racine, « Quel outil utiliser ? »).

## Installation (Windows, une seule fois)

```powershell
cd C:\dev\11_MyTvPlayer\MyTvPlayer_app\companion
npm install
npm run get-adb
```

`npm run firewall` n'est utile que pour **ouvrir l'interface depuis un téléphone** : la
lecture des vidéos sur la TV passe par un tunnel adb et n'a pas besoin du pare-feu (voir
plus bas).

> Pour (ré)installer le compagnon sur **un autre ordinateur**, voir la section
> « Installer sur un autre ordinateur » du `README.md` à la racine du dépôt.

## Utilisation

1. Sur la Fire TV : Paramètres → Ma Fire TV → Options développeur → **Débogage ADB** (activé).
   Pour les modèles récents : activer aussi **Débogage réseau**.
2. Lancer le compagnon : double-clic sur le **raccourci « MyTvPlayer » du bureau** (ou
   `start.bat`, ou `npm start`). L'**interface s'ouvre toute seule** dans ton navigateur —
   plus besoin de copier l'URL du terminal.
3. Relier la TV (bouton « Connecter »), puis utiliser clavier / touches / fichiers.

Pour un lancement sans navigateur (rare), définis `COMPANION_NO_OPEN=1`.

## Raccourci sur le bureau

Le raccourci **MyTvPlayer** (bureau) lance `start.bat` avec le logo du projet comme icône.
Pour le (re)créer — par exemple après un changement de logo ou une réinstallation :

- **Double-clic sur `scripts\creer-raccourci.bat`**, ou
- en PowerShell, depuis `companion\` :

  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\creer-raccourci.ps1
  ```

L'icône Windows utilisée est `assets\logo-mytvplayer.ico` (générée depuis le logo SVG du
projet). Le raccourci vit sur **ton** bureau et n'est pas versionné dans le dépôt ; le script,
lui, l'est.

## Appairage (Fire OS 8 / Android 11+)

Sur la TV : Options développeur → Débogage sans fil → « Appairer avec un code ».
Recopier le port et le code dans le compagnon (bouton « Appairer »).

## Configuration

Le fichier `config.json` (créé au premier lancement) contient le token, l'adresse de la TV
et le dossier média. Pour choisir ce dossier, clique sur « 📁 Choisir un dossier… » dans la
section « Dossier des vidéos » : la fenêtre de sélection Windows s'ouvre **sur le PC** qui
fait tourner le compagnon, et le chemin choisi est enregistré. Tu peux aussi coller un
chemin à la main dans le champ de secours (utile si le compagnon ne tourne pas sous Windows),
ou modifier `mediaDir` dans `config.json`.

Ajoute `lanHost` pour forcer l'**accès direct** par le réseau (sans tunnel adb), par exemple :

```json
{ "lanHost": "192.168.1.20" }
```

Utile seulement si le tunnel `adb reverse` rame sur de gros fichiers. Sinon laisse `lanHost`
à `null` : la TV lit via le tunnel, sans se soucier des pare-feux.

## Comment la TV lit tes fichiers (à savoir)

Le compagnon ouvre les vidéos par un **tunnel adb** (`adb reverse`) : il renvoie le port
8090 de la TV vers le PC *à travers la connexion adb déjà établie*. Le trafic n'est donc
jamais une **connexion entrante** → **aucun pare-feu** (Windows, McAfee, Bitdefender…)
ne peut le bloquer. C'est automatique : la TV lit sur `http://127.0.0.1:8090/...`.

Si tu veux l'**accès direct** par le réseau à la place (par ex. si le tunnel rame sur de
gros fichiers), mets `lanHost` = l'IP de ta carte Ethernet/Wi-Fi (voir « Configuration »).
Dans ce mode, la TV se connecte **directement** au PC en entrant : il faut alors autoriser
le port 8090 dans **tous** les pare-feux actifs du PC.

## Dépannage : « Ce site est inaccessible » sur la TV

### Lecture d'une vidéo locale (mode par défaut : tunnel adb)

Il n'y a normalement rien à faire. Si l'écran de la TV reste noir / « inaccessible » :

- Vérifie que la TV est bien **connectée** dans le compagnon (bouton « Connecter »).
- Le tunnel est recréé à chaque lecture ; si la TV s'est déconnectée, reconnecte-la.

### Lecture locale en accès direct (`lanHost` défini) : le pare-feu du PC bloque l'entrant

Deux filtres peuvent bloquer la connexion TV → PC :

1. **Windows Defender** : la règle automatique de `node.exe` ne couvre souvent que le profil
   « Public » alors que le Wi-Fi est « Privé ». Correctif, une fois, en administrateur :
   double-clic sur `allow-firewall.bat` (ou `npm run firewall`).
2. **Pare-feu tiers** (McAfee, Bitdefender, Avast, Norton…) : `allow-firewall.bat` n'agit
   **pas** dessus. Il faut autoriser `node.exe` dans ce pare-feu tiers (ou le désinstaller).
   C'est exactement le cas où le direct reste bloqué malgré la règle Windows — raison pour
   laquelle le tunnel adb est le mode par défaut.

Indice : `adb` PC→TV fonctionne, mais TV→PC échoue (le navigateur de la TV affiche
« trop de temps à répondre »).

### Ouvrir l'interface depuis un téléphone

L'interface `http://IP_PC:8090/?token=…` est servie par le PC. Depuis le **PC lui-même**,
ça marche toujours. Depuis un **téléphone**, c'est une connexion entrante : le pare-feu du
PC (Windows ou tiers) doit autoriser le port 8090 (`allow-firewall.bat` pour Windows).

## Limite connue

`input text` d'Android gère mal les accents : le texte ASCII est fiable, les accents sont
best-effort. Pour aller sur un site, préfère « Ouvrir une URL ».
