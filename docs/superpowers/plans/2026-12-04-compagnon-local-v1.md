# Compagnon local V1 — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construire un serveur compagnon local (Node.js, Windows) qui pilote la Fire TV en ADB (écriture de texte, touches, ouverture d'URL) et sert les fichiers vidéo locaux à la TV, avec une interface de commande accessible sur le réseau maison.

**Architecture:** Approche « mini-app locale » : le compagnon sert sa propre interface en HTTP sur le LAN (`http://IP_PC:8090`), évitant le blocage *mixed content*. Toute la logique ADB passe par l'outil officiel `adb` (Platform Tools auto-téléchargé), invoqué via `child_process`. Les fichiers vidéo sont servis avec support `Range` (avance/recul). Aucun fichier du site Netlify existant n'est modifié.

**Tech Stack:** Node.js ≥ 20, Express 4, Vitest (tests), Supertest (tests HTTP), `adb` officiel.

---

## Fichiers créés / modifiés

| Fichier | Responsabilité |
|---|---|
| `companion/package.json` | Dépendances et scripts du compagnon |
| `companion/lib/auth.js` | Génération + vérification du token (temps constant) |
| `companion/lib/config.js` | Chargement / sauvegarde de `config.json` |
| `companion/lib/escape.js` | Échappement du texte pour `adb shell` |
| `companion/lib/adb-locate.js` | Localisation de `adb` (config → `bin/` → PATH) |
| `companion/lib/adb.js` | Client ADB (pair, connect, type, key, openUrl) |
| `companion/lib/media.js` | Scan du dossier média + confinement des chemins |
| `companion/scripts/get-adb.mjs` | Téléchargement de Platform Tools |
| `companion/server.js` | App Express + routes + démarrage |
| `companion/public/index.html` | Interface de commande |
| `companion/public/app.js` | Logique de l'interface |
| `companion/public/app.css` | Styles de l'interface |
| `companion/start.bat` | Démarrage Windows |
| `companion/README.md` | Mode d'emploi |
| `.gitignore` (racine) | Ignorer config, bin, node_modules du compagnon |
| `companion/test/*.test.js` | Tests unitaires et d'intégration |

---

## Task 1: Scaffold du projet compagnon

**Files:**
- Create: `companion/package.json`
- Modify: `.gitignore`

- [ ] **Step 1: Créer le dossier et initialiser npm**

```bash
mkdir -p companion/lib companion/public companion/test companion/scripts
cd companion
npm init -y
npm pkg set name="lecteur-tv-companion" version="0.1.0" private=true type="module"
npm pkg set scripts.start="node server.js" scripts.get-adb="node scripts/get-adb.mjs" scripts.test="vitest run"
npm pkg set engines.node=">=20"
```

- [ ] **Step 2: Installer les dépendances**

```bash
npm install express
npm install -D vitest supertest
```

Expected : `added N packages`, un dossier `companion/node_modules/` apparaît, et `package.json` contient `express` en `dependencies`, `vitest`/`supertest` en `devDependencies`.

- [ ] **Step 3: Ajouter les entrées au `.gitignore` racine**

Ajouter à la fin de `.gitignore` (racine du dépôt) :

```
# Compagnon
companion/node_modules/
companion/config.json
companion/bin/
```

- [ ] **Step 4: Créer un test trivial pour vérifier la chaîne Vitest**

Créer `companion/test/smoke.test.js` :

```js
import { describe, it, expect } from "vitest";

describe("smoke", () => {
  it("vitest fonctionne", () => {
    expect(1 + 1).toBe(2);
  });
});
```

- [ ] **Step 5: Lancer les tests**

Run: `cd companion && npm test`
Expected: PASS — `1 passed`.

- [ ] **Step 6: Commit**

```bash
git add companion/package.json companion/package-lock.json companion/test/smoke.test.js .gitignore
git commit -m "chore(companion): scaffold projet npm + gitignore"
```

---

## Task 2: Token d'authentification (`lib/auth.js`)

**Files:**
- Create: `companion/lib/auth.js`
- Test: `companion/test/auth.test.js`

- [ ] **Step 1: Écrire le test qui échoue**

Créer `companion/test/auth.test.js` :

```js
import { describe, it, expect } from "vitest";
import { genererToken, verifierToken } from "../lib/auth.js";

describe("genererToken", () => {
  it("produit une chaîne de 32 caractères base64url", () => {
    const token = genererToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{32}$/);
  });

  it("produit des tokens différents à chaque appel", () => {
    expect(genererToken()).not.toBe(genererToken());
  });
});

describe("verifierToken", () => {
  it("accepte un token identique", () => {
    expect(verifierToken("abc123", "abc123")).toBe(true);
  });

  it("refuse un token différent de même longueur", () => {
    expect(verifierToken("abc123", "abc124")).toBe(false);
  });

  it("refuse un token de longueur différente", () => {
    expect(verifierToken("abc123", "abc")).toBe(false);
  });

  it("refuse une entrée vide ou non textuelle", () => {
    expect(verifierToken("abc", "")).toBe(false);
    expect(verifierToken("abc", undefined)).toBe(false);
    expect(verifierToken(null, "abc")).toBe(false);
  });
});
```

- [ ] **Step 2: Lancer le test pour vérifier l'échec**

Run: `cd companion && npx vitest run test/auth.test.js`
Expected: FAIL — `Failed to resolve import "../lib/auth.js"`.

- [ ] **Step 3: Écrire l'implémentation minimale**

Créer `companion/lib/auth.js` :

```js
import { randomBytes, timingSafeEqual } from "node:crypto";

// Génère un token de 32 caractères (24 octets en base64url).
export function genererToken() {
  return randomBytes(24).toString("base64url");
}

// Compare en temps constant pour éviter les attaques par mesure de temps.
export function verifierToken(attendu, fourni) {
  if (typeof attendu !== "string" || typeof fourni !== "string") return false;
  if (attendu.length === 0 || fourni.length === 0) return false;
  const a = Buffer.from(attendu, "utf8");
  const b = Buffer.from(fourni, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
```

- [ ] **Step 4: Lancer le test pour vérifier le succès**

Run: `cd companion && npx vitest run test/auth.test.js`
Expected: PASS — `6 passed`.

