# Compagnon local (Lecteur TV)

Serveur local qui pilote la Fire TV en ADB (clavier distant, touches, ouverture d'URL)
et sert tes fichiers vidéo du PC à la TV.

## Installation (Windows, une seule fois)

```powershell
cd C:\dev\11_MyTvPlayer\MyTvPlayer_app\companion
npm install
npm run get-adb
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
et le dossier média. Modifie `mediaDir` pour pointer vers ton dossier de vidéos.

## Limite connue

`input text` d'Android gère mal les accents : le texte ASCII est fiable, les accents sont
best-effort. Pour aller sur un site, préfère « Ouvrir une URL ».
