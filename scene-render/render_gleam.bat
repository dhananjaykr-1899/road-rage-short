@echo off
cd /d "%~dp0"
if not exist node_modules\playwright-core (
  call npm install
)
rem optional first argument = scene name (default highway_gleam), e.g. render_gleam.bat high_beam_patrol_karma
if not "%~1"=="" set SCENE=%~1
node render_gleam.mjs
pause