- [ ] **Step 5: Commit**

```bash
git add companion/lib/auth.js companion/test/auth.test.js
git commit -m "feat(companion): génération et vérification du token"
```

---

## Task 3: Configuration (`lib/config.js`)

**Files:**
- Create: `companion/lib/config.js`
- Test: `companion/test/config.test.js`

- [ ] **Step 1: Écrire le test qui échoue**

Créer `companion/test/config.test.js` :

```js
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chargerConfig, sauverConfig, valeursParDefaut } from "../lib/config.js";

let dossier;

beforeEach(() => {
  dossier = mkdtempSync(join(tmpdir(), "companion-cfg-"));
});
afterEach(() => {
  rmSync(dossier, { recursive: true, force: true });
});

describe("chargerConfig", () => {
  it("crée un config.json avec un token quand absent", () => {
    const chemin = join(dossier, "config.json");
    const config = chargerConfig(chemin);
    expect(existsSync(chemin)).toBe(true);
    expect(config.token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(config.port).toBe(8090);
    expect(config.tv.connectPort).toBe(5555);
  });

  it("relit un config.json existant sans régénérer le token", () => {
    const chemin = join(dossier, "config.json");
    const premier = chargerConfig(chemin);
    const second = chargerConfig(chemin);
    expect(second.token).toBe(premier.token);
  });

  it("fusionne les clés manquantes avec les valeurs par défaut", () => {
    const chemin = join(dossier, "config.json");
    sauverConfig({ token: "x".repeat(32), port: 9000 }, chemin);
    const config = chargerConfig(chemin);
    expect(config.port).toBe(9000);
    expect(config.tv.connectPort).toBe(5555);
  });
});

describe("valeursParDefaut", () => {
  it("contient un dossier média non vide", () => {
    expect(typeof valeursParDefaut().mediaDir).toBe("string");
    expect(valeursParDefaut().mediaDir.length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Lancer le test pour vérifier l'échec**

Run: `cd companion && npx vitest run test/config.test.js`
Expected: FAIL — module introuvable.

- [ ] **Step 3: Écrire l'implémentation**

Créer `companion/lib/config.js` :

```js
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { genererToken } from "./auth.js";

const ICI = dirname(fileURLToPath(import.meta.url));

// config.json vit à la racine du dossier companion/.
export const CHEMIN_CONFIG_PAR_DEFAUT = join(ICI, "..", "config.json");

export function valeursParDefaut() {
  return {
    token: genererToken(),
    port: 8090,
    mediaDir: join(homedir(), "Videos"),
    adbPath: null,
    tv: { address: null, connectPort: 5555, serial: null },
  };
}

export function chargerConfig(chemin = CHEMIN_CONFIG_PAR_DEFAUT) {
  const defauts = valeursParDefaut();
  if (!existsSync(chemin)) {
    sauverConfig(defauts, chemin);
    return defauts;
  }
  const brut = JSON.parse(readFileSync(chemin, "utf8"));
  return {
    ...defauts,
    ...brut,
    tv: { ...defauts.tv, ...(brut.tv || {}) },
  };
}

export function sauverConfig(config, chemin = CHEMIN_CONFIG_PAR_DEFAUT) {
  mkdirSync(dirname(chemin), { recursive: true });
  writeFileSync(chemin, JSON.stringify(config, null, 2) + "\n", "utf8");
}
```

- [ ] **Step 4: Lancer le test pour vérifier le succès**

Run: `cd companion && npx vitest run test/config.test.js`
Expected: PASS — `4 passed`.

- [ ] **Step 5: Commit**

```bash
git add companion/lib/config.js companion/test/config.test.js
git commit -m "feat(companion): chargement et sauvegarde de la configuration"
```

---

## Task 4: Échappement du texte shell (`lib/escape.js`)

**Files:**
- Create: `companion/lib/escape.js`
- Test: `companion/test/escape.test.js`

- [ ] **Step 1: Écrire le test qui échoue**

Créer `companion/test/escape.test.js` :

```js
import { describe, it, expect } from "vitest";
import { quoterShell, commandeInputText } from "../lib/escape.js";

describe("quoterShell", () => {
  it("entoure d'apostrophes", () => {
    expect(quoterShell("abc")).toBe("'abc'");
  });

  it("gère les espaces", () => {
    expect(quoterShell("a b")).toBe("'a b'");
  });

  it("échappe les apostrophes internes", () => {
    expect(quoterShell("l'ete")).toBe("'l'\\''ete'");
  });

  it("neutralise les métacaractères shell", () => {
    expect(quoterShell("a; rm -rf /")).toBe("'a; rm -rf /'");
  });

  it("gère une chaîne vide", () => {
    expect(quoterShell("")).toBe("''");
  });
});

