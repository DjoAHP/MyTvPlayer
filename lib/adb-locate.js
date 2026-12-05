import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ICI = dirname(fileURLToPath(import.meta.url));

// Ordre de recherche : adbPath explicite, puis bin/platform-tools, puis bin, puis PATH.
export function candidatsAdb({ adbPath = null, platform = process.platform } = {}) {
  const exe = platform === "win32" ? "adb.exe" : "adb";
  const liste = [];
  if (adbPath) liste.push(adbPath);
  liste.push(join(ICI, "..", "bin", "platform-tools", exe));
  liste.push(join(ICI, "..", "bin", exe));
  return liste;
}

export function trouverAdb({
  adbPath = null,
  platform = process.platform,
  envPath = process.env.PATH || "",
  verifierExiste = existsSync,
} = {}) {
  for (const candidat of candidatsAdb({ adbPath, platform })) {
    if (verifierExiste(candidat)) return candidat;
  }
  const exe = platform === "win32" ? "adb.exe" : "adb";
  const separateur = platform === "win32" ? ";" : ":";
  for (const dossier of envPath.split(separateur)) {
    if (!dossier) continue;
    const candidat = join(dossier, exe);
    if (verifierExiste(candidat)) return candidat;
  }
  return null;
}
