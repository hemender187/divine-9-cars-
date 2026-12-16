@echo off
title THE DIVINE 9 CARS - website running (close this window to stop)

rem Works from the website folder, or from anywhere if the folder is in the usual place.
set "SITE=%~dp0"
if not exist "%SITE%package.json" set "SITE=C:\divine 9 cars\divine9-cars-all\1-website-with-admin\"
if not exist "%SITE%package.json" (
  echo Could not find the website folder.
  echo Put this file inside the 1-website-with-admin folder and try again.
  pause
  exit /b
)
cd /d "%SITE%"

if not exist "node_modules" (
  echo First start: installing website packages, please wait 1-2 minutes...
  call npm.cmd install
)

echo Starting THE DIVINE 9 CARS...
echo Website:     http://localhost:5173
echo Admin panel: http://localhost:5173/admin
echo.
echo Keep this window open while you work. Close it to stop the website.
echo.
start "" cmd /c "timeout /t 5 /nobreak >/dev/null & start http://localhost:5173/admin"
call npm.cmd run dev
pause