describe("commandeInputText", () => {
  it("construit la commande complète", () => {
    expect(commandeInputText("hello world")).toBe("input text 'hello world'");
  });

  it("conserve les accents dans la chaîne (best-effort côté device)", () => {
    expect(commandeInputText("café")).toBe("input text 'café'");
  });
});
```

- [ ] **Step 2: Lancer le test pour vérifier l'échec**

Run: `cd companion && npx vitest run test/escape.test.js`
Expected: FAIL — module introuvable.

- [ ] **Step 3: Écrire l'implémentation**

Créer `companion/lib/escape.js` :

```js
// Quote un argument pour le shell du device Android.
// On entoure d'apostrophes et on échappe toute apostrophe interne.
export function quoterShell(arg) {
  return "'" + String(arg).replace(/'/g, "'\\''") + "'";
}

// Commande envoyée à `adb shell` pour écrire du texte dans le champ actif.
// Elle est transmise en UNE seule chaîne (voir lib/adb.js) pour que le shell
// du device la reçoive telle quelle.
export function commandeInputText(texte) {
  return "input text " + quoterShell(texte);
}
```

- [ ] **Step 4: Lancer le test pour vérifier le succès**

Run: `cd companion && npx vitest run test/escape.test.js`
Expected: PASS — `7 passed`.

- [ ] **Step 5: Commit**

```bash
git add companion/lib/escape.js companion/test/escape.test.js
git commit -m "feat(companion): échappement des commandes shell pour adb"
```

---

## Task 5: Localisation de `adb` (`lib/adb-locate.js`)

**Files:**
- Create: `companion/lib/adb-locate.js`
- Test: `companion/test/adb-locate.test.js`

- [ ] **Step 1: Écrire le test qui échoue**

Créer `companion/test/adb-locate.test.js` :

```js
import { describe, it, expect } from "vitest";
import { candidatsAdb, trouverAdb } from "../lib/adb-locate.js";

describe("candidatsAdb", () => {
  it("place adbPath en premier quand fourni", () => {
    const liste = candidatsAdb({ adbPath: "C:/adb.exe", platform: "win32" });
    expect(liste[0]).toBe("C:/adb.exe");
  });

  it("utilise adb.exe sous Windows et adb ailleurs", () => {
    expect(candidatsAdb({ platform: "win32" }).some((c) => c.endsWith("adb.exe"))).toBe(true);
    expect(candidatsAdb({ platform: "linux" }).some((c) => c.endsWith("/adb"))).toBe(true);
  });
});

describe("trouverAdb", () => {
  it("renvoie le premier candidat existant", () => {
    const existe = (c) => c === "C:/outils/adb.exe";
    const trouve = trouverAdb({
      adbPath: "C:/outils/adb.exe",
      platform: "win32",
      envPath: "",
      verifierExiste: existe,
    });
    expect(trouve).toBe("C:/outils/adb.exe");
  });

  it("trouve adb dans le PATH", () => {
    const existe = (c) => c === "C:/sdk/platform-tools/adb.exe";
    const trouve = trouverAdb({
      platform: "win32",
      envPath: "C:/windows;C:/sdk/platform-tools",
      verifierExiste: existe,
    });
    expect(trouve).toBe("C:/sdk/platform-tools/adb.exe");
  });

  it("renvoie null si rien n'existe", () => {
    expect(trouverAdb({ platform: "win32", envPath: "", verifierExiste: () => false })).toBe(null);
  });
});
```

- [ ] **Step 2: Lancer le test pour vérifier l'échec**

Run: `cd companion && npx vitest run test/adb-locate.test.js`
Expected: FAIL — module introuvable.

- [ ] **Step 3: Écrire l'implémentation**

Créer `companion/lib/adb-locate.js` :

```js
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ICI = dirname(fileURLToPath(import.meta.url));

// Ordre de recherche : adbPath explicite, puis bin/platform-tools, puis bin, puis PATH.
export function candidatsAdb({ adbPath = null, platform = process.platform } = {}) {
  const exe = platform === "win32" ? "adb.exe" : "adb";
  const liste = [];
  if (adbPath) liste.push(adbPath);
  liste.push(join(ICI, "..", "bin", "platform-tools", exe));
  liste.push(join(ICI, "..", "bin", exe));
  return liste;
}

export function trouverAdb({
  adbPath = null,
  platform = process.platform,
  envPath = process.env.PATH || "",
  verifierExiste = existsSync,
} = {}) {
  for (const candidat of candidatsAdb({ adbPath, platform })) {
    if (verifierExiste(candidat)) return candidat;
  }
  const exe = platform === "win32" ? "adb.exe" : "adb";
  const separateur = platform === "win32" ? ";" : ":";
  for (const dossier of envPath.split(separateur)) {
    if (!dossier) continue;
    const candidat = join(dossier, exe);
    if (verifierExiste(candidat)) return candidat;
  }
  return null;
}
```

- [ ] **Step 4: Lancer le test pour vérifier le succès**

Run: `cd companion && npx vitest run test/adb-locate.test.js`
Expected: PASS — `5 passed`.

- [ ] **Step 5: Commit**

```bash
git add companion/lib/adb-locate.js companion/test/adb-locate.test.js
git commit -m "feat(companion): localisation du binaire adb"
```

---

## Task 6: Client ADB (`lib/adb.js`)

**Files:**
- Create: `companion/lib/adb.js`
- Test: `companion/test/adb.test.js`

- [ ] **Step 1: Écrire le test qui échoue**

Créer `companion/test/adb.test.js` :

```js
import { describe, it, expect, vi } from "vitest";
import { creerClientAdb, parserDevices } from "../lib/adb.js";

describe("parserDevices", () => {
  it("ignore l'en-tête et parse les appareils", () => {
    const sortie = "List of devices attached\n192.168.1.42:5555\tdevice\n\n";
    expect(parserDevices(sortie)).toEqual([{ serial: "192.168.1.42:5555", state: "device" }]);
  });

  it("renvoie une liste vide si aucun appareil", () => {
    expect(parserDevices("List of devices attached\n\n")).toEqual([]);
  });
});

describe("creerClientAdb", () => {
  function fauxExec() {
    const appels = [];
    const exec = vi.fn(async (bin, args) => {
      appels.push({ bin, args });
      if (args[0] === "devices") return { stdout: "List of devices attached\n1.2.3.4:5555\tdevice\n" };
      return { stdout: "" };
    });
    return { exec, appels };
  }

  it("envoie la commande input text en UN seul argument shell", async () => {
    const { exec, appels } = fauxExec();
    const client = creerClientAdb("adb", exec);
    await client.type("1.2.3.4:5555", "bonjour tout le monde");
    expect(appels.at(-1).args).toEqual([
      "-s", "1.2.3.4:5555", "shell", "input text 'bonjour tout le monde'",
    ]);
  });

  it("envoie le keyevent numérique", async () => {
    const { exec, appels } = fauxExec();
    const client = creerClientAdb("adb", exec);
    await client.key("1.2.3.4:5555", 4);
    expect(appels.at(-1).args).toEqual(["-s", "1.2.3.4:5555", "shell", "input keyevent 4"]);
  });

  it("ouvre une URL en la quotant", async () => {
    const { exec, appels } = fauxExec();
    const client = creerClientAdb("adb", exec);
    await client.openUrl("1.2.3.4:5555", "https://ex.com/a?b=1");
    expect(appels.at(-1).args).toEqual([
      "-s", "1.2.3.4:5555", "shell",
      "am start -a android.intent.action.VIEW -d 'https://ex.com/a?b=1'",
    ]);
  });

  it("appaire puis connecte", async () => {
    const { exec, appels } = fauxExec();
    const client = creerClientAdb("adb", exec);
    await client.pair("1.2.3.4:37429", "ABCDEF");
    await client.connect("1.2.3.4:5555");
    expect(appels[0].args).toEqual(["pair", "1.2.3.4:37429", "ABCDEF"]);
    expect(appels[1].args).toEqual(["connect", "1.2.3.4:5555"]);
  });

  it("liste les appareils", async () => {
    const { exec } = fauxExec();
    const client = creerClientAdb("adb", exec);
    expect(await client.devices()).toEqual([{ serial: "1.2.3.4:5555", state: "device" }]);
  });
});
```

- [ ] **Step 2: Lancer le test pour vérifier l'échec**

Run: `cd companion && npx vitest run test/adb.test.js`
Expected: FAIL — module introuvable.

- [ ] **Step 3: Écrire l'implémentation**

Créer `companion/lib/adb.js` :

```js
import { execFile as execFileCb } from "node:child_process";
import { promisify } from "node:util";
import { commandeInputText, quoterShell } from "./escape.js";

const execFileAsync = promisify(execFileCb);

// Parse la sortie de `adb devices`.
export function parserDevices(sortie) {
  return sortie
    .split("\n")
    .slice(1)
    .map((ligne) => ligne.trim())
    .filter(Boolean)
    .map((ligne) => {
      const [serial, state] = ligne.split(/\s+/);
      return { serial, state };
    });
}

// Client ADB. `exec` est injectable pour les tests.
export function creerClientAdb(cheminAdb, exec = execFileAsync) {
  async function adb(args) {
    const { stdout } = await exec(cheminAdb, args, {
      windowsHide: true,
      maxBuffer: 10 * 1024 * 1024,
    });
    return stdout;
  }

  return {
    async pair(adresse, code) {
      await adb(["pair", adresse, code]);
    },
    async connect(adresse) {
      await adb(["connect", adresse]);
    },
    async devices() {
      return parserDevices(await adb(["devices"]));
    },
    // La commande shell est passée en UN seul argument pour ne pas être redécoupée.
    async type(serial, texte) {
      await adb(["-s", serial, "shell", commandeInputText(texte)]);
    },
    async key(serial, codeEvent) {
      await adb(["-s", serial, "shell", `input keyevent ${Number(codeEvent)}`]);
    },
    async openUrl(serial, url) {
      await adb([
        "-s", serial, "shell",
        `am start -a android.intent.action.VIEW -d ${quoterShell(url)}`,
      ]);
    },
  };
}
```

- [ ] **Step 4: Lancer le test pour vérifier le succès**

Run: `cd companion && npx vitest run test/adb.test.js`
Expected: PASS — `7 passed`.

- [ ] **Step 5: Commit**

```bash
git add companion/lib/adb.js companion/test/adb.test.js
git commit -m "feat(companion): client adb (pair, connect, type, key, openUrl)"
```

---

## Task 7: Gestion des médias (`lib/media.js`)

**Files:**
- Create: `companion/lib/media.js`
- Test: `companion/test/media.test.js`

- [ ] **Step 1: Écrire le test qui échoue**

Créer `companion/test/media.test.js` :

```js
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { listerVideos, encoderId, decoderId, resoudreCheminSur } from "../lib/media.js";

let dossier;

beforeEach(() => {
  dossier = mkdtempSync(join(tmpdir(), "companion-media-"));
});
afterEach(() => {
  rmSync(dossier, { recursive: true, force: true });
});

describe("listerVideos", () => {
  it("liste les vidéos, ignore les autres fichiers, descend dans les sous-dossiers", () => {
    writeFileSync(join(dossier, "film.mp4"), "x");
    writeFileSync(join(dossier, "notes.txt"), "x");
    mkdirSync(join(dossier, "series"));
    writeFileSync(join(dossier, "series", "ep1.mkv"), "x");
    const liste = listerVideos(dossier).map((f) => f.relatif).sort();
    expect(liste).toEqual(["film.mp4", "series/ep1.mkv"]);
  });

  it("renvoie une liste vide si le dossier n'existe pas", () => {
    expect(listerVideos(join(dossier, "absent"))).toEqual([]);
  });
});

describe("encoderId / decoderId", () => {
  it("fait un aller-retour", () => {
    expect(decoderId(encoderId("films/mon film.mp4"))).toBe("films/mon film.mp4");
  });
});

describe("resoudreCheminSur", () => {
  it("résout un chemin dans le dossier", () => {
    const id = encoderId("film.mp4");
    expect(resoudreCheminSur(dossier, id)).toBe(join(dossier, "film.mp4"));
  });

  it("refuse la traversée de répertoire", () => {
    const id = encoderId("../../secret.txt");
    expect(() => resoudreCheminSur(dossier, id)).toThrow("HORS_DOSSIER");
  });
});
```

- [ ] **Step 2: Lancer le test pour vérifier l'échec**

Run: `cd companion && npx vitest run test/media.test.js`
Expected: FAIL — module introuvable.

- [ ] **Step 3: Écrire l'implémentation**

Créer `companion/lib/media.js` :

```js
import { readdirSync, statSync } from "node:fs";
import { extname, join, relative, resolve, sep } from "node:path";

export const EXTENSIONS_VIDEO = new Set([
  ".mp4", ".m4v", ".webm", ".mkv", ".mov", ".avi", ".m3u8", ".mp3", ".m4a", ".aac",
]);

// Parcourt le dossier (récursif, borné) et liste les fichiers vidéo.
export function listerVideos(dossier, { profondeurMax = 4, max = 500 } = {}) {
  const resultats = [];

  function parcourir(dir, profondeur) {
    if (profondeur > profondeurMax || resultats.length >= max) return;
    let entrees;
    try {
      entrees = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entree of entrees) {
      if (resultats.length >= max) return;
      const complet = join(dir, entree.name);
      if (entree.isDirectory()) {
        parcourir(complet, profondeur + 1);
      } else if (entree.isFile() && EXTENSIONS_VIDEO.has(extname(entree.name).toLowerCase())) {
        resultats.push({
          nom: entree.name,
          relatif: relative(dossier, complet).split(sep).join("/"),
          taille: statSync(complet).size,
        });
      }
    }
  }

  parcourir(dossier, 0);
  return resultats;
}

export function encoderId(relatif) {
  return Buffer.from(relatif, "utf8").toString("base64url");
}

export function decoderId(id) {
  return Buffer.from(id, "base64url").toString("utf8");
}

// Résout l'id vers un chemin absolu, en refusant tout ce qui sort de baseDir.
export function resoudreCheminSur(baseDir, id) {
  const relatif = decoderId(id);
  const base = resolve(baseDir);
  const absolu = resolve(base, relatif);
  if (absolu !== base && !absolu.startsWith(base + sep)) {
    throw new Error("HORS_DOSSIER");
  }
  return absolu;
}
```

- [ ] **Step 4: Lancer le test pour vérifier le succès**

Run: `cd companion && npx vitest run test/media.test.js`
Expected: PASS — `5 passed`.

- [ ] **Step 5: Commit**

```bash
git add companion/lib/media.js companion/test/media.test.js
git commit -m "feat(companion): scan des médias et confinement des chemins"
```

---

## Task 8: Téléchargement de Platform Tools (`scripts/get-adb.mjs`)

**Files:**
- Create: `companion/scripts/get-adb.mjs`

Ce script n'a pas de test unitaire (dépend du réseau). Vérification manuelle.

- [ ] **Step 1: Écrire le script**

Créer `companion/scripts/get-adb.mjs` :

```js
// Télécharge Android Platform Tools et l'extrait dans companion/bin/platform-tools/.
import { createWriteStream } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pipeline } from "node:stream/promises";
import { spawnSync } from "node:child_process";

