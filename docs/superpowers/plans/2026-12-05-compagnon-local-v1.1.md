# Compagnon local v1.1 — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Corriger l'IP annoncée à la TV (lecture locale), ajouter un navigateur de dossiers pour choisir le dossier média, et disposer la télécommande en croix.

**Architecture:** Ajout d'un module pur `lib/reseau.js` (sélection d'IP testable). Le serveur Express (`server.js`) l'utilise pour `/api/play` et `/api/status`, et expose deux routes (`/api/browse`, `/api/settings`). L'UI statique (`public/`) gagne un navigateur de dossiers et une télécommande CSS.

**Tech Stack:** Node.js (ESM), Express 4, Vitest, Supertest, HTML/CSS/JS vanilla.

**Worktree / branche :** `.worktrees/compagnon-local-v1` sur `feat/compagnon-local-v1`. Tous les chemins ci-dessous sont relatifs à la racine de ce worktree. `git config core.fileMode false` y est déjà activé (ignore le bruit de mode WSL).

---

## File Structure

- `companion/lib/reseau.js` *(créer)* — sélection de l'IP locale à annoncer à la TV.
- `companion/test/reseau.test.js` *(créer)* — tests du module ci-dessus.
- `companion/lib/config.js` *(modifier)* — ajoute `lanHost`.
- `companion/lib/media.js` *(modifier)* — ajoute `compterVideos`.
- `companion/server.js` *(modifier)* — IP dans `/api/play`, diagnostic dans `/api/status`, routes `/api/browse` et `/api/settings`, logs de démarrage.
- `companion/test/config.test.js`, `companion/test/media.test.js`, `companion/test/server.test.js` *(modifier)* — tests.
- `companion/test/browse.test.js` *(créer)* — tests des routes de navigation.
- `companion/public/index.html`, `app.js`, `app.css` *(modifier)* — navigateur de dossiers, télécommande, affichage IP.
- `companion/README.md` *(modifier)* — dépannage IP.

---

## Task 1: Module `reseau.js` (sélection d'IP)

**Files:**
- Create: `companion/lib/reseau.js`
- Create: `companion/test/reseau.test.js`

- [ ] **Step 1: Écrire le test qui échoue**

Créer `companion/test/reseau.test.js` :

```js
import { describe, it, expect } from "vitest";
import { listerIpv4, estVirtuelle, memeSousReseau, detecterIpLocale } from "../lib/reseau.js";

const INTERFACES = {
  "Wi-Fi": [{ family: "IPv4", address: "192.168.1.50", internal: false }],
  "vEthernet (WSL)": [{ family: "IPv4", address: "172.25.144.1", internal: false }],
  "Loopback": [{ family: "IPv4", address: "127.0.0.1", internal: true }],
};

describe("listerIpv4", () => {
  it("liste les IPv4 non internes", () => {
    const res = listerIpv4(INTERFACES).map((c) => c.adresse).sort();
    expect(res).toEqual(["172.25.144.1", "192.168.1.50"]);
  });
});

describe("estVirtuelle", () => {
  it("reconnaît une carte virtuelle par son nom", () => {
    expect(estVirtuelle("vEthernet (WSL)", "192.168.1.50")).toBe(true);
    expect(estVirtuelle("VirtualBox Host-Only", "192.168.56.1")).toBe(true);
  });
  it("reconnaît la plage 172.16/12", () => {
    expect(estVirtuelle("Ethernet", "172.25.144.1")).toBe(true);
    expect(estVirtuelle("Ethernet", "172.32.0.1")).toBe(false);
  });
  it("reconnaît link-local et loopback", () => {
    expect(estVirtuelle("Ethernet", "169.254.10.1")).toBe(true);
    expect(estVirtuelle("Ethernet", "127.0.0.1")).toBe(true);
  });
  it("laisse passer une carte LAN normale", () => {
    expect(estVirtuelle("Wi-Fi", "192.168.1.50")).toBe(false);
    expect(estVirtuelle("Ethernet", "10.0.0.12")).toBe(false);
  });
});

describe("memeSousReseau", () => {
  it("compare le /24", () => {
    expect(memeSousReseau("192.168.1.50", "192.168.1.42")).toBe(true);
    expect(memeSousReseau("192.168.2.50", "192.168.1.42")).toBe(false);
  });
});

describe("detecterIpLocale", () => {
  it("respecte l'override lanHost", () => {
    expect(detecterIpLocale({ lanHost: "10.9.9.9", interfaces: INTERFACES })).toBe("10.9.9.9");
  });
  it("choisit l'IP du même sous-réseau que la TV", () => {
    expect(detecterIpLocale({ tvAddress: "192.168.1.42", interfaces: INTERFACES })).toBe("192.168.1.50");
  });
  it("ignore les cartes virtuelles quand il n'y a pas de TV", () => {
    expect(detecterIpLocale({ interfaces: INTERFACES })).toBe("192.168.1.50");
  });
  it("préfère 192.168 à 10", () => {
    const ifs = {
      "Ethernet": [{ family: "IPv4", address: "10.0.0.12", internal: false }],
      "Wi-Fi": [{ family: "IPv4", address: "192.168.1.50", internal: false }],
    };
    expect(detecterIpLocale({ interfaces: ifs })).toBe("192.168.1.50");
  });
  it("retombe sur 127.0.0.1 s'il n'y a aucune IP", () => {
    expect(detecterIpLocale({ interfaces: {} })).toBe("127.0.0.1");
  });
});
```

