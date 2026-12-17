@echo off
setlocal
cd /d "%~dp0plugins\context-lens"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File ".\open.ps1"
if errorlevel 1 pause

