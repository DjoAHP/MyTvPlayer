import { describe, it, expect } from "vitest";
import { choisirTar, extraireZip } from "../lib/extraire.js";

describe("choisirTar", () => {
  it("privilégie le tar de Windows (System32) quand il existe", () => {
    const tar = choisirTar({
      plateforme: "win32",
      systemRoot: "C:\\Windows",
      verifierExiste: (p) => p === "C:\\Windows\\System32\\tar.exe",
    });
    expect(tar).toBe("C:\\Windows\\System32\\tar.exe");
  });

  it("retombe sur « tar » sous Windows si System32 est introuvable", () => {
    const tar = choisirTar({ plateforme: "win32", systemRoot: "C:\\Windows", verifierExiste: () => false });
    expect(tar).toBe("tar");
  });

  it("utilise « tar » ailleurs (Linux / macOS)", () => {
    expect(choisirTar({ plateforme: "linux", verifierExiste: () => true })).toBe("tar");
    expect(choisirTar({ plateforme: "darwin", verifierExiste: () => true })).toBe("tar");
  });
});

describe("extraireZip", () => {
  it("appelle l'extracteur avec le zip et la destination", () => {
    let exe = null;
    let args = null;
    extraireZip("C:\\a\\platform-tools.zip", "C:\\a\\bin", {
      tarExe: "C:\\Windows\\System32\\tar.exe",
      executer: (e, a) => {
        exe = e;
        args = a;
        return { status: 0 };
      },
    });
    expect(exe).toBe("C:\\Windows\\System32\\tar.exe");
    expect(args).toEqual(["-xf", "C:\\a\\platform-tools.zip", "-C", "C:\\a\\bin"]);
  });

  it("lève une erreur si l'extraction échoue (code non nul)", () => {
    expect(() => extraireZip("z", "d", { executer: () => ({ status: 1 }) })).toThrow("Extraction échouée");
  });

  it("lève une erreur si aucun résultat n'est renvoyé", () => {
    expect(() => extraireZip("z", "d", { executer: () => null })).toThrow("Extraction échouée");
  });
});