- [ ] **Step 2: Lancer le test pour vérifier l'échec**

Run: `cd companion && npx vitest run test/reseau.test.js`
Expected: FAIL — `Cannot find module '../lib/reseau.js'` (ou `detecterIpLocale is not a function`).

- [ ] **Step 3: Écrire l'implémentation**

Créer `companion/lib/reseau.js` :

```js
// Sélection de l'adresse IP locale à annoncer à la Fire TV.
import { networkInterfaces } from "node:os";

// Noms de cartes réseau virtuelles (Windows / Linux).
const NOMS_VIRTUELS = /(vEthernet|VirtualBox|VMware|Hyper-V|WSL|docker|br-|Loopback|Virtual)/i;

// Convertit "a.b.c.d" en entier 32 bits non signé, ou null si invalide.
function ipVersEntier(ip) {
  const parts = String(ip).split(".").map(Number);
  if (parts.length !== 4) return null;
  if (parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
}

// Vrai si la carte est virtuelle (par nom) ou l'IP dans une plage non routable.
export function estVirtuelle(nom, adresse) {
  if (NOMS_VIRTUELS.test(String(nom))) return true;
  const n = ipVersEntier(adresse);
  if (n === null) return true;
  const a = (n >>> 24) & 255;
  const b = (n >>> 16) & 255;
  if (a === 10) return false;
  if (a === 192 && b === 168) return false;
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 169 && b === 254) return true; // link-local
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64/10
  if (a === 127) return true; // loopback
  return false;
}

// Liste les IPv4 non internes : [{ nom, adresse }].
export function listerIpv4(interfaces = networkInterfaces()) {
  const res = [];
  for (const nom of Object.keys(interfaces)) {
    for (const net of interfaces[nom] || []) {
      const v4 = net.family === "IPv4" || net.family === 4;
      if (v4 && !net.internal) res.push({ nom, adresse: net.address });
    }
  }
  return res;
}

// Vrai si deux IPv4 partagent le même /24.
export function memeSousReseau(ip, cible) {
  const a = ipVersEntier(ip);
  const b = ipVersEntier(cible);
  if (a === null || b === null) return false;
  return (a & 0xffffff00) === (b & 0xffffff00);
}

function rangPreference(adresse) {
  if (adresse.startsWith("192.168.")) return 0;
  if (adresse.startsWith("10.")) return 1;
  return 2;
}

// Choisit l'IP à annoncer à la TV.
export function detecterIpLocale({ tvAddress = null, lanHost = null, interfaces = networkInterfaces() } = {}) {
  if (lanHost && String(lanHost).trim()) return String(lanHost).trim();

  const candidats = listerIpv4(interfaces);

  if (tvAddress) {
    const proche = candidats.find((c) => memeSousReseau(c.adresse, tvAddress));
    if (proche) return proche.adresse;
  }

  const nonVirtuelles = candidats.filter((c) => !estVirtuelle(c.nom, c.adresse));
  const pool = nonVirtuelles.length ? nonVirtuelles : candidats;
  if (pool.length) {
    return pool
      .slice()
      .sort((x, y) => rangPreference(x.adresse) - rangPreference(y.adresse))[0].adresse;
  }
  return "127.0.0.1";
}
```

- [ ] **Step 4: Lancer le test pour vérifier le succès**

Run: `cd companion && npx vitest run test/reseau.test.js`
Expected: PASS — 9 tests verts.

