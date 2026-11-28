@echo off
rem usage: init-video.bat <DDMMYYYY>_<script_name> [--force]   (folder must contain script\shots.json)
cd /d %~dp0
node tools\init-video.cjs %*
pause
