@echo off
title Painel de investimentos
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalador\iniciar.ps1"
if errorlevel 1 pause