- [ ] **Step 5: Commit**

```bash
git add companion/lib/reseau.js companion/test/reseau.test.js
git -c user.name="OpenCode" -c user.email="opencode@local" commit -m "feat(companion): module de détection d'IP locale pour la TV"
```

---

## Task 2: `lanHost` en config + IP dans `/api/play` et `/api/status`

**Files:**
- Modify: `companion/lib/config.js`
- Modify: `companion/server.js`
- Modify: `companion/test/config.test.js`
- Modify: `companion/test/server.test.js`

- [ ] **Step 1: Ajouter le test config qui échoue**

Dans `companion/test/config.test.js`, à la fin du `describe("valeursParDefaut", ...)`, ajouter :

```js
  it("expose lanHost par défaut à null", () => {
    expect(valeursParDefaut().lanHost).toBeNull();
  });
```

- [ ] **Step 2: Ajouter le test serveur qui échoue**

Dans `companion/test/server.test.js`, à la fin du fichier, ajouter :

```js
describe("lecture locale", () => {
  it("construit l'URL média avec l'IP annoncée à la TV", async () => {
    config.lanHost = "192.168.1.50";
    writeFileSync(join(dossier, "film.mp4"), "x");
    await request(app).post(`/api/connect?token=${config.token}`).send({ address: "192.168.1.42:5555" }).expect(200);
    await request(app).post(`/api/play?token=${config.token}`).send({ file: "film.mp4" }).expect(200);
    const appel = fakeAdb.appels.at(-1);
    expect(appel[0]).toBe("openUrl");
    expect(appel[2]).toMatch(/^http:\/\/192\.168\.1\.50:8090\/play\//);
  });
});
```

- [ ] **Step 3: Lancer les tests pour vérifier l'échec**

Run: `cd companion && npx vitest run test/config.test.js test/server.test.js`
Expected: FAIL — `valeursParDefaut().lanHost` est `undefined`, et l'URL `openUrl` contient une autre IP.

- [ ] **Step 4: Modifier `config.js`**

Dans `companion/lib/config.js`, ajouter `lanHost` aux valeurs par défaut :

```js
export function valeursParDefaut() {
  return {
    token: genererToken(),
    port: 8090,
    lanHost: null,
    mediaDir: join(homedir(), "Videos"),
    adbPath: null,
    tv: { address: null, connectPort: 5555, serial: null },
  };
}
```

- [ ] **Step 5: Importer `reseau.js` dans `server.js`**

Dans `companion/server.js`, après la ligne d'import de `media.js`, ajouter :

```js
import { detecterIpLocale, listerIpv4, estVirtuelle, memeSousReseau } from "./lib/reseau.js";
```

- [ ] **Step 6: Utiliser l'IP détectée dans `/api/play`**

Dans `companion/server.js`, remplacer le corps de la route `/api/play` par :

```js
  app.post("/api/play", auth, async (req, res) => {
    const client = exigerClient(res);
    if (!client) return;
    const fichier = String(req.body.file || "");
    if (!fichier) return res.status(400).json({ error: "Fichier requis." });
    try {
      const id = encoderId(fichier);
      const hote = config.lanHost || detecterIpLocale({ tvAddress: config.tv.address });
      const url = `http://${hote}:${config.port}/play/${id}?token=${encodeURIComponent(config.token)}`;
      await client.openUrl(session.serial, url);
      res.json({ ok: true, url });
    } catch (e) {
      res.status(502).json({ error: "Échec lecture : " + e.message });
    }
  });
```

- [ ] **Step 7: Enrichir `/api/status`**

Dans `companion/server.js`, remplacer la route `/api/status` par :

```js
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
```

- [ ] **Step 8: Logger l'IP au démarrage**

Dans `companion/server.js`, dans `demarrer()`, remplacer le bloc `app.listen(...)` par :

```js
  app.listen(config.port, "0.0.0.0", async () => {
    console.log("Compagnon Lecteur TV démarré.");
    if (!cheminAdb) console.log("adb introuvable — lance `npm run get-adb`.");
    const ip = config.lanHost || detecterIpLocale({ tvAddress: config.tv.address });
    const cartes = listerIpv4().map((c) => `${c.adresse}${estVirtuelle(c.nom, c.adresse) ? " (virtuelle)" : ""}`);
    console.log(`IP annoncée à la TV : ${ip}`);
    if (cartes.length) console.log(`Cartes réseau détectées : ${cartes.join(", ")}`);
    console.log(`Ouvre : http://${ip}:${config.port}/?token=${config.token}`);
    if (clientAdb && config.tv.address) {
      try {
        await clientAdb.connect(config.tv.serial || `${config.tv.address}:${config.tv.connectPort}`);
        const devices = await clientAdb.devices();
        const cible = devices.find((d) => d.state === "device");
        if (cible) {
          session.serial = cible.serial;
          session.connecte = true;
          console.log(`TV connectée : ${cible.serial}`);
        }
      } catch (e) {
        console.log("Reconnexion TV échouée : " + e.message);
      }
    }
  });
