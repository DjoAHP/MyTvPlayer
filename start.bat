@echo off
cd /d "%~dp0"
if not exist node_modules (
  echo Installation des dependances...
  call npm install
)
if not exist bin\platform-tools\adb.exe (
  echo Telechargement de adb...
  call npm run get-adb
)
REM Cree le raccourci bureau au premier lancement (sans effet les fois suivantes).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\creer-raccourci.ps1" -SiAbsent
call npm start
pause