const ICI = dirname(fileURLToPath(import.meta.url));
const BIN = join(ICI, "..", "bin");
const ZIP = join(BIN, "platform-tools.zip");
const DEST = join(BIN, "platform-tools");

const URL_ZIP = "https://dl.google.com/android/repository/platform-tools-latest-windows.zip";

async function telecharger(url, vers) {
  const reponse = await fetch(url);
  if (!reponse.ok || !reponse.body) {
    throw new Error(`Téléchargement échoué : HTTP ${reponse.status}`);
  }
  await pipeline(reponse.body, createWriteStream(vers));
}

function extraire(zip, dest) {
  // `tar` est présent sur Windows 10+, Linux et macOS et lit les .zip.
  const r = spawnSync("tar", ["-xf", zip, "-C", dest], { stdio: "inherit" });
  if (r.status !== 0) throw new Error("Extraction échouée (tar).");
}

async function main() {
  await mkdir(BIN, { recursive: true });
  console.log("Téléchargement de Platform Tools…");
  await telecharger(URL_ZIP, ZIP);
  console.log("Extraction…");
  extraire(ZIP, BIN);
  await rm(ZIP, { force: true });
  console.log(`Terminé. adb est dans : ${DEST}`);
}

main().catch((e) => {
  console.error("Erreur : " + e.message);
  process.exit(1);
});
```

- [ ] **Step 2: Vérifier manuellement (Windows, plus tard)**

Run (PowerShell) : `cd C:\dev\11_MyTvPlayer\MyTvPlayer_app\companion && npm run get-adb`
Expected: `companion/bin/platform-tools/adb.exe` existe.

- [ ] **Step 3: Commit**

```bash
git add companion/scripts/get-adb.mjs
git commit -m "feat(companion): script de téléchargement de Platform Tools"
```

---

## Task 9: Serveur Express + routes (`server.js`)

**Files:**
- Create: `companion/server.js`
- Test: `companion/test/server.test.js`

- [ ] **Step 1: Écrire le test qui échoue**

Créer `companion/test/server.test.js` :

```js
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import request from "supertest";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { creerApp, TOUCHES } from "../server.js";
import { encoderId } from "../lib/media.js";

