@echo off
rem Scene UI: review a kit scene frame by frame (opens the newest scene; pick another in the top bar; no rendering unless you click Render)
cd /d %~dp0
rem close an editor server that is still running from an earlier session (it would serve old code)
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":5173 " ^| findstr LISTENING') do taskkill /F /PID %%p >nul 2>&1
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:5173/scene.html"
node editor\server.js
pause
