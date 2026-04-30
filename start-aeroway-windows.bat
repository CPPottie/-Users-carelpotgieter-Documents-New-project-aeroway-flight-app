@echo off
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo AeroWay needs Node.js before it can start.
  echo.
  echo Opening the official Node.js download page.
  echo Please install the LTS version, then double-click this AeroWay launcher again.
  start "" "https://nodejs.org/en/download"
  pause
  exit /b 1
)

echo Starting AeroWay...
start "AeroWay Server" cmd /k "cd /d ""%~dp0"" && set HOST=0.0.0.0&& set PORT=5174&& node server.js"

timeout /t 3 /nobreak >nul
start "" "http://127.0.0.1:5174"

echo AeroWay should now be open in your browser.
echo Keep the AeroWay Server window open while using the app.
pause