let dossier;
let config;
let fakeAdb;
let app;

function creerFakeAdb() {
  return {
    appels: [],
    async pair(a, c) { this.appels.push(["pair", a, c]); },
    async connect(a) { this.appels.push(["connect", a]); },
    async devices() { return [{ serial: "192.168.1.42:5555", state: "device" }]; },
    async type(s, t) { this.appels.push(["type", s, t]); },
    async key(s, k) { this.appels.push(["key", s, k]); },
    async openUrl(s, u) { this.appels.push(["openUrl", s, u]); },
  };
}

beforeEach(() => {
  dossier = mkdtempSync(join(tmpdir(), "companion-srv-"));
  config = {
    token: "t".repeat(32),
    port: 8090,
    mediaDir: dossier,
    adbPath: null,
    tv: { address: null, connectPort: 5555, serial: null },
  };
  fakeAdb = creerFakeAdb();
  ({ app } = creerApp({
    config,
    cheminConfig: join(dossier, "config.json"),
    clientAdb: fakeAdb,
    sauver: () => {},
  }));
});
afterEach(() => {
  rmSync(dossier, { recursive: true, force: true });
});

describe("authentification", () => {
  it("refuse /api/status sans token", async () => {
    await request(app).get("/api/status").expect(401);
  });

  it("accepte /api/status avec token en query", async () => {
    const r = await request(app).get(`/api/status?token=${config.token}`).expect(200);
    expect(r.body.adbFound).toBe(true);
  });

  it("accepte le token via Authorization Bearer", async () => {
    await request(app)
      .get("/api/status")
      .set("Authorization", `Bearer ${config.token}`)
      .expect(200);
  });
});

describe("touches", () => {
  it("accepte une touche connue après connexion", async () => {
    await request(app).post(`/api/connect?token=${config.token}`).send({ address: "192.168.1.42:5555" }).expect(200);
    await request(app).post(`/api/key?token=${config.token}`).send({ key: "BACK" }).expect(200);
    expect(fakeAdb.appels.at(-1)).toEqual(["key", "192.168.1.42:5555", TOUCHES.get("BACK")]);
  });

  it("refuse une touche inconnue quand connecté", async () => {
    await request(app).post(`/api/connect?token=${config.token}`).send({ address: "192.168.1.42:5555" }).expect(200);
    await request(app).post(`/api/key?token=${config.token}`).send({ key: "NUKE" }).expect(400);
  });
});

