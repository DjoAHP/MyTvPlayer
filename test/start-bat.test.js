import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// Contrat du lanceur Windows : vérifie l'ordonnancement de start.bat sans
// exécuter de processus. On teste les gardes (idempotence) et l'ordre des étapes.
const racine = join(dirname(fileURLToPath(import.meta.url)), "..");
const start = readFileSync(join(racine, "start.bat"), "utf8");

describe("start.bat — orchestration du lanceur", () => {
  it("se place dans le dossier du script", () => {
    expect(start).toMatch(/cd \/d "%~dp0"/);
  });

  it("installe les dépendances seulement si node_modules manque", () => {
    expect(start).toMatch(/if not exist node_modules/);
    expect(start).toContain("npm install");
  });

  it("télécharge adb seulement si adb.exe manque", () => {
    expect(start).toMatch(/if not exist bin\\platform-tools\\adb\.exe/);
    expect(start).toContain("npm run get-adb");
  });

  it("crée le raccourci bureau (au premier lancement) avant de démarrer", () => {
    expect(start).toContain("creer-raccourci.ps1");
    expect(start).toContain("-SiAbsent");
    const iRaccourci = start.indexOf("creer-raccourci.ps1");
    const iStart = start.indexOf("npm start");
    expect(iRaccourci).toBeGreaterThan(-1);
    expect(iStart).toBeGreaterThan(iRaccourci);
  });

  it("lance le serveur et garde la fenêtre ouverte", () => {
    expect(start).toContain("npm start");
    expect(start).toMatch(/\bpause\b/);
  });
});

describe("creer-raccourci.ps1 — création idempotente", () => {
  const ps1 = readFileSync(join(racine, "scripts", "creer-raccourci.ps1"), "utf8");

  it("accepte le commutateur -SiAbsent", () => {
    expect(ps1).toMatch(/\[switch\]\$SiAbsent/);
  });

  it("ne recrée pas le raccourci s'il existe déjà en mode -SiAbsent", () => {
    expect(ps1).toMatch(/if \(\$SiAbsent -and \(Test-Path \$lien\)\)/);
    expect(ps1).toMatch(/exit 0/);
  });

  it("pointe vers start.bat et utilise l'icône du logo", () => {
    expect(ps1).toContain('"start.bat"');
    expect(ps1).toContain("logo-mytvplayer.ico");
  });
});
