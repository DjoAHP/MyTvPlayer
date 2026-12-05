import { describe, it, expect, vi } from "vitest";
import { creerClientAdb, parserDevices } from "../lib/adb.js";

describe("parserDevices", () => {
  it("ignore l'en-tête et parse les appareils", () => {
    const sortie = "List of devices attached\n192.168.1.42:5555\tdevice\n\n";
    expect(parserDevices(sortie)).toEqual([{ serial: "192.168.1.42:5555", state: "device" }]);
  });

  it("renvoie une liste vide si aucun appareil", () => {
    expect(parserDevices("List of devices attached\n\n")).toEqual([]);
  });
});

describe("creerClientAdb", () => {
  function fauxExec() {
    const appels = [];
    const exec = vi.fn(async (bin, args) => {
      appels.push({ bin, args });
      if (args[0] === "devices") return { stdout: "List of devices attached\n1.2.3.4:5555\tdevice\n" };
      return { stdout: "" };
    });
    return { exec, appels };
  }

  it("envoie la commande input text en UN seul argument shell", async () => {
    const { exec, appels } = fauxExec();
    const client = creerClientAdb("adb", exec);
    await client.type("1.2.3.4:5555", "bonjour tout le monde");
    expect(appels.at(-1).args).toEqual([
      "-s", "1.2.3.4:5555", "shell", "input text 'bonjour tout le monde'",
    ]);
  });

  it("envoie le keyevent numérique", async () => {
    const { exec, appels } = fauxExec();
    const client = creerClientAdb("adb", exec);
    await client.key("1.2.3.4:5555", 4);
    expect(appels.at(-1).args).toEqual(["-s", "1.2.3.4:5555", "shell", "input keyevent 4"]);
  });

  it("ouvre une URL en la quotant", async () => {
    const { exec, appels } = fauxExec();
    const client = creerClientAdb("adb", exec);
    await client.openUrl("1.2.3.4:5555", "https://ex.com/a?b=1");
    expect(appels.at(-1).args).toEqual([
      "-s", "1.2.3.4:5555", "shell",
      "am start -a android.intent.action.VIEW -d 'https://ex.com/a?b=1'",
    ]);
  });

  it("appaire puis connecte", async () => {
    const { exec, appels } = fauxExec();
    const client = creerClientAdb("adb", exec);
    await client.pair("1.2.3.4:37429", "ABCDEF");
    await client.connect("1.2.3.4:5555");
    expect(appels[0].args).toEqual(["pair", "1.2.3.4:37429", "ABCDEF"]);
    expect(appels[1].args).toEqual(["connect", "1.2.3.4:5555"]);
  });

  it("liste les appareils", async () => {
    const { exec } = fauxExec();
    const client = creerClientAdb("adb", exec);
    expect(await client.devices()).toEqual([{ serial: "1.2.3.4:5555", state: "device" }]);
  });

  it("met en place une redirection inverse adb reverse", async () => {
    const { exec, appels } = fauxExec();
    const client = creerClientAdb("adb", exec);
    await client.reverse("1.2.3.4:5555", 8090, 9000);
    expect(appels.at(-1).args).toEqual([
      "-s", "1.2.3.4:5555", "reverse", "tcp:8090", "tcp:9000",
    ]);
  });
});
