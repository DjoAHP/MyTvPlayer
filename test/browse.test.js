import { describe, it, expect, beforeEach, afterEach } from "vitest";
import request from "supertest";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { creerApp } from "../server.js";

let racine;
let dossier;
let config;
let app;
let sauvegardes;

beforeEach(() => {
  racine = mkdtempSync(join(tmpdir(), "companion-browse-"));
  dossier = join(racine, "media");
  mkdirSync(dossier);
  mkdirSync(join(dossier, "vacances"));
  mkdirSync(join(dossier, "series"));
  writeFileSync(join(dossier, "film.mp4"), "x");
  writeFileSync(join(dossier, "series", "ep1.mkv"), "x");
  writeFileSync(join(dossier, "series", "ep2.mp4"), "x");
  config = {
    token: "t".repeat(32),
    port: 8090,
    lanHost: null,
    mediaDir: dossier,
    adbPath: null,
    tv: { address: null, connectPort: 5555, serial: null },
  };
  sauvegardes = [];
  ({ app } = creerApp({
    config,
    cheminConfig: join(racine, "config.json"),
    clientAdb: null,
    sauver: (c) => sauvegardes.push({ ...c }),
  }));
});
afterEach(() => {
  rmSync(racine, { recursive: true, force: true });
});

describe("/api/browse", () => {
  it("sans path, part du dossier média et liste les sous-dossiers triés", async () => {
    const r = await request(app).get(`/api/browse?token=${config.token}`).expect(200);
    expect(r.body.chemin).toBe(dossier);
    expect(r.body.dossiers.map((d) => d.nom)).toEqual(["series", "vacances"]);
  });

  it("compte les vidéos de chaque sous-dossier", async () => {
    const r = await request(app).get(`/api/browse?token=${config.token}`).expect(200);
    expect(r.body.dossiers.find((d) => d.nom === "series").nbVideos).toBe(2);
    expect(r.body.dossiers.find((d) => d.nom === "vacances").nbVideos).toBe(0);
  });

  it("renvoie le dossier parent", async () => {
    const r = await request(app)
      .get(`/api/browse?token=${config.token}&path=${encodeURIComponent(join(dossier, "series"))}`)
      .expect(200);
    expect(r.body.parent).toBe(dossier);
  });

  it("refuse un chemin relatif", async () => {
    await request(app).get(`/api/browse?token=${config.token}&path=series`).expect(400);
  });

  it("renvoie 404 si le dossier n'existe pas", async () => {
    await request(app)
      .get(`/api/browse?token=${config.token}&path=${encodeURIComponent(join(dossier, "absent"))}`)
      .expect(404);
  });

  it("renvoie 403 si ce n'est pas un dossier", async () => {
    await request(app)
      .get(`/api/browse?token=${config.token}&path=${encodeURIComponent(join(dossier, "film.mp4"))}`)
      .expect(403);
  });

  it("exige un token", async () => {
    await request(app).get("/api/browse").expect(401);
  });
});

describe("/api/settings", () => {
  it("enregistre un dossier valide", async () => {
    const nouveau = join(racine, "autres");
    mkdirSync(nouveau);
    const r = await request(app)
      .post(`/api/settings?token=${config.token}`)
      .send({ mediaDir: nouveau })
      .expect(200);
    expect(r.body.mediaDir).toBe(nouveau);
    expect(config.mediaDir).toBe(nouveau);
    expect(sauvegardes.length).toBe(1);
  });

  it("refuse un dossier inexistant", async () => {
    await request(app)
      .post(`/api/settings?token=${config.token}`)
      .send({ mediaDir: join(racine, "absent") })
      .expect(404);
  });

  it("refuse un chemin relatif", async () => {
    await request(app)
      .post(`/api/settings?token=${config.token}`)
      .send({ mediaDir: "media" })
      .expect(400);
  });
});