```

- [ ] **Step 9: Lancer les tests pour vérifier le succès**

Run: `cd companion && npx vitest run test/config.test.js test/server.test.js`
Expected: PASS.

- [ ] **Step 10: Commit**

```bash
git add companion/lib/config.js companion/server.js companion/test/config.test.js companion/test/server.test.js
git -c user.name="OpenCode" -c user.email="opencode@local" commit -m "fix(companion): annoncer à la TV l'IP du bon sous-réseau"
```

---

## Task 3: `compterVideos` dans `media.js`

**Files:**
- Modify: `companion/lib/media.js`
- Modify: `companion/test/media.test.js`

- [ ] **Step 1: Écrire le test qui échoue**

Dans `companion/test/media.test.js`, modifier l'import pour ajouter `compterVideos` :

```js
import { listerVideos, encoderId, decoderId, resoudreCheminSur, compterVideos } from "../lib/media.js";
```

Puis ajouter, à la fin du fichier :

```js
describe("compterVideos", () => {
  it("compte les vidéos à la racine du dossier (profondeur 1)", () => {
    writeFileSync(join(dossier, "a.mp4"), "x");
    writeFileSync(join(dossier, "b.mkv"), "x");
    writeFileSync(join(dossier, "c.txt"), "x");
    mkdirSync(join(dossier, "sub"));
    writeFileSync(join(dossier, "sub", "d.mp4"), "x");
    expect(compterVideos(dossier)).toBe(2);
  });
  it("renvoie 0 pour un dossier absent", () => {
    expect(compterVideos(join(dossier, "absent"))).toBe(0);
  });
});
```

- [ ] **Step 2: Lancer le test pour vérifier l'échec**

Run: `cd companion && npx vitest run test/media.test.js`
Expected: FAIL — `compterVideos is not a function`.

- [ ] **Step 3: Écrire l'implémentation**

Dans `companion/lib/media.js`, ajouter à la fin :

```js
// Compte les vidéos directement dans un dossier (profondeur 1).
export function compterVideos(dossier) {
  try {
    return readdirSync(dossier, { withFileTypes: true })
      .filter((e) => e.isFile() && EXTENSIONS_VIDEO.has(extname(e.name).toLowerCase()))
      .length;
  } catch {
    return 0;
  }
}
```

- [ ] **Step 4: Lancer le test pour vérifier le succès**

Run: `cd companion && npx vitest run test/media.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add companion/lib/media.js companion/test/media.test.js
git -c user.name="OpenCode" -c user.email="opencode@local" commit -m "feat(companion): compter les vidéos d'un dossier"
```

---

## Task 4: Routes `/api/browse` et `/api/settings`

**Files:**
- Modify: `companion/server.js`
- Create: `companion/test/browse.test.js`

- [ ] **Step 1: Écrire le test qui échoue**

Créer `companion/test/browse.test.js` :

```js
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import request from "supertest";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { creerApp } from "../server.js";

let racine;
let dossier;
let config;
let app;
let sauvegardes;

beforeEach(() => {
  racine = mkdtempSync(join(tmpdir(), "companion-browse-"));
  dossier = join(racine, "media");
  mkdirSync(dossier);
  mkdirSync(join(dossier, "vacances"));
  mkdirSync(join(dossier, "series"));
  writeFileSync(join(dossier, "film.mp4"), "x");
  writeFileSync(join(dossier, "series", "ep1.mkv"), "x");
  writeFileSync(join(dossier, "series", "ep2.mp4"), "x");
  config = {
    token: "t".repeat(32),
    port: 8090,
    lanHost: null,
    mediaDir: dossier,
    adbPath: null,
    tv: { address: null, connectPort: 5555, serial: null },
  };
  sauvegardes = [];
  ({ app } = creerApp({
    config,
    cheminConfig: join(racine, "config.json"),
    clientAdb: null,
    sauver: (c) => sauvegardes.push({ ...c }),
  }));
});
afterEach(() => {
  rmSync(racine, { recursive: true, force: true });
});

