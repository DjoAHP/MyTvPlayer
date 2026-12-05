import { exec } from "node:child_process";

// Ouvre une URL dans le navigateur par défaut, en tenant compte de la plateforme.
//
// - Best-effort : toute erreur est ignorée (le serveur ne doit pas échouer si
//   le navigateur ne s'ouvre pas).
// - Désactivable via la variable d'environnement COMPANION_NO_OPEN=1 (utile
//   pour les tests, le CI, ou un lancement « silencieux »).
//
// Les paramètres sont injectables (`plateforme`, `executer`, `env`) pour rester
// testable sans lancer réellement de processus.
export function ouvrirNavigateur(url, {
  env = process.env,
  plateforme = process.platform,
  executer = exec,
} = {}) {
  if (!url || typeof url !== "string") return false;
  if (env.COMPANION_NO_OPEN === "1") return false;

  let commande;
  if (plateforme === "win32") {
    // `start` est une commande interne de cmd.exe ; la première paire de
    // guillemets vide correspond au titre de fenêtre (obligatoire).
    commande = `start "" "${url}"`;
  } else if (plateforme === "darwin") {
    commande = `open "${url}"`;
  } else {
    commande = `xdg-open "${url}"`;
  }

  try {
    executer(commande, () => {});
  } catch {
    // Rien à faire : l'ouverture du navigateur est un confort, pas une exigence.
  }
  return true;
}
