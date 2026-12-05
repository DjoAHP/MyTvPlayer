import { describe, it, expect, beforeEach, afterEach } from "vitest";
import request from "supertest";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { creerApp, TOUCHES } from "../server.js";
import { encoderId } from "../lib/media.js";

let dossier;
let config;
let fakeAdb;
let app;

function creerFakeAdb() {
  return {
    appels: [],
    async pair(a, c) { this.appels.push(["pair", a, c]); },
    async connect(a) { this.appels.push(["connect", a]); },
    async devices() { return [{ serial: "192.168.1.42:5555", state: "device" }]; },
    async type(s, t) { this.appels.push(["type", s, t]); },
    async key(s, k) { this.appels.push(["key", s, k]); },
    async openUrl(s, u) { this.appels.push(["openUrl", s, u]); },
    async reverse(s, dp, hp) { this.appels.push(["reverse", s, dp, hp]); },
  };
}

beforeEach(() => {
  dossier = mkdtempSync(join(tmpdir(), "companion-srv-"));
  config = {
    token: "t".repeat(32),
    port: 8090,
    mediaDir: dossier,
    adbPath: null,
    tv: { address: null, connectPort: 5555, serial: null },
  };
  fakeAdb = creerFakeAdb();
  ({ app } = creerApp({
    config,
    cheminConfig: join(dossier, "config.json"),
    clientAdb: fakeAdb,
    sauver: () => {},
  }));
});
afterEach(() => {
  rmSync(dossier, { recursive: true, force: true });
});

describe("authentification", () => {
  it("refuse /api/status sans token", async () => {
    await request(app).get("/api/status").expect(401);
  });

  it("accepte /api/status avec token en query", async () => {
    const r = await request(app).get(`/api/status?token=${config.token}`).expect(200);
    expect(r.body.adbFound).toBe(true);
  });

  it("accepte le token via Authorization Bearer", async () => {
    await request(app)
      .get("/api/status")
      .set("Authorization", `Bearer ${config.token}`)
      .expect(200);
  });
});

describe("touches", () => {
  it("accepte une touche connue après connexion", async () => {
    await request(app).post(`/api/connect?token=${config.token}`).send({ address: "192.168.1.42:5555" }).expect(200);
    await request(app).post(`/api/key?token=${config.token}`).send({ key: "BACK" }).expect(200);
    expect(fakeAdb.appels.at(-1)).toEqual(["key", "192.168.1.42:5555", TOUCHES.get("BACK")]);
  });

  it("refuse une touche inconnue quand connecté", async () => {
    await request(app).post(`/api/connect?token=${config.token}`).send({ address: "192.168.1.42:5555" }).expect(200);
    await request(app).post(`/api/key?token=${config.token}`).send({ key: "NUKE" }).expect(400);
  });
});

describe("clavier", () => {
  it("écrit du texte après connexion", async () => {
    await request(app).post(`/api/connect?token=${config.token}`).send({ address: "192.168.1.42:5555" }).expect(200);
    await request(app).post(`/api/type?token=${config.token}`).send({ text: "bonjour" }).expect(200);
    expect(fakeAdb.appels.at(-1)).toEqual(["type", "192.168.1.42:5555", "bonjour"]);
  });
});

describe("fichiers", () => {
  it("liste les vidéos du dossier média", async () => {
    writeFileSync(join(dossier, "film.mp4"), "x");
    const r = await request(app).get(`/api/files?token=${config.token}`).expect(200);
    expect(r.body.fichiers.map((f) => f.relatif)).toContain("film.mp4");
  });

  it("sert un fichier dans le dossier", async () => {
    writeFileSync(join(dossier, "film.mp4"), "contenu");
    const id = encoderId("film.mp4");
    const r = await request(app).get(`/media/${id}?token=${config.token}`).expect(200);
    expect(r.headers["content-length"]).toBe("7");
  });

  it("refuse un fichier hors dossier", async () => {
    const id = encoderId("../../secret.txt");
    await request(app).get(`/media/${id}?token=${config.token}`).expect(403);
  });

  it("renvoie 206 sur une requête Range", async () => {
    writeFileSync(join(dossier, "film.mp4"), "abcdefghij");
    const id = encoderId("film.mp4");
    const r = await request(app)
      .get(`/media/${id}?token=${config.token}`)
      .set("Range", "bytes=0-3")
      .expect(206);
    expect(r.headers["content-range"]).toBe("bytes 0-3/10");
  });
});

describe("lecture locale", () => {
  it("construit l'URL média avec l'IP annoncée à la TV", async () => {
    config.lanHost = "192.168.1.50";
    writeFileSync(join(dossier, "film.mp4"), "x");
    await request(app).post(`/api/connect?token=${config.token}`).send({ address: "192.168.1.42:5555" }).expect(200);
    await request(app).post(`/api/play?token=${config.token}`).send({ file: "film.mp4" }).expect(200);
    const appel = fakeAdb.appels.at(-1);
    expect(appel[0]).toBe("openUrl");
    expect(appel[2]).toMatch(/^http:\/\/192\.168\.1\.50:8090\/play\//);
  });

  it("passe par adb reverse (127.0.0.1) par défaut, sans lanHost", async () => {
    writeFileSync(join(dossier, "film.mp4"), "x");
    await request(app).post(`/api/connect?token=${config.token}`).send({ address: "192.168.1.42:5555" }).expect(200);
    await request(app).post(`/api/play?token=${config.token}`).send({ file: "film.mp4" }).expect(200);
    expect(fakeAdb.appels).toContainEqual(["reverse", "192.168.1.42:5555", 8090, 8090]);
    const appel = fakeAdb.appels.at(-1);
    expect(appel[0]).toBe("openUrl");
    expect(appel[2]).toMatch(/^http:\/\/127\.0\.0\.1:8090\/play\//);
  });
});
