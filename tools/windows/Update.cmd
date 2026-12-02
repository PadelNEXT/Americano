@echo off
rem Pulls the newest version from GitHub (master) and restarts the local server. Data in C:\PadelData is not touched.
rem Runs from a temp copy, because git pull may replace this file while cmd is still reading it.
if not "%~1"=="--run" (
  copy /y "%~f0" "%TEMP%\padel-update.cmd" >nul
  "%TEMP%\padel-update.cmd" --run "%~dp0"
  exit /b
)
set "HERE=%~2"
cd /d "%HERE%..\.."
echo Updating Padel Americano...
git pull --ff-only
if errorlevel 1 (
  echo Update failed. Nothing was changed.
  pause
  exit /b 1
)
if not exist C:\PadelData\server.pid goto start
set /p PID=<C:\PadelData\server.pid
taskkill /FI "PID eq %PID%" /FI "IMAGENAME eq node.exe" /F >nul 2>nul
timeout /t 1 /nobreak >nul
:start
wscript "%HERE%Americano.vbs"
echo Done. Press F5 once in the app window to load the new version.
pause
