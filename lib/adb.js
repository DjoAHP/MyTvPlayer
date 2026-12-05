import { execFile as execFileCb } from "node:child_process";
import { promisify } from "node:util";
import { commandeInputText, quoterShell } from "./escape.js";

const execFileAsync = promisify(execFileCb);

// Parse la sortie de `adb devices`.
export function parserDevices(sortie) {
  return sortie
    .split("\n")
    .slice(1)
    .map((ligne) => ligne.trim())
    .filter(Boolean)
    .map((ligne) => {
      const [serial, state] = ligne.split(/\s+/);
      return { serial, state };
    });
}

// Client ADB. `exec` est injectable pour les tests.
export function creerClientAdb(cheminAdb, exec = execFileAsync) {
  async function adb(args) {
    const { stdout } = await exec(cheminAdb, args, {
      windowsHide: true,
      maxBuffer: 10 * 1024 * 1024,
    });
    return stdout;
  }

  return {
    async pair(adresse, code) {
      await adb(["pair", adresse, code]);
    },
    async connect(adresse) {
      await adb(["connect", adresse]);
    },
    async devices() {
      return parserDevices(await adb(["devices"]));
    },
    // La commande shell est passée en UN seul argument pour ne pas être redécoupée.
    async type(serial, texte) {
      await adb(["-s", serial, "shell", commandeInputText(texte)]);
    },
    async key(serial, codeEvent) {
      await adb(["-s", serial, "shell", `input keyevent ${Number(codeEvent)}`]);
    },
    async openUrl(serial, url) {
      await adb([
        "-s", serial, "shell",
        `am start -a android.intent.action.VIEW -d ${quoterShell(url)}`,
      ]);
    },
    // Redirection inverse : le port `devicePort` de la TV est renvoyé vers
    // `hostPort` sur ce PC, À TRAVERS le canal adb déjà établi. Le trafic
    // n'est donc jamais une connexion entrante : aucun pare-feu (Windows,
    // McAfee, Bitdefender...) ne peut le bloquer.
    async reverse(serial, devicePort, hostPort) {
      await adb([
        "-s", serial, "reverse",
        `tcp:${Number(devicePort)}`, `tcp:${Number(hostPort)}`,
      ]);
    },
    async reverseRemoveAll(serial) {
      await adb(["-s", serial, "reverse", "--remove-all"]);
    },
  };
}
