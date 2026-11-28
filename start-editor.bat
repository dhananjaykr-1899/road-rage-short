@echo off
cd /d %~dp0
rem optional live Claude chat: set ANTHROPIC_API_KEY=sk-ant-...
start http://localhost:5173
node editor\server.js %*
