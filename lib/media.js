import { readdirSync, statSync } from "node:fs";
import { extname, join, relative, resolve, sep } from "node:path";

export const EXTENSIONS_VIDEO = new Set([
  ".mp4", ".m4v", ".webm", ".mkv", ".mov", ".avi", ".m3u8", ".mp3", ".m4a", ".aac",
]);

// Parcourt le dossier (récursif, borné) et liste les fichiers vidéo.
export function listerVideos(dossier, { profondeurMax = 4, max = 500 } = {}) {
  const resultats = [];

  function parcourir(dir, profondeur) {
    if (profondeur > profondeurMax || resultats.length >= max) return;
    let entrees;
    try {
      entrees = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entree of entrees) {
      if (resultats.length >= max) return;
      const complet = join(dir, entree.name);
      if (entree.isDirectory()) {
        parcourir(complet, profondeur + 1);
      } else if (entree.isFile() && EXTENSIONS_VIDEO.has(extname(entree.name).toLowerCase())) {
        resultats.push({
          nom: entree.name,
          relatif: relative(dossier, complet).split(sep).join("/"),
          taille: statSync(complet).size,
        });
      }
    }
  }

  parcourir(dossier, 0);
  return resultats;
}

export function encoderId(relatif) {
  return Buffer.from(relatif, "utf8").toString("base64url");
}

export function decoderId(id) {
  return Buffer.from(id, "base64url").toString("utf8");
}

// Résout l'id vers un chemin absolu, en refusant tout ce qui sort de baseDir.
export function resoudreCheminSur(baseDir, id) {
  const relatif = decoderId(id);
  const base = resolve(baseDir);
  const absolu = resolve(base, relatif);
  if (absolu !== base && !absolu.startsWith(base + sep)) {
    throw new Error("HORS_DOSSIER");
  }
  return absolu;
}

// Compte les vidéos directement dans un dossier (profondeur 1).
export function compterVideos(dossier) {
  try {
    return readdirSync(dossier, { withFileTypes: true })
      .filter((e) => e.isFile() && EXTENSIONS_VIDEO.has(extname(e.name).toLowerCase()))
      .length;
  } catch {
    return 0;
  }
}
