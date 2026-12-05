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

  it("expose lanHost par défaut à null", () => {
    expect(valeursParDefaut().lanHost).toBeNull();
  });
});
