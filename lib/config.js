import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { genererToken } from "./auth.js";

const ICI = dirname(fileURLToPath(import.meta.url));

// config.json vit à la racine du dossier companion/.
export const CHEMIN_CONFIG_PAR_DEFAUT = join(ICI, "..", "config.json");

export function valeursParDefaut() {
  return {
    token: genererToken(),
    port: 8090,
    lanHost: null,
    mediaDir: join(homedir(), "Videos"),
    adbPath: null,
    tv: { address: null, connectPort: 5555, serial: null },
  };
}

export function chargerConfig(chemin = CHEMIN_CONFIG_PAR_DEFAUT) {
  const defauts = valeursParDefaut();
  if (!existsSync(chemin)) {
    sauverConfig(defauts, chemin);
    return defauts;
  }
  const brut = JSON.parse(readFileSync(chemin, "utf8"));
  return {
    ...defauts,
    ...brut,
    tv: { ...defauts.tv, ...(brut.tv || {}) },
  };
}

export function sauverConfig(config, chemin = CHEMIN_CONFIG_PAR_DEFAUT) {
  mkdirSync(dirname(chemin), { recursive: true });
  writeFileSync(chemin, JSON.stringify(config, null, 2) + "\n", "utf8");
}
