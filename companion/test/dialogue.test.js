import { describe, it, expect } from "vitest";
import { choisirDossier, DialogueNonSupporte } from "../lib/dialogue.js";

describe("choisirDossier", () => {
  it("refuse les plateformes non Windows", async () => {
    await expect(
      choisirDossier({ plateforme: "linux", executer: async () => "" })
    ).rejects.toBeInstanceOf(DialogueNonSupporte);
  });

  it("renvoie le chemin choisi quand l'utilisateur valide", async () => {
    const r = await choisirDossier({
      plateforme: "win32",
      executer: async () => "D:\\Vidéos\r\n",
    });
    expect(r).toEqual({ mediaDir: "D:\\Vidéos" });
  });

  it("signale une annulation quand la sortie est vide", async () => {
    const r = await choisirDossier({ plateforme: "win32", executer: async () => "\r\n" });
    expect(r).toEqual({ cancelled: true });
  });

  it("utilise le dialogue Windows FolderBrowserDialog", async () => {
    let script = "";
    await choisirDossier({
      plateforme: "win32",
      executer: async (s) => {
        script = s;
        return "";
      },
    });
    expect(script).toMatch(/FolderBrowserDialog/);
  });

  it("transmet le dossier de départ à l'exécuteur", async () => {
    let recu = null;
    await choisirDossier({
      plateforme: "win32",
      depart: "C:\\Vidéos",
      executer: async (_script, options) => {
        recu = options;
        return "";
      },
    });
    expect(recu).toEqual({ depart: "C:\\Vidéos" });
  });

  it("propage l'erreur de l'exécuteur", async () => {
    await expect(
      choisirDossier({
        plateforme: "win32",
        executer: async () => {
          throw new Error("boom");
        },
      })
    ).rejects.toThrow("boom");
  });
});