describe("/api/browse", () => {
  it("sans path, part du dossier média et liste les sous-dossiers triés", async () => {
    const r = await request(app).get(`/api/browse?token=${config.token}`).expect(200);
    expect(r.body.chemin).toBe(dossier);
    expect(r.body.dossiers.map((d) => d.nom)).toEqual(["series", "vacances"]);
  });

  it("compte les vidéos de chaque sous-dossier", async () => {
    const r = await request(app).get(`/api/browse?token=${config.token}`).expect(200);
    expect(r.body.dossiers.find((d) => d.nom === "series").nbVideos).toBe(2);
    expect(r.body.dossiers.find((d) => d.nom === "vacances").nbVideos).toBe(0);
  });

  it("renvoie le dossier parent", async () => {
    const r = await request(app)
      .get(`/api/browse?token=${config.token}&path=${encodeURIComponent(join(dossier, "series"))}`)
      .expect(200);
    expect(r.body.parent).toBe(dossier);
  });

  it("refuse un chemin relatif", async () => {
    await request(app).get(`/api/browse?token=${config.token}&path=series`).expect(400);
  });

  it("renvoie 404 si le dossier n'existe pas", async () => {
    await request(app)
      .get(`/api/browse?token=${config.token}&path=${encodeURIComponent(join(dossier, "absent"))}`)
      .expect(404);
  });

  it("renvoie 403 si ce n'est pas un dossier", async () => {
    await request(app)
      .get(`/api/browse?token=${config.token}&path=${encodeURIComponent(join(dossier, "film.mp4"))}`)
      .expect(403);
  });

  it("exige un token", async () => {
    await request(app).get("/api/browse").expect(401);
  });
});

describe("/api/settings", () => {
  it("enregistre un dossier valide", async () => {
    const nouveau = join(racine, "autres");
    mkdirSync(nouveau);
    const r = await request(app)
      .post(`/api/settings?token=${config.token}`)
      .send({ mediaDir: nouveau })
      .expect(200);
    expect(r.body.mediaDir).toBe(nouveau);
    expect(config.mediaDir).toBe(nouveau);
    expect(sauvegardes.length).toBe(1);
  });

  it("refuse un dossier inexistant", async () => {
    await request(app)
      .post(`/api/settings?token=${config.token}`)
      .send({ mediaDir: join(racine, "absent") })
      .expect(404);
  });

  it("refuse un chemin relatif", async () => {
    await request(app)
      .post(`/api/settings?token=${config.token}`)
      .send({ mediaDir: "media" })
      .expect(400);
  });
});
```

- [ ] **Step 2: Lancer le test pour vérifier l'échec**

Run: `cd companion && npx vitest run test/browse.test.js`
Expected: FAIL — `/api/browse` renvoie 404 (route inexistante).

- [ ] **Step 3: Ajouter les imports manquants dans `server.js`**

Dans `companion/server.js`, remplacer le haut du fichier :

```js
import express from "express";
import { networkInterfaces } from "node:os";
import { dirname, join } from "node:path";
```

par :

```js
import express from "express";
import { readdirSync, statSync } from "node:fs";
import { networkInterfaces, homedir } from "node:os";
import { dirname, join, isAbsolute } from "node:path";
```

Puis remplacer :

```js
import { listerVideos, encoderId, resoudreCheminSur } from "./lib/media.js";
```

par :

```js
import { listerVideos, encoderId, resoudreCheminSur, compterVideos } from "./lib/media.js";
```

- [ ] **Step 4: Ajouter les deux routes**

Dans `companion/server.js`, juste après la route `/api/files`, ajouter :

```js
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

  app.post("/api/settings", auth, (req, res) => {
    const mediaDir = String(req.body.mediaDir || "").trim();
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
    res.json({ ok: true, mediaDir });
  });
