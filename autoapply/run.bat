@echo off
cd /d "%~dp0"
py -3 autoapply.py %*
pause
