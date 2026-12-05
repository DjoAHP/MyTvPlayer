// Télécharge Android Platform Tools et l'extrait dans companion/bin/platform-tools/.
import { createWriteStream } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pipeline } from "node:stream/promises";
import { extraireZip } from "../lib/extraire.js";

const ICI = dirname(fileURLToPath(import.meta.url));
const BIN = join(ICI, "..", "bin");
const ZIP = join(BIN, "platform-tools.zip");
const DEST = join(BIN, "platform-tools");

const URL_ZIP = "https://dl.google.com/android/repository/platform-tools-latest-windows.zip";

async function telecharger(url, vers) {
  const reponse = await fetch(url);
  if (!reponse.ok || !reponse.body) {
    throw new Error(`Téléchargement échoué : HTTP ${reponse.status}`);
  }
  await pipeline(reponse.body, createWriteStream(vers));
}

function extraire(zip, dest) {
  // Délégué à lib/extraire.js : choisit le `tar` de Windows (bsdtar), qui lit
  // les .zip, quel que soit l'ordre du PATH.
  extraireZip(zip, dest);
}

async function main() {
  await mkdir(BIN, { recursive: true });
  console.log("Téléchargement de Platform Tools…");
  await telecharger(URL_ZIP, ZIP);
  console.log("Extraction…");
  extraire(ZIP, BIN);
  await rm(ZIP, { force: true });
  console.log(`Terminé. adb est dans : ${DEST}`);
}

main().catch((e) => {
  console.error("Erreur : " + e.message);
  process.exit(1);
});
