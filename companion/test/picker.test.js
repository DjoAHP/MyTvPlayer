import { describe, it, expect, beforeEach, afterEach } from "vitest";
import request from "supertest";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { creerApp } from "../server.js";
import { DialogueNonSupporte } from "../lib/dialogue.js";

let racine;
let dossier;
let config;
let app;
let sauvegardes;
let selecteur;
let dernierDepart;

beforeEach(() => {
  racine = mkdtempSync(join(tmpdir(), "companion-picker-"));
  dossier = join(racine, "media");
  mkdirSync(dossier);
  config = {
    token: "t".repeat(32),
    port: 8090,
    lanHost: null,
    mediaDir: dossier,
    adbPath: null,
    tv: { address: null, connectPort: 5555, serial: null },
  };
  sauvegardes = [];
  dernierDepart = null;
  selecteur = async () => ({ cancelled: true });
  ({ app } = creerApp({
    config,
    cheminConfig: join(racine, "config.json"),
    clientAdb: null,
    choisirDossier: async (options) => {
      dernierDepart = options && options.depart;
      return selecteur(options);
    },
    sauver: (c) => sauvegardes.push({ ...c }),
  }));
});

afterEach(() => {
  rmSync(racine, { recursive: true, force: true });
});

describe("/api/pick-folder", () => {
  it("enregistre le dossier choisi via le sélecteur natif", async () => {
    const nouveau = join(racine, "autres");
    mkdirSync(nouveau);
    selecteur = async () => ({ mediaDir: nouveau });
    const r = await request(app).post(`/api/pick-folder?token=${config.token}`).expect(200);
    expect(r.body).toEqual({ ok: true, mediaDir: nouveau });
    expect(config.mediaDir).toBe(nouveau);
    expect(sauvegardes.length).toBe(1);
    expect(dernierDepart).toBe(dossier);
  });

  it("signale une annulation sans rien enregistrer", async () => {
    selecteur = async () => ({ cancelled: true });
    const r = await request(app).post(`/api/pick-folder?token=${config.token}`).expect(200);
    expect(r.body).toEqual({ cancelled: true });
    expect(config.mediaDir).toBe(dossier);
    expect(sauvegardes.length).toBe(0);
  });

  it("répond 501 hors Windows", async () => {
    selecteur = async () => {
      throw new DialogueNonSupporte();
    };
    const r = await request(app).post(`/api/pick-folder?token=${config.token}`).expect(501);
    expect(r.body.error).toMatch(/Windows/);
  });

  it("refuse un dossier inexistant renvoyé par le sélecteur", async () => {
    selecteur = async () => ({ mediaDir: join(racine, "absent") });
    await request(app).post(`/api/pick-folder?token=${config.token}`).expect(404);
    expect(config.mediaDir).toBe(dossier);
  });

  it("refuse un chemin qui n'est pas un dossier", async () => {
    selecteur = async () => ({ mediaDir: join(dossier, "film.mp4") });
    writeFileSync(join(dossier, "film.mp4"), "x");
    await request(app).post(`/api/pick-folder?token=${config.token}`).expect(403);
  });

  it("exige un token", async () => {
    await request(app).post("/api/pick-folder").expect(401);
  });
});
