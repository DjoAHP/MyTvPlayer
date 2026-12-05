import express from "express";
import { readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, isAbsolute } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chargerConfig, sauverConfig, CHEMIN_CONFIG_PAR_DEFAUT } from "./lib/config.js";
import { verifierToken } from "./lib/auth.js";
import { trouverAdb } from "./lib/adb-locate.js";
import { creerClientAdb } from "./lib/adb.js";
import { listerVideos, encoderId, resoudreCheminSur, compterVideos } from "./lib/media.js";
import { detecterIpLocale, listerIpv4, estVirtuelle, memeSousReseau } from "./lib/reseau.js";
import { choisirDossier as choisirDossierNatif, DialogueNonSupporte } from "./lib/dialogue.js";
import { ouvrirNavigateur } from "./lib/navigateur.js";

const ICI = dirname(fileURLToPath(import.meta.url));

// Liste blanche des touches (code -> keyevent Android).
export const TOUCHES = new Map([
  ["BACK", 4], ["HOME", 3], ["ENTER", 66],
  ["DPAD_UP", 19], ["DPAD_DOWN", 20], ["DPAD_LEFT", 21], ["DPAD_RIGHT", 22], ["DPAD_CENTER", 23],
  ["DEL", 67], ["MENU", 82], ["MEDIA_PLAY_PAUSE", 85],
  ["MEDIA_REWIND", 89], ["MEDIA_FORWARD", 90], ["VOLUME_UP", 24], ["VOLUME_DOWN", 25],
]);

