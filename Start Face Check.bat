@echo off
title Face Check
cd /d "%~dp0"
where py >nul 2>nul && (py serve.py) || (python serve.py)
if errorlevel 1 pause
