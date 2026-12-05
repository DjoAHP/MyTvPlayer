import { execFile } from "node:child_process";

// Erreur levée quand le sélecteur natif n'existe pas sur la plateforme courante.
export class DialogueNonSupporte extends Error {
  constructor(message = "Le sélecteur de dossier natif n'est disponible que sous Windows.") {
    super(message);
    this.name = "DialogueNonSupporte";
  }
}

// Script PowerShell qui ouvre la fenêtre « Sélectionner un dossier » de Windows.
// Le dossier de départ est transmis par la variable d'environnement COMPANION_DEPART.
export const SCRIPT_POWERSHELL = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$dialogue = New-Object System.Windows.Forms.FolderBrowserDialog
$dialogue.Description = 'Choisis le dossier des vidéos'
$dialogue.ShowNewFolderButton = $false
if ($env:COMPANION_DEPART -and (Test-Path -LiteralPath $env:COMPANION_DEPART)) {
  $dialogue.SelectedPath = $env:COMPANION_DEPART
}
$resultat = $dialogue.ShowDialog()
if ($resultat -eq [System.Windows.Forms.DialogResult]::OK) {
  [Console]::Out.Write($dialogue.SelectedPath)
}
`;

// Exécuteur réel : lance PowerShell (thread STA requis par les boîtes Windows.Forms)
// et attend que l'utilisateur ferme le dialogue. Le processus reste vivant jusqu'au choix.
function executerPowerShell(script, { depart = "" } = {}) {
  return new Promise((resolve, reject) => {
    execFile(
      "powershell.exe",
      ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-Command", script],
      {
        env: { ...process.env, COMPANION_DEPART: depart || "" },
        timeout: 300000,
        windowsHide: true,
      },
      (erreur, stdout) => {
        if (erreur) return reject(erreur);
        resolve(stdout);
      }
    );
  });
}

// Ouvre un sélecteur de dossier natif et renvoie le choix de l'utilisateur.
// - succès    : { mediaDir: "D:\\Vidéos" }
// - annulation : { cancelled: true }
// Lève DialogueNonSupporte hors Windows.
export async function choisirDossier({
  depart = "",
  executer = executerPowerShell,
  plateforme = process.platform,
} = {}) {
  if (plateforme !== "win32") {
    throw new DialogueNonSupporte();
  }
  const sortie = await executer(SCRIPT_POWERSHELL, { depart });
  const chemin = String(sortie || "").trim();
  return chemin ? { mediaDir: chemin } : { cancelled: true };
}
