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
call npm start
pause
