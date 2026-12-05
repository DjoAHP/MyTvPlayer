@echo off
cd /d "%~dp0"
echo Ajout de la regle pare-feu pour le compagnon (droits admin requis)...
powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\allow-firewall.ps1"
pause
