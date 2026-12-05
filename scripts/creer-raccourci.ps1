# Crée (ou remplace) un raccourci « MyTvPlayer » sur le bureau Windows.
# Le raccourci lance start.bat et utilise l'icône du logo.
#
# Usage (PowerShell) :
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\creer-raccourci.ps1

$ErrorActionPreference = "Stop"

$companion = Split-Path -Parent $PSScriptRoot            # ...\companion
$start     = Join-Path $companion "start.bat"
$ico       = Join-Path $companion "assets\logo-mytvplayer.ico"
$bureau    = [Environment]::GetFolderPath("Desktop")
$lien      = Join-Path $bureau "MyTvPlayer.lnk"

if (-not (Test-Path $start)) {
  throw "start.bat introuvable : $start"
}

$ws = New-Object -ComObject WScript.Shell
$sc = $ws.CreateShortcut($lien)
$sc.TargetPath       = $start
$sc.WorkingDirectory = $companion
$sc.Description      = "Lancer le compagnon MyTvPlayer"
$sc.WindowStyle      = 1
if (Test-Path $ico) { $sc.IconLocation = "$ico,0" }
$sc.Save()

Write-Host "Raccourci cree : $lien"
