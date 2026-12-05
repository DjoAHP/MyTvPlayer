<p align="center">
  <img src="assets/banner.webp" alt="MyTvPlayer — bannière"/>
</p>

<p align="center">
  <img src="https://img.shields.io/github/package-json/v/DjoAHP/MyTvPlayer?label=version&color=688ED6" alt="Version" />
</p>

# MyTvPlayer

Petite PWA pour lire sur la TV (Fire TV Cube) un lien vidéo collé depuis le PC.

- `/` : page lecteur, à ouvrir sur la TV
- `/remote.html` : page télécommande, à ouvrir sur le PC (ou le téléphone)
- `/api/lien` : relais (Netlify Function + Blobs) entre les deux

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

## Utilisation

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

## Compagnon local (optionnel, réseau maison)

Un serveur local (`companion/`) permet de piloter la TV en ADB (clavier distant, touches,
ouverture d'URL) et de lire tes fichiers vidéo locaux. Voir `companion/README.md`.
L'application Netlify ci-dessus reste utilisable pour envoyer un lien depuis l'extérieur.
