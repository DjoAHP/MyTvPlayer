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
