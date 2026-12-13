@echo off
cd /d "%~dp0"
echo Setting up Job Hunt HQ auto-apply...
where py >nul 2>nul
if errorlevel 1 (
  echo.
  echo Python is not installed.
  echo Install it from https://www.python.org/downloads/ then run setup.bat again.
  echo On the first installer screen tick "Add python.exe to PATH".
  pause
  exit /b 1
)
py -3 -m pip install --upgrade pip
py -3 -m pip install -r requirements.txt
py -3 -m playwright install chromium
echo.
echo Setup finished. Double-click run.bat to start applying.
pause