describe("clavier", () => {
  it("écrit du texte après connexion", async () => {
    await request(app).post(`/api/connect?token=${config.token}`).send({ address: "192.168.1.42:5555" }).expect(200);
    await request(app).post(`/api/type?token=${config.token}`).send({ text: "bonjour" }).expect(200);
    expect(fakeAdb.appels.at(-1)).toEqual(["type", "192.168.1.42:5555", "bonjour"]);
  });
});

describe("fichiers", () => {
  it("liste les vidéos du dossier média", async () => {
    writeFileSync(join(dossier, "film.mp4"), "x");
    const r = await request(app).get(`/api/files?token=${config.token}`).expect(200);
    expect(r.body.fichiers.map((f) => f.relatif)).toContain("film.mp4");
  });

  it("sert un fichier dans le dossier", async () => {
    writeFileSync(join(dossier, "film.mp4"), "contenu");
    const id = encoderId("film.mp4");
    const r = await request(app).get(`/media/${id}?token=${config.token}`).expect(200);
    expect(r.headers["content-length"]).toBe("7");
  });

  it("refuse un fichier hors dossier", async () => {
    const id = encoderId("../../secret.txt");
    await request(app).get(`/media/${id}?token=${config.token}`).expect(403);
  });

  it("renvoie 206 sur une requête Range", async () => {
    writeFileSync(join(dossier, "film.mp4"), "abcdefghij");
    const id = encoderId("film.mp4");
    const r = await request(app)
      .get(`/media/${id}?token=${config.token}`)
      .set("Range", "bytes=0-3")
      .expect(206);
    expect(r.headers["content-range"]).toBe("bytes 0-3/10");
  });
});
```

- [ ] **Step 2: Lancer le test pour vérifier l'échec**

Run: `cd companion && npx vitest run test/server.test.js`
Expected: FAIL — module introuvable.

- [ ] **Step 3: Écrire l'implémentation**

Créer `companion/server.js` :

```js
import express from "express";
import { networkInterfaces } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chargerConfig, sauverConfig, CHEMIN_CONFIG_PAR_DEFAUT } from "./lib/config.js";
import { verifierToken } from "./lib/auth.js";
import { trouverAdb } from "./lib/adb-locate.js";
import { creerClientAdb } from "./lib/adb.js";
import { listerVideos, encoderId, resoudreCheminSur } from "./lib/media.js";

const ICI = dirname(fileURLToPath(import.meta.url));

// Liste blanche des touches (code -> keyevent Android).
export const TOUCHES = new Map([
  ["BACK", 4], ["HOME", 3], ["ENTER", 66],
  ["DPAD_UP", 19], ["DPAD_DOWN", 20], ["DPAD_LEFT", 21], ["DPAD_RIGHT", 22], ["DPAD_CENTER", 23],
  ["DEL", 67], ["MENU", 82], ["MEDIA_PLAY_PAUSE", 85],
  ["MEDIA_REWIND", 89], ["MEDIA_FORWARD", 90], ["VOLUME_UP", 24], ["VOLUME_DOWN", 25],
]);

export function ipLocale() {
  const nets = networkInterfaces();
  for (const nom of Object.keys(nets)) {
    for (const net of nets[nom] || []) {
      if (net.family === "IPv4" && !net.internal) return net.address;
    }
  }
  return "127.0.0.1";
}

