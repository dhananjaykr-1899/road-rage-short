@echo off
cd /d "%~dp0"
if not exist node_modules\playwright-core (
  call npm install
)
node render_first20.mjs
pause
