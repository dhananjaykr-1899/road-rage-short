@echo off
cd /d "%~dp0"
if not exist node_modules\playwright-core (
  echo Installing playwright-core once...
  call npm install
)
node render.mjs
pause