export function creerApp({ config, cheminConfig = CHEMIN_CONFIG_PAR_DEFAUT, clientAdb = null, choisirDossier = choisirDossierNatif, sauver = sauverConfig }) {
  const app = express();
  const session = { serial: config.tv.serial || null, connecte: false };

  app.use(express.json({ limit: "64kb" }));
  app.use(express.static(join(ICI, "public")));

  function auth(req, res, next) {
    const entete = req.get("authorization") || "";
    const fourni = entete.replace(/^Bearer\s+/i, "") || String(req.query.token || "");
    if (!verifierToken(config.token, fourni)) {
      return res.status(401).json({ error: "Token invalide" });
    }
    next();
  }

  // Renvoie le client ADB si adb est présent, sinon répond avec une erreur.
  // (Pas de vérification de connexion : utilisé par /api/connect et /api/pair,
  // qui doivent pouvoir s'exécuter AVANT que la TV ne soit connectée.)
  function exigerAdb(res) {
    if (!clientAdb) {
      res.status(503).json({ error: "adb introuvable. Lance `npm run get-adb`." });
      return null;
    }
    return clientAdb;
  }

  // Renvoie le client ADB si la TV est prête, sinon répond avec une erreur.
  function exigerClient(res) {
    const client = exigerAdb(res);
    if (!client) return null;
    if (!session.serial) {
      res.status(409).json({ error: "TV non connectée. Connecte d'abord la TV." });
      return null;
    }
    return client;
  }

  app.get("/api/status", auth, (req, res) => {
    const candidats = listerIpv4().map((c) => ({
      nom: c.nom,
      adresse: c.adresse,
      virtuel: estVirtuelle(c.nom, c.adresse),
      sousReseauTv: config.tv.address ? memeSousReseau(c.adresse, config.tv.address) : false,
    }));
    res.json({
      connected: session.connecte && Boolean(session.serial),
      serial: session.serial,
      tvAddress: config.tv.address,
      mediaDir: config.mediaDir,
      adbFound: Boolean(clientAdb),
      lanIp: detecterIpLocale({ tvAddress: config.tv.address, lanHost: config.lanHost }),
      ipCandidates: candidats,
    });
  });

  app.post("/api/connect", auth, async (req, res) => {
    const client = exigerAdb(res);
    if (!client) return;
    const adresse = String(req.body.address || config.tv.address || "").trim();
    if (!adresse) return res.status(400).json({ error: "Adresse de la TV requise." });
    try {
      await client.connect(adresse);
      const devices = await client.devices();
      const cible =
        devices.find((d) => d.serial === adresse && d.state === "device") ||
        devices.find((d) => d.state === "device");
      if (!cible) {
        return res.status(502).json({ error: "TV non autorisée. Accepte « Autoriser le débogage » sur la TV." });
      }
      session.serial = cible.serial;
      session.connecte = true;
      config.tv.address = adresse.split(":")[0];
      config.tv.serial = cible.serial;
      sauver(config, cheminConfig);
      // Met en place la redirection inverse (best-effort) pour la lecture locale.
      try {
        await client.reverse(cible.serial, config.port, config.port);
      } catch {
        // reverse indisponible : /api/play retombera sur l'IP LAN.
      }
      res.json({ ok: true, serial: cible.serial });
    } catch (e) {
      res.status(502).json({ error: "Échec de connexion : " + e.message });
    }
  });

  app.post("/api/pair", auth, async (req, res) => {
    const client = exigerAdb(res);
    if (!client) return;
    const adresse = String(req.body.address || "").trim();
    const pairingPort = String(req.body.pairingPort || "").trim();
    const code = String(req.body.code || "").trim();
    const connectPort = String(req.body.connectPort || config.tv.connectPort || 5555);
    if (!adresse || !pairingPort || !code) {
      return res.status(400).json({ error: "adresse, pairingPort et code requis." });
    }
    try {
      await client.pair(`${adresse}:${pairingPort}`, code);
      await client.connect(`${adresse}:${connectPort}`);
      const devices = await client.devices();
      const cible = devices.find((d) => d.serial.startsWith(adresse) && d.state === "device");
      session.serial = cible ? cible.serial : `${adresse}:${connectPort}`;
      session.connecte = true;
      config.tv.address = adresse;
      config.tv.connectPort = Number(connectPort);
      config.tv.serial = session.serial;
      sauver(config, cheminConfig);
      res.json({ ok: true, serial: session.serial });
    } catch (e) {
      res.status(502).json({ error: "Échec de l'appairage : " + e.message });
    }
  });

  app.post("/api/type", auth, async (req, res) => {
    const client = exigerClient(res);
    if (!client) return;
    const texte = String(req.body.text ?? "");
    if (texte.length === 0) return res.status(400).json({ error: "Texte vide." });
    if (texte.length > 500) return res.status(400).json({ error: "Texte trop long (500 max)." });
    try {
      await client.type(session.serial, texte);
      res.json({ ok: true });
    } catch (e) {
      res.status(502).json({ error: "Échec d'écriture : " + e.message });
    }
  });

  app.post("/api/key", auth, async (req, res) => {
    const client = exigerClient(res);
    if (!client) return;
    const nom = String(req.body.key || "").toUpperCase();
    const code = TOUCHES.get(nom);
    if (!code) return res.status(400).json({ error: "Touche inconnue." });
    try {
      await client.key(session.serial, code);
      res.json({ ok: true });
    } catch (e) {
      res.status(502).json({ error: "Échec touche : " + e.message });
    }
  });

  app.post("/api/open", auth, async (req, res) => {
    const client = exigerClient(res);
    if (!client) return;
    const url = String(req.body.url || "").trim();
    if (!/^https?:\/\/\S+$/i.test(url)) return res.status(400).json({ error: "URL http(s) requise." });
    try {
      await client.openUrl(session.serial, url);
      res.json({ ok: true });
    } catch (e) {
      res.status(502).json({ error: "Échec ouverture : " + e.message });
    }
  });

  app.get("/api/files", auth, (req, res) => {
    try {
      res.json({ dir: config.mediaDir, fichiers: listerVideos(config.mediaDir) });
    } catch (e) {
      res.status(500).json({ error: "Lecture du dossier impossible : " + e.message });
    }
  });

  app.get("/api/browse", auth, (req, res) => {
    const brut = String(req.query.path || "").trim();
    if (brut && !isAbsolute(brut)) {
      return res.status(400).json({ error: "Chemin absolu requis." });
    }
    const cible = brut || config.mediaDir || homedir();
    let stats;
    try {
      stats = statSync(cible);
    } catch {
      return res.status(404).json({ error: "Dossier introuvable." });
    }
    if (!stats.isDirectory()) {
      return res.status(403).json({ error: "Ce n'est pas un dossier." });
    }
    let entrees;
    try {
      entrees = readdirSync(cible, { withFileTypes: true });
    } catch (e) {
      return res.status(403).json({ error: "Dossier illisible : " + e.message });
    }
    const dossiers = entrees
      .filter((e) => e.isDirectory())
      .map((e) => {
        const chemin = join(cible, e.name);
        return { nom: e.name, chemin, nbVideos: compterVideos(chemin) };
      })
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" }));
    const parent = dirname(cible);
    res.json({ chemin: cible, parent: parent === cible ? null : parent, dossiers });
  });

  // Valide un dossier puis l'enregistre comme dossier média. Réponse JSON adaptée.
  function appliquerMediaDir(res, valeur) {
    const mediaDir = String(valeur || "").trim();
    if (!mediaDir) return res.status(400).json({ error: "mediaDir requis." });
    if (!isAbsolute(mediaDir)) return res.status(400).json({ error: "Chemin absolu requis." });
    let stats;
    try {
      stats = statSync(mediaDir);
    } catch {
      return res.status(404).json({ error: "Dossier introuvable." });
    }
    if (!stats.isDirectory()) return res.status(403).json({ error: "Ce n'est pas un dossier." });
    config.mediaDir = mediaDir;
    sauver(config, cheminConfig);
    return res.json({ ok: true, mediaDir });
  }

  app.post("/api/settings", auth, (req, res) => {
    appliquerMediaDir(res, req.body.mediaDir);
  });

  // Ouvre le sélecteur de dossier natif (Windows) et enregistre le choix.
  app.post("/api/pick-folder", auth, async (req, res) => {
    try {
      const choix = await choisirDossier({ depart: config.mediaDir || "" });
      if (!choix || choix.cancelled) return res.json({ cancelled: true });
      return appliquerMediaDir(res, choix.mediaDir);
    } catch (e) {
      if (e instanceof DialogueNonSupporte || e.name === "DialogueNonSupporte") {
        return res.status(501).json({ error: e.message });
      }
      return res.status(500).json({ error: "Échec du sélecteur de dossier : " + e.message });
    }
  });

  // Hôte à annoncer à la TV pour lire un fichier.
  // - `lanHost` configuré : accès direct à cette IP (choix explicite).
  // - Sinon : tunnel `adb reverse` -> la TV lit sur 127.0.0.1 via le canal adb,
  //   ce qui contourne tout pare-feu entrant. Repli sur l'IP LAN si le tunnel
  //   échoue (adbd ancien, adb déconnecté...).
  async function hotePourTv(client, serial) {
    if (config.lanHost && String(config.lanHost).trim()) return String(config.lanHost).trim();
    try {
      await client.reverse(serial, config.port, config.port);
      return "127.0.0.1";
    } catch {
      return detecterIpLocale({ tvAddress: config.tv.address });
    }
  }

  app.post("/api/play", auth, async (req, res) => {
    const client = exigerClient(res);
    if (!client) return;
    const fichier = String(req.body.file || "");
    if (!fichier) return res.status(400).json({ error: "Fichier requis." });
    try {
      const id = encoderId(fichier);
      const hote = await hotePourTv(client, session.serial);
      const url = `http://${hote}:${config.port}/play/${id}?token=${encodeURIComponent(config.token)}`;
      await client.openUrl(session.serial, url);
      res.json({ ok: true, url });
    } catch (e) {
      res.status(502).json({ error: "Échec lecture : " + e.message });
    }
  });

  // Page lecteur ouverte sur la TV. Le token est repris pour construire l'URL du média.
  app.get("/play/:id", (req, res) => {
    const token = String(req.query.token || "");
    const id = String(req.params.id);
    res.type("html").send(
      `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Lecture</title>
<style>html,body{margin:0;height:100%;background:#000}video{width:100%;height:100%;object-fit:contain}</style>
</head><body><video controls autoplay playsinline src="/media/${id}?token=${encodeURIComponent(token)}"></video></body></html>`
    );
  });

  app.get("/media/:id", auth, (req, res) => {
    try {
      const chemin = resoudreCheminSur(config.mediaDir, req.params.id);
      res.sendFile(chemin, { headers: { "Cache-Control": "no-store" } });
    } catch (e) {
      if (e.message === "HORS_DOSSIER") return res.status(403).json({ error: "Fichier hors dossier." });
      res.status(404).json({ error: "Fichier introuvable." });
    }
  });

  return { app, session };
}