```

- [ ] **Step 5: Lancer les tests pour vérifier le succès**

Run: `cd companion && npx vitest run test/browse.test.js`
Expected: PASS — 10 tests verts.

- [ ] **Step 6: Commit**

```bash
git add companion/server.js companion/test/browse.test.js
git -c user.name="OpenCode" -c user.email="opencode@local" commit -m "feat(companion): navigation de dossiers et enregistrement du dossier média"
```

---

## Task 5: UI — navigateur de dossiers

**Files:**
- Modify: `companion/public/index.html`
- Modify: `companion/public/app.js`
- Modify: `companion/public/app.css`

- [ ] **Step 1: Ajouter la section HTML**

Dans `companion/public/index.html`, juste **avant** la section `<section class="bloc">` de « Fichiers locaux », insérer :

```html
    <section class="bloc">
      <h2>Dossier des vidéos</h2>
      <p id="chemin-dossier" class="chemin"></p>
      <div class="ligne">
        <button id="dossier-parent" class="secondaire">⬆ Dossier parent</button>
        <button id="choisir-dossier" class="primaire">Choisir ce dossier</button>
      </div>
      <ul id="sous-dossiers" class="fichiers"></ul>
    </section>
```

- [ ] **Step 2: Ajouter la logique JS**

Dans `companion/public/app.js`, juste après la fonction `chargerFichiers`, ajouter :

```js
let cheminCourant = null;
let parentCourant = null;

async function ouvrirDossier(chemin) {
  const liste = $("sous-dossiers");
  if (liste) liste.innerHTML = "";
  try {
    const q = chemin ? "?path=" + encodeURIComponent(chemin) : "";
    const r = await api("/api/browse" + q);
    cheminCourant = r.chemin;
    parentCourant = r.parent;
    $("chemin-dossier").textContent = r.chemin;
    $("dossier-parent").disabled = !r.parent;
    for (const d of r.dossiers) {
      const li = document.createElement("li");
      const bouton = document.createElement("button");
      const pluriel = d.nbVideos > 1 ? "s" : "";
      bouton.textContent = `${d.nom}  (${d.nbVideos} vidéo${pluriel})`;
      bouton.addEventListener("click", () => ouvrirDossier(d.chemin));
      li.appendChild(bouton);
      liste.appendChild(li);
    }
    if (r.dossiers.length === 0) dire("Aucun sous-dossier ici.", false);
  } catch (e) {
    dire(e.message, false);
  }
}

$("dossier-parent").addEventListener("click", () => {
  if (parentCourant) ouvrirDossier(parentCourant);
});

$("choisir-dossier").addEventListener("click", async () => {
  if (!cheminCourant) return;
  try {
    await api("/api/settings", { method: "POST", body: JSON.stringify({ mediaDir: cheminCourant }) });
    dire("Dossier enregistré : " + cheminCourant, true);
    rafraichirStatut();
    chargerFichiers();
  } catch (e) {
    dire(e.message, false);
  }
});
```

Puis, dans le bloc final `if (!token) { ... } else { ... }`, ajouter l'appel initial :

```js
if (!token) {
  statut.textContent = "❌ Token manquant. Rouvre l'URL affichée dans le terminal du compagnon.";
} else {
  rafraichirStatut();
  chargerFichiers();
  ouvrirDossier();
  setInterval(rafraichirStatut, 5000);
}
```

- [ ] **Step 3: Ajouter les styles**

Dans `companion/public/app.css`, ajouter à la fin :

```css
.chemin { font-family: ui-monospace, Consolas, monospace; font-size: .85rem; word-break: break-all; opacity: .85; margin: 0 0 10px; }
button:disabled { opacity: .4; cursor: not-allowed; }
```

- [ ] **Step 4: Vérifier la syntaxe JS et lancer la suite**

Run: `cd companion && node --check public/app.js && npx vitest run`
Expected: `app.js` syntaxe OK, et toute la suite passe.

- [ ] **Step 5: Commit**

```bash
git add companion/public/index.html companion/public/app.js companion/public/app.css
git -c user.name="OpenCode" -c user.email="opencode@local" commit -m "feat(companion): navigateur de dossiers dans l'interface"
```

---

## Task 6: UI — télécommande en croix

**Files:**
- Modify: `companion/public/index.html`
- Modify: `companion/public/app.css`

- [ ] **Step 1: Remplacer le pavé HTML**

Dans `companion/public/index.html`, remplacer tout le bloc :

```html
      <div class="pave">
        <button data-key="HOME">⌂ Accueil</button>
        <button data-key="BACK">↩ Retour</button>
        <button data-key="ENTER">⏎ OK</button>
        <button data-key="DPAD_UP">▲</button>
        <button data-key="DPAD_LEFT">◀</button>
        <button data-key="DPAD_CENTER">OK</button>
        <button data-key="DPAD_RIGHT">▶</button>
        <button data-key="DPAD_DOWN">▼</button>
        <button data-key="MEDIA_REWIND">◀◀</button>
        <button data-key="MEDIA_PLAY_PAUSE">⏯</button>
        <button data-key="MEDIA_FORWARD">▶▶</button>
        <button data-key="VOLUME_DOWN">🔉</button>
        <button data-key="VOLUME_UP">🔊</button>
      </div>