export function creerApp({ config, cheminConfig = CHEMIN_CONFIG_PAR_DEFAUT, clientAdb = null, sauver = sauverConfig }) {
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

  // Renvoie le client ADB si la TV est prête, sinon répond avec une erreur.
  function exigerClient(res) {
    if (!clientAdb) {
      res.status(503).json({ error: "adb introuvable. Lance `npm run get-adb`." });
      return null;
    }
    if (!session.serial) {
      res.status(409).json({ error: "TV non connectée. Connecte d'abord la TV." });
      return null;
    }
    return clientAdb;
  }

  app.get("/api/status", auth, (req, res) => {
    res.json({
      connected: session.connecte && Boolean(session.serial),
      serial: session.serial,
      tvAddress: config.tv.address,
      mediaDir: config.mediaDir,
      adbFound: Boolean(clientAdb),
    });
  });

  app.post("/api/connect", auth, async (req, res) => {
    const client = exigerClient(res);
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
      res.json({ ok: true, serial: cible.serial });
    } catch (e) {
      res.status(502).json({ error: "Échec de connexion : " + e.message });
    }
  });

  app.post("/api/pair", auth, async (req, res) => {
    const client = exigerClient(res);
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

  app.post("/api/play", auth, async (req, res) => {
    const client = exigerClient(res);
    if (!client) return;
    const fichier = String(req.body.file || "");
    if (!fichier) return res.status(400).json({ error: "Fichier requis." });
    try {
      const id = encoderId(fichier);
      const url = `http://${ipLocale()}:${config.port}/play/${id}?token=${encodeURIComponent(config.token)}`;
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
    console.log(`Ouvre : http://${ipLocale()}:${config.port}/?token=${config.token}`);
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
}

// Démarrage uniquement si exécuté directement (`node server.js`).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  demarrer();
}
```

- [ ] **Step 4: Lancer le test pour vérifier le succès**

Run: `cd companion && npx vitest run test/server.test.js`
Expected: PASS — `10 passed`.

- [ ] **Step 5: Commit**

```bash
git add companion/server.js companion/test/server.test.js
git commit -m "feat(companion): serveur express, routes API, page lecteur"
```

---

## Task 10: Interface de commande (`public/`)

**Files:**
- Create: `companion/public/index.html`
- Create: `companion/public/app.js`
- Create: `companion/public/app.css`

- [ ] **Step 1: Créer la page**

Créer `companion/public/index.html` :

```html
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#000000">
  <title>Compagnon TV</title>
  <link rel="stylesheet" href="app.css">
</head>
<body>
  <main class="carte">
    <h1>Compagnon TV</h1>
    <p id="statut" class="statut">Chargement…</p>

    <section class="bloc" id="bloc-connexion">
      <h2>Connexion à la TV</h2>
      <label for="adresse">Adresse IP de la Fire TV</label>
      <input id="adresse" type="text" inputmode="decimal" placeholder="192.168.1.42">
      <div class="ligne">
        <button id="connecter" class="primaire">Connecter (port 5555)</button>
        <button id="ouvrir-plan" class="secondaire">Appairer (sans fil)</button>
      </div>
      <div id="bloc-plan" class="sous-bloc cache">
        <p class="petit">Sur la TV : Options développeur → Débogage sans fil → « Appairer avec un code ».</p>
        <div class="ligne">
          <input id="pairPort" type="text" inputmode="numeric" placeholder="port d'appairage">
          <input id="pairCode" type="text" placeholder="code à 6 chiffres">
        </div>
        <button id="appairer" class="primaire">Appairer + connecter</button>
      </div>
    </section>

    <section class="bloc">
      <h2>Clavier</h2>
      <textarea id="texte" rows="2" placeholder="Écris ici, puis clique sur Envoyer…"></textarea>
      <div class="ligne">
        <button id="envoyer-texte" class="primaire">Envoyer le texte</button>
        <button id="backspace" class="secondaire">⌫ Retour arrière</button>
      </div>
    </section>

    <section class="bloc">
      <h2>Touches de la TV</h2>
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
    </section>

    <section class="bloc">
      <h2>Ouvrir une URL sur la TV</h2>
      <div class="ligne">
        <input id="url" type="text" placeholder="https://exemple.com/video.mp4">
        <button id="ouvrir-url" class="primaire">Ouvrir</button>
      </div>
    </section>

    <section class="bloc">
      <h2>Fichiers locaux</h2>
      <p id="dossier" class="petit"></p>
      <button id="rafraichir" class="secondaire">Rafraîchir la liste</button>
      <ul id="fichiers" class="fichiers"></ul>
    </section>

    <p id="message" class="message" aria-live="polite"></p>
  </main>
  <script src="app.js"></script>
</body>
</html>
```

- [ ] **Step 2: Créer la logique**

Créer `companion/public/app.js` :

```js
// ----- Compagnon TV : logique de l'interface -----
const params = new URLSearchParams(location.search);
const tokenEnUrl = params.get("token");
if (tokenEnUrl) {
  localStorage.setItem("companionToken", tokenEnUrl);
  history.replaceState(null, "", location.pathname);
}
const token = localStorage.getItem("companionToken") || "";

const $ = (id) => document.getElementById(id);
const statut = $("statut");
const message = $("message");

function dire(texte, ok) {
  message.textContent = texte;
  message.className = "message " + (ok ? "ok" : "ko");
}

async function api(chemin, options = {}) {
  const r = await fetch(chemin, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
  const corps = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(corps.error || `HTTP ${r.status}`);
  return corps;
}

async function rafraichirStatut() {
  try {
    const s = await api("/api/status");
    statut.textContent = s.connected
      ? `✅ TV connectée (${s.serial})`
      : "⚠️ TV non connectée";
    statut.className = "statut " + (s.connected ? "ok" : "ko");
    $("dossier").textContent = "Dossier : " + s.mediaDir;
  } catch (e) {
    statut.textContent = "❌ " + e.message;
    statut.className = "statut ko";
  }
}

$("connecter").addEventListener("click", async () => {
  const address = $("adresse").value.trim();
  try {
    const r = await api("/api/connect", { method: "POST", body: JSON.stringify({ address }) });
    dire("Connecté : " + r.serial, true);
    rafraichirStatut();
  } catch (e) { dire(e.message, false); }
});

$("ouvrir-plan").addEventListener("click", () => $("bloc-plan").classList.toggle("cache"));

$("appairer").addEventListener("click", async () => {
  try {
    const r = await api("/api/pair", {
      method: "POST",
      body: JSON.stringify({
        address: $("adresse").value.trim(),
        pairingPort: $("pairPort").value.trim(),
        code: $("pairCode").value.trim(),
      }),
    });
    dire("Appairé : " + r.serial, true);
    rafraichirStatut();
  } catch (e) { dire(e.message, false); }
});

$("envoyer-texte").addEventListener("click", async () => {
  try {
    await api("/api/type", { method: "POST", body: JSON.stringify({ text: $("texte").value }) });
    dire("Texte envoyé.", true);
  } catch (e) { dire(e.message, false); }
});

$("backspace").addEventListener("click", async () => {
  try {
    await api("/api/key", { method: "POST", body: JSON.stringify({ key: "DEL" }) });
  } catch (e) { dire(e.message, false); }
});

document.querySelectorAll("[data-key]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    try {
      await api("/api/key", { method: "POST", body: JSON.stringify({ key: btn.dataset.key }) });
    } catch (e) { dire(e.message, false); }
  });
});

$("ouvrir-url").addEventListener("click", async () => {
  try {
    await api("/api/open", { method: "POST", body: JSON.stringify({ url: $("url").value.trim() }) });
    dire("URL ouverte sur la TV.", true);
  } catch (e) { dire(e.message, false); }
});

async function chargerFichiers() {
  const liste = $("fichiers");
  liste.innerHTML = "";
  try {
    const r = await api("/api/files");
    for (const f of r.fichiers) {
      const li = document.createElement("li");
      const bouton = document.createElement("button");
      bouton.textContent = f.relatif;
      bouton.addEventListener("click", async () => {
        try {
          await api("/api/play", { method: "POST", body: JSON.stringify({ file: f.relatif }) });
          dire("Lecture lancée : " + f.nom, true);
        } catch (e) { dire(e.message, false); }
      });
      li.appendChild(bouton);
      liste.appendChild(li);
    }
    if (r.fichiers.length === 0) dire("Aucune vidéo trouvée dans le dossier.", false);
  } catch (e) { dire(e.message, false); }
}

$("rafraichir").addEventListener("click", chargerFichiers);

