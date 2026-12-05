# Crée (ou remplace) un raccourci « MyTvPlayer » sur le bureau Windows.
# Le raccourci lance start.bat et utilise l'icône du logo.
#
# Usage (PowerShell) :
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\creer-raccourci.ps1
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\creer-raccourci.ps1 -SiAbsent
#
# -SiAbsent : ne fait rien si le raccourci existe déjà (appelé par start.bat pour
#             ne le créer qu'au premier lancement, sans écraser un raccourci existant).

param(
  [switch]$SiAbsent
)

$ErrorActionPreference = "Stop"

$racine = Split-Path -Parent $PSScriptRoot            # la racine du projet
$start  = Join-Path $racine "start.bat"
$ico    = Join-Path $racine "assets\logo-mytvplayer.ico"
$bureau = [Environment]::GetFolderPath("Desktop")
$lien   = Join-Path $bureau "MyTvPlayer.lnk"

# Premier lancement via start.bat : si le raccourci est déjà là, on ne touche à rien.
if ($SiAbsent -and (Test-Path $lien)) {
  exit 0
}

if (-not (Test-Path $start)) {
  throw "start.bat introuvable : $start"
}

$ws = New-Object -ComObject WScript.Shell
$sc = $ws.CreateShortcut($lien)
$sc.TargetPath       = $start
$sc.WorkingDirectory = $racine
$sc.Description      = "Lancer le compagnon MyTvPlayer"
$sc.WindowStyle      = 1
if (Test-Path $ico) { $sc.IconLocation = "$ico,0" }
$sc.Save()

Write-Host "Raccourci cree : $lien"