```

par :

```html
      <div class="telecommande">
        <div class="rangee">
          <button data-key="HOME" class="rond">⌂<span>Accueil</span></button>
          <button data-key="BACK" class="rond">↩<span>Retour</span></button>
          <button data-key="MENU" class="rond">☰<span>Menu</span></button>
        </div>
        <div class="croix">
          <button data-key="DPAD_UP" class="rond haut">▲</button>
          <button data-key="DPAD_LEFT" class="rond gauche">◀</button>
          <button data-key="DPAD_CENTER" class="rond centre">OK</button>
          <button data-key="DPAD_RIGHT" class="rond droite">▶</button>
          <button data-key="DPAD_DOWN" class="rond bas">▼</button>
        </div>
        <div class="rangee">
          <button data-key="MEDIA_REWIND" class="rond">⏪</button>
          <button data-key="MEDIA_PLAY_PAUSE" class="rond">⏯</button>
          <button data-key="MEDIA_FORWARD" class="rond">⏩</button>
        </div>
        <div class="rangee vol">
          <button data-key="VOLUME_DOWN" class="rond">🔉</button>
          <button data-key="VOLUME_UP" class="rond">🔊</button>
        </div>
      </div>
```

- [ ] **Step 2: Remplacer les styles du pavé**

Dans `companion/public/app.css`, remplacer les règles :

```css
.pave { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.pave button { background: #1d1d27; color: #fff; }
```

par :

```css
.telecommande { display: grid; gap: 10px; max-width: 340px; margin: 0 auto; }
.rangee { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
.rangee.vol { grid-template-columns: repeat(2, 1fr); max-width: 66%; margin: 0 auto; }
.croix { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
.croix .haut { grid-column: 2; grid-row: 1; }
.croix .gauche { grid-column: 1; grid-row: 2; }
.croix .centre { grid-column: 2; grid-row: 2; }
.croix .droite { grid-column: 3; grid-row: 2; }
.croix .bas { grid-column: 2; grid-row: 3; }
.rond {
  aspect-ratio: 1 / 1; border-radius: 50%; background: #1d1d27; color: #fff;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  font-size: 1.5rem; padding: 0; line-height: 1.1;
}
.rond span { font-size: .65rem; opacity: .8; }
.rond.centre { background: #3b82f6; font-weight: 700; font-size: 1.1rem; }
```

- [ ] **Step 3: Vérifier et lancer la suite**

Run: `cd companion && npx vitest run`
Expected: PASS (aucun test ne concerne le CSS, mais on vérifie qu'aucun fichier n'est cassé).

- [ ] **Step 4: Commit**

```bash
git add companion/public/index.html companion/public/app.css
git -c user.name="OpenCode" -c user.email="opencode@local" commit -m "feat(companion): disposition de télécommande en croix"
```

---

## Task 7: UI — affichage de l'IP + dépannage README

**Files:**
- Modify: `companion/public/index.html`
- Modify: `companion/public/app.js`
- Modify: `companion/README.md`

- [ ] **Step 1: Ajouter un élément d'affichage d'IP**

Dans `companion/public/index.html`, dans la section « Fichiers locaux », après la ligne :

```html
      <p id="dossier" class="petit"></p>
```

ajouter :

```html
      <p id="ip-tv" class="petit"></p>
```

- [ ] **Step 2: Afficher l'IP dans `app.js`**

Dans `companion/public/app.js`, remplacer la fonction `rafraichirStatut` par :

```js
async function rafraichirStatut() {
  try {
    const s = await api("/api/status");
    statut.textContent = s.connected
      ? `✅ TV connectée (${s.serial})`
      : "⚠️ TV non connectée";
    statut.className = "statut " + (s.connected ? "ok" : "ko");
    $("dossier").textContent = "Dossier : " + s.mediaDir;
    if ($("ip-tv")) {
      let ligne = "IP annoncée à la TV : " + s.lanIp;
      const candidates = s.ipCandidates || [];
      const retenue = candidates.find((c) => c.adresse === s.lanIp);
      const suspecte = retenue && retenue.virtuel;
      const horsReseau = s.tvAddress && !(retenue && retenue.sousReseauTv);
      if (suspecte || horsReseau) {
        ligne += " ⚠️ (hors sous-réseau de la TV — définis « lanHost » dans config.json)";
      }
      $("ip-tv").textContent = ligne;
    }
  } catch (e) {
    statut.textContent = "❌ " + e.message;
    statut.className = "statut ko";
  }
}
```

- [ ] **Step 3: Documenter le dépannage**

Dans `companion/README.md`, après la section « Limite connue », ajouter :

```markdown
## Dépannage : « Ce site est inaccessible » sur la TV

Si la TV ouvre une adresse du type `http://172.x.x.x:8090/…` qui ne répond pas, le
compagnon a choisi une **carte réseau virtuelle** (Hyper-V, WSL, VirtualBox) au lieu de
votre IP LAN.

1. Regardez la ligne « IP annoncée à la TV » dans l'interface (ou au démarrage du serveur).
2. Elle doit être dans le même sous-réseau que la TV (ex. les deux en `192.168.1.x`).
3. Sinon, ouvrez `companion/config.json` et renseignez votre IP LAN :

   ```json
   { "lanHost": "192.168.1.50" }
   ```

4. Relancez le compagnon. La lecture locale doit alors démarrer sur la TV.
```

- [ ] **Step 4: Vérifier la syntaxe JS**

Run: `cd companion && node --check public/app.js`
Expected: `app.js` syntaxe OK (aucune sortie).

- [ ] **Step 5: Commit**

```bash
git add companion/public/index.html companion/public/app.js companion/README.md
git -c user.name="OpenCode" -c user.email="opencode@local" commit -m "feat(companion): afficher l'IP utilisée et documenter le dépannage"
```

---

## Task 8: Vérification de bout en bout

**Files:** aucun (vérification).

- [ ] **Step 1: Lancer toute la suite**

Run: `cd companion && npm test`
Expected: PASS — tous les fichiers verts (dont `reseau.test.js` et `browse.test.js`).

- [ ] **Step 2: Démarrage à blanc et diagnostic IP**

Run:
```bash
cd companion
rm -f /tmp/companion-v11.json
COMPANION_CONFIG=/tmp/companion-v11.json COMPANION_PORT=8096 node server.js > /tmp/companion-v11.log 2>&1 &
SPID=$!
for i in $(seq 1 40); do
  [ "$(curl -s -o /dev/null -w "%{http_code}" http://localhost:8096/api/status 2>/dev/null)" = "401" ] && break
  sleep 1
done
cat /tmp/companion-v11.log
TOKEN=$(node -e "console.log(require('/tmp/companion-v11.json').token)")
curl -s "http://localhost:8096/api/status?token=$TOKEN"; echo
kill $SPID 2>/dev/null; wait $SPID 2>/dev/null
```
Expected: le log affiche `IP annoncée à la TV : …` et `Cartes réseau détectées : … (virtuelle)…` ;
le JSON contient `lanIp` et `ipCandidates`.

- [ ] **Step 3: Commit final (si ajustements)**

```bash
git add -A companion
git -c user.name="OpenCode" -c user.email="opencode@local" commit -m "test(companion): vérification v1.1"
```

- [ ] **Step 4: Test réel sur la TV (à faire par l'utilisateur, sous Windows)**

1. `npm install` + `npm run get-adb` dans `companion/` (PowerShell Windows), puis `start.bat`.
2. Vérifier que l'IP affichée est bien l'IP LAN (pas `172.x`).
3. Connecter la TV, choisir le dossier média via « Dossier des vidéos », cliquer une vidéo → elle démarre sur la TV.
4. Tester la télécommande en croix (touches) et le clavier.

---

## Auto-évaluation du plan (couverture de la spec)

- §3 Volet A (détection d'IP) → Task 1 (module) + Task 2 (config, `/api/play`, `/api/status`, logs) + Task 7 (affichage UI) ✅
- §4 Volet B (navigateur de dossiers) → Task 3 (`compterVideos`) + Task 4 (routes) + Task 5 (UI) ✅
- §5 Volet C (télécommande) → Task 6 ✅
- §6 configuration (`lanHost`) → Task 2 ✅
- §7 erreurs (`400`/`403`/`404` browse, `404`/`400` settings) → Task 4 ✅
- §8 tests (`reseau`, `browse`, suite V1) → Tasks 1, 3, 4, 5, 8 ✅
