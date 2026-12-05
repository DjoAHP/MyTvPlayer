import { describe, it, expect } from "vitest";
import { ouvrirNavigateur } from "../lib/navigateur.js";

describe("ouvrirNavigateur", () => {
  it("ne fait rien si COMPANION_NO_OPEN=1", () => {
    let appele = false;
    const resultat = ouvrirNavigateur("http://127.0.0.1:8090/?token=abc", {
      env: { COMPANION_NO_OPEN: "1" },
      executer: () => { appele = true; },
    });
    expect(resultat).toBe(false);
    expect(appele).toBe(false);
  });

  it("ouvre via `start` sur Windows", () => {
    let commande = null;
    const resultat = ouvrirNavigateur("http://127.0.0.1:8090/?token=abc", {
      env: {},
      plateforme: "win32",
      executer: (c) => { commande = c; },
    });
    expect(resultat).toBe(true);
    expect(commande).toMatch(/^start ""/);
    expect(commande).toContain("http://127.0.0.1:8090/?token=abc");
  });

  it("ouvre via `open` sur macOS", () => {
    let commande = null;
    ouvrirNavigateur("http://x/", { env: {}, plateforme: "darwin", executer: (c) => { commande = c; } });
    expect(commande).toMatch(/^open /);
  });

  it("ouvre via `xdg-open` sur Linux", () => {
    let commande = null;
    ouvrirNavigateur("http://x/", { env: {}, plateforme: "linux", executer: (c) => { commande = c; } });
    expect(commande).toMatch(/^xdg-open /);
  });

  it("ignore une URL vide", () => {
    expect(ouvrirNavigateur("", { env: {}, executer: () => {} })).toBe(false);
  });
});
