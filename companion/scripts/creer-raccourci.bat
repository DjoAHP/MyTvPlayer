@echo off
REM Cree le raccourci MyTvPlayer sur le bureau (relancable).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0creer-raccourci.ps1"
pause