if (!token) {
  statut.textContent = "❌ Token manquant. Rouvre l'URL affichée dans le terminal du compagnon.";
} else {
  rafraichirStatut();
  chargerFichiers();
  setInterval(rafraichirStatut, 5000);
}
```

- [ ] **Step 3: Créer les styles**

Créer `companion/public/app.css` :

```css
* { box-sizing: border-box; }
body {
  margin: 0;
  background: #0b0b0f;
  color: #f2f2f2;
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
}
.carte { max-width: 720px; margin: 0 auto; padding: 20px 14px 60px; }
h1 { font-size: 1.6rem; }
h2 { font-size: 1.1rem; margin: 0 0 10px; }
.cache { display: none !important; }
.statut { padding: 10px 14px; border-radius: 10px; background: #16161d; }
.statut.ok { color: #4ade80; }
.statut.ko { color: #f87171; }
.bloc { background: #12121a; border: 1px solid #23232f; border-radius: 14px; padding: 16px; margin-top: 16px; }
label { display: block; margin-bottom: 6px; opacity: .85; }
input, textarea {
  width: 100%; padding: 12px; font-size: 1rem; background: #0b0b12;
  color: #f2f2f2; border: 1px solid #333; border-radius: 10px; font-family: inherit;
}
.ligne { display: flex; gap: 10px; margin-top: 10px; flex-wrap: wrap; }
.ligne input { flex: 1; min-width: 140px; }
.sous-bloc { margin-top: 12px; border-top: 1px dashed #333; padding-top: 12px; }
button { font-size: 1rem; padding: 12px 16px; border-radius: 10px; border: 2px solid transparent; cursor: pointer; }
.primaire { background: #3b82f6; color: #fff; }
.secondaire { background: #27272f; color: #fff; }
button:focus-visible { outline: none; border-color: #fff; box-shadow: 0 0 0 3px rgba(255,255,255,.35); }
.pave { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.pave button { background: #1d1d27; color: #fff; }
.fichiers { list-style: none; padding: 0; margin: 12px 0 0; }
.fichiers li { margin-bottom: 8px; }
.fichiers button { width: 100%; text-align: left; background: #1d1d27; color: #fff; }
.petit { font-size: .85rem; opacity: .7; }
.message { margin-top: 16px; min-height: 1.5em; }
.message.ok { color: #4ade80; }
.message.ko { color: #f87171; }
```

- [ ] **Step 4: Vérification manuelle**

Run (pendant que le serveur tourne) : ouvrir `http://localhost:8090/?token=<token>` dans un navigateur.
Expected : la page s'affiche, le statut apparaît, les boutons n'échouent pas (même sans TV).

- [ ] **Step 5: Commit**

```bash
git add companion/public
git commit -m "feat(companion): interface de commande (clavier, touches, URL, fichiers)"
```

---

## Task 11: Démarrage Windows et documentation

**Files:**
- Create: `companion/start.bat`
- Create: `companion/README.md`
- Modify: `README.md` (racine) — ajouter une section « Compagnon local »

- [ ] **Step 1: Créer `start.bat`**

Créer `companion/start.bat` :

```bat
@echo off
cd /d "%~dp0"
if not exist node_modules (
  echo Installation des dependances...
  call npm install
)
if not exist bin\platform-tools\adb.exe (
  echo Telechargement de adb...
  call npm run get-adb
)
call npm start
pause
```

- [ ] **Step 2: Créer `companion/README.md`**

Créer `companion/README.md` :

```markdown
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
```

- [ ] **Step 3: Ajouter la section au README racine**

Ajouter à la fin de `README.md` (racine) :

```markdown
## Compagnon local (optionnel, réseau maison)

Un serveur local (`companion/`) permet de piloter la TV en ADB (clavier distant, touches,
ouverture d'URL) et de lire tes fichiers vidéo locaux. Voir `companion/README.md`.
L'application Netlify ci-dessus reste utilisable pour envoyer un lien depuis l'extérieur.
```

- [ ] **Step 4: Commit**

```bash
git add companion/start.bat companion/README.md README.md
git commit -m "docs(companion): démarrage Windows et mode d'emploi"
```

---

## Task 12: Vérification de bout en bout et lancement complet des tests

**Files:** aucun (vérification)

- [ ] **Step 1: Lancer toute la suite de tests**

Run: `cd companion && npm test`
Expected: PASS — tous les fichiers verts (`smoke`, `auth`, `config`, `escape`, `adb-locate`, `adb`, `media`, `server`).

- [ ] **Step 2: Démarrage à blanc du serveur**

Run: `cd companion && COMPANION_CONFIG=/tmp/companion-test.json node server.js` (Linux/WSL) — ou sous Windows : `set COMPANION_CONFIG=%TEMP%\companion-test.json && npm start`.
Expected: affiche `Compagnon Lecteur TV démarré.` et une URL avec token. Aucun crash.

- [ ] **Step 3: Vérifier l'authentification par HTTP**

Run: `curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8090/api/status`
Expected: `401`.

Run: `curl -s http://localhost:8090/api/status?token=<TOKEN>` (avec le token affiché)
Expected: JSON avec `"connected":false` et `"adbFound"` selon que adb est présent.

- [ ] **Step 4: Test manuel avec la vraie Fire TV (à faire par l'utilisateur)**

1. Activer le débogage ADB sur la TV.
2. `start.bat` sous Windows → ouvrir l'URL → « Connecter » (IP de la TV).
3. Cliquer sur des touches, écrire du texte dans un champ de la TV, ouvrir une URL.
4. Placer une vidéo dans `mediaDir`, cliquer dessus → elle s'ouvre sur la TV, avance/recul OK.

- [ ] **Step 5: Commit final (si ajustements)**

```bash
git add -A companion
git commit -m "test(companion): vérification de bout en bout"
```

---

## Auto-évaluation du plan (couverture du spec)

- §2 architecture / mini-app locale → Task 9 (serveur) + Task 10 (UI) ✅
- §3 composants & arborescence → Tasks 1–11 ✅
- §4 config / token → Task 3 ✅
- §5 routes (`status`, `pair`, `connect`, `type`, `key`, `open`, `files`, `play`, `/play/:id`, `/media/:id`) → Task 9 ✅ ; liste blanche des touches → Task 9 (`TOUCHES`) ✅ ; confinement des médias → Task 7 ✅
- §6 sécurité (token temps constant, 401, confinement) → Tasks 2 et 9 ✅
- §7 erreurs (TV non connectée → 409, hors dossier → 403, introuvable → 404, texte borné) → Task 9 ✅
- §8 tests unitaires et d'intégration → Tasks 2–9 ✅ ; test manuel → Task 12 ✅
- §9 lancement Windows + auto-téléchargement de adb → Tasks 8 et 11 ✅
- §10 hors périmètre → aucune tâche (volontaire) ✅