export function demarrer() {
  const cheminConfig = process.env.COMPANION_CONFIG || CHEMIN_CONFIG_PAR_DEFAUT;
  const config = chargerConfig(cheminConfig);
  if (process.env.COMPANION_PORT) config.port = Number(process.env.COMPANION_PORT);

  const cheminAdb = trouverAdb({ adbPath: config.adbPath });
  const clientAdb = cheminAdb ? creerClientAdb(cheminAdb) : null;
  const { app, session } = creerApp({ config, cheminConfig, clientAdb });

  app.listen(config.port, "0.0.0.0", async () => {
    console.log("Compagnon Lecteur TV démarré.");
    if (!cheminAdb) console.log("adb introuvable — lance `npm run get-adb`.");
    const ip = config.lanHost || detecterIpLocale({ tvAddress: config.tv.address });
    const cartes = listerIpv4().map((c) => `${c.adresse}${estVirtuelle(c.nom, c.adresse) ? " (virtuelle)" : ""}`);
    console.log(`IP annoncée à la TV : ${ip}`);
    if (cartes.length) console.log(`Cartes réseau détectées : ${cartes.join(", ")}`);
    const url = `http://${ip}:${config.port}/?token=${config.token}`;
    console.log(`Ouvre : ${url}`);
    // Confort : ouvre l'interface dans le navigateur par défaut du PC.
    // Désactivable avec COMPANION_NO_OPEN=1 (tests, CI, lancement silencieux).
    ouvrirNavigateur(url);
    if (clientAdb && config.tv.address) {
      try {
        await clientAdb.connect(config.tv.serial || `${config.tv.address}:${config.tv.connectPort}`);
        const devices = await clientAdb.devices();
        const cible = devices.find((d) => d.state === "device");
        if (cible) {
          session.serial = cible.serial;
          session.connecte = true;
          try {
            await clientAdb.reverse(cible.serial, config.port, config.port);
          } catch {
            // reverse indisponible : la lecture utilisera l'IP LAN.
          }
          console.log(`TV connectée : ${cible.serial}`);
        }
      } catch (e) {
        console.log("Reconnexion TV échouée : " + e.message);
      }
    }
  });
}

// Démarrage uniquement si exécuté directement (`node server.js`).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  demarrer();
}
