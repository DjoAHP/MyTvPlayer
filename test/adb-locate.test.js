import { describe, it, expect } from "vitest";
import { join } from "node:path";
import { candidatsAdb, trouverAdb } from "../lib/adb-locate.js";

// Normalise les séparateurs : `join()` produit « \ » sous Windows et « / »
// ailleurs. On compare donc toujours en « / ».
const enSlash = (chemin) => chemin.replace(/\\/g, "/");

describe("candidatsAdb", () => {
  it("place adbPath en premier quand fourni", () => {
    const liste = candidatsAdb({ adbPath: "C:/adb.exe", platform: "win32" });
    expect(liste[0]).toBe("C:/adb.exe");
  });

  it("utilise adb.exe sous Windows et adb ailleurs", () => {
    expect(candidatsAdb({ platform: "win32" }).some((c) => enSlash(c).endsWith("adb.exe"))).toBe(true);
    expect(candidatsAdb({ platform: "linux" }).some((c) => enSlash(c).endsWith("/adb"))).toBe(true);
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
    // L'attendu suit la plateforme (join) : « C:\…\adb.exe » sous Windows.
    const attendu = join("C:/sdk/platform-tools", "adb.exe");
    const existe = (c) => c === attendu;
    const trouve = trouverAdb({
      platform: "win32",
      envPath: "C:/windows;C:/sdk/platform-tools",
      verifierExiste: existe,
    });
    expect(trouve).toBe(attendu);
  });

  it("renvoie null si rien n'existe", () => {
    expect(trouverAdb({ platform: "win32", envPath: "", verifierExiste: () => false })).toBe(null);
  });
});
