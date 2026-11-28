@echo off
cd /d "%~dp0"
if not exist node_modules call npm install
node render_dusk.mjs
pause
