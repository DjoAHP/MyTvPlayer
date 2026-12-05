# Compagnon local (Lecteur TV)

Serveur local qui pilote la Fire TV en ADB (clavier distant, touches, ouverture d'URL)
et sert tes fichiers vidéo du PC à la TV.

## Installation (Windows, une seule fois)

```powershell
cd C:\dev\11_MyTvPlayer\MyTvPlayer_app\companion
npm install
npm run get-adb
npm run firewall   # autorise la TV a joindre le PC (ouvre une invite UAC)
```

## Utilisation

1. Sur la Fire TV : Paramètres → Ma Fire TV → Options développeur → **Débogage ADB** (activé).
   Pour les modèles récents : activer aussi **Débogage réseau**.
2. Lancer le compagnon : double-clic sur `start.bat` (ou `npm start`).
3. Ouvrir l'URL affichée dans le terminal (`http://IP_PC:8090/?token=…`) sur ton PC ou ton téléphone.
4. Relier la TV (bouton « Connecter »), puis utiliser clavier / touches / fichiers.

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

Ajoute `lanHost` pour forcer l'IP annoncée à la TV, par exemple :

```json
{ "lanHost": "192.168.1.20" }
```

## Dépannage : « Ce site est inaccessible » sur la TV

Quand la TV ouvre une vidéo, le compagnon lui annonce une adresse du type
`http://<IP>:8090/play/...`. La TV doit ensuite **joindre le PC en entrant** sur ce port.
Deux causes possibles :

### 1. Le pare-feu Windows bloque l'entrant (le plus fréquent)

Le Wi-Fi est souvent classé « Réseau privé », alors que la règle créée automatiquement
pour `node.exe` ne couvre que le profil « Public ». Résultat : la TV ne peut pas joindre
le port 8090 et affiche « Ce site est inaccessible ». Indice : `adb` PC→TV fonctionne,
mais TV→PC échoue (le navigateur de la TV ne charge rien).

Correctif, une seule fois (droits admin requis) :

- double-clic sur `allow-firewall.bat`, **ou**
- `npm run firewall` dans le dossier `companion`.

Une invite UAC s'ouvre, puis une règle entrante « Autoriser » est ajoutée pour Node.js
sur tous les profils (Domain/Private/Public).

### 2. Une mauvaise IP est annoncée

Si l'IP annoncée est celle d'une carte **virtuelle** (Hyper-V, WSL, VirtualBox, VMware),
la TV ne peut pas l'atteindre non plus.

- Au démarrage, le terminal affiche `IP annoncée à la TV : ...` et la liste des cartes
  détectées (celles marquées `(virtuelle)` sont ignorées par défaut).
- L'interface affiche aussi cette IP ; un avertissement rouge apparaît si c'est `127.0.0.1`.
- Si l'IP choisie reste mauvaise, force-la avec `lanHost` (voir ci-dessus) : mets l'IPv4 de
  ta carte **Ethernet/Wi-Fi** réelle, celle du même réseau que la TV (souvent `192.168.x.x`).

## Limite connue

`input text` d'Android gère mal les accents : le texte ASCII est fiable, les accents sont
best-effort. Pour aller sur un site, préfère « Ouvrir une URL ».
