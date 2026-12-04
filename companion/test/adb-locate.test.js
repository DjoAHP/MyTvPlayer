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
