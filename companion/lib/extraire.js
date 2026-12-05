import { existsSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

// Choisit l'exécutable `tar` à utiliser pour extraire un .zip.
//
// Sous Windows, le `tar` trouvé dans le PATH peut être un GNU tar (msys2,
// devkitPro, Git Bash…) qui **refuse les .zip** et voit les chemins « C:\… »
// comme une cible distante « hôte:chemin » (erreur « Cannot connect to C: »).
// On privilégie donc le `tar` livré avec Windows (bsdtar, qui lit les .zip) et
// on fige son **chemin absolu** pour ne pas dépendre de l'ordre du PATH.
export function choisirTar({
  plateforme = process.platform,
  systemRoot = process.env.SystemRoot,
  verifierExiste = existsSync,
} = {}) {
  if (plateforme === "win32") {
    const tarSysteme = join(systemRoot || "C:\\Windows", "System32", "tar.exe");
    if (verifierExiste(tarSysteme)) return tarSysteme;
  }
  return "tar";
}

// Extrait `zip` dans `dest`. `tarExe` et `executer` sont injectables pour rester
// testables sans lancer réellement de processus.
export function extraireZip(zip, dest, { tarExe = choisirTar(), executer = spawnSync } = {}) {
  const resultat = executer(tarExe, ["-xf", zip, "-C", dest], { stdio: "inherit" });
  if (!resultat || resultat.status !== 0) {
    throw new Error("Extraction échouée (tar).");
  }
}
