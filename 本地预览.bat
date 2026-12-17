@echo off
cd /d "%~dp0"

where py >nul 2>nul
if %errorlevel%==0 (
  py -3 "preview.py"
  goto :end
)

where python >nul 2>nul
if %errorlevel%==0 (
  python "preview.py"
  goto :end
)

echo Python 3 was not found.
echo Install it from https://www.python.org/downloads/ and tick "Add Python to PATH".
pause

:end
