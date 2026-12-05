# Autorise le pare-feu Windows a laisser la Fire TV joindre le compagnon.
#
# A lancer une seule fois : double-clic sur allow-firewall.bat, ou `npm run firewall`.
# Le script se relance tout seul en administrateur (invite UAC), puis ajoute une regle
# entrante "Allow" pour le node.exe actif, sur tous les profils (Domain/Private/Public).
#
# Pourquoi : le pare-feu Windows cree souvent la regle de node.exe uniquement pour le
# profil "Public", alors que le Wi-Fi est classe "Private" -> l'entrant est bloque et
# la TV affiche "Ce site est inaccessible".

$ErrorActionPreference = "Stop"

$estAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

if (-not $estAdmin) {
  Write-Host "Une fenetre UAC va s'ouvrir pour ajouter la regle pare-feu..." -ForegroundColor Yellow
  Start-Process -FilePath "powershell.exe" -Verb RunAs -ArgumentList @(
    "-NoProfile",
    "-ExecutionPolicy", "Bypass",
    "-File", "`"$PSCommandPath`""
  )
  exit
}

# Chemin du node.exe actuellement utilise (resolu depuis le PATH).
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = "C:\Program Files\nodejs\node.exe" }

$nom = "Compagnon Lecteur TV (Node.js)"

# Idempotent : on remplace une regle existante portant le meme nom.
Remove-NetFirewallRule -DisplayName $nom -ErrorAction SilentlyContinue | Out-Null
New-NetFirewallRule -DisplayName $nom -Direction Inbound -Action Allow -Program $node -Profile Any -Enabled True | Out-Null

Write-Host ""
Write-Host "OK - regle pare-feu ajoutee." -ForegroundColor Green
Write-Host "  Programme : $node"
Write-Host "  Profils   : Domain, Private, Public (Any)"
Write-Host "  Sens      : entrant (Inbound), action Autoriser"
Write-Host ""
Write-Host "La TV peut maintenant joindre le compagnon. Ouvre la page au token sur la TV."
Write-Host ""
Start-Sleep -Seconds 6
