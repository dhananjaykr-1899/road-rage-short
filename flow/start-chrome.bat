@echo off
rem Opens a separate Chrome profile that the script can control (port 9222, this PC only).
rem Sign in to Google in this window once; the profile remembers it.
set "PROFILE=%LOCALAPPDATA%\InkFlowChrome"
set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" (echo Chrome not found. & pause & exit /b 1)
start "" "%CHROME%" --remote-debugging-port=9222 --disable-background-timer-throttling --disable-backgrounding-occluded-windows --disable-renderer-backgrounding --remote-debugging-address=127.0.0.1 --user-data-dir="%PROFILE%" "https://flow.google.com/"
