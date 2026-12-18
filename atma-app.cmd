@echo off
rem Atmavictu - EDINA datoteka za zagon (dvoklik). Odpre python kontrolno okno (atma-gui.py),
rem ki preveri verigo, zazene lokalni API in odpre aplikacijo (exe ali brskalnik).
rem Uporaba: atma-app.cmd [projektRoot]   (brez argumenta = trenutna mapa)
setlocal
set "ROOT=%~1"
if "%ROOT%"=="" set "ROOT=%CD%"
set "APP=%~dp0"
if not exist "%APP%atma-gui.py" (
  echo [atma-app] manjka atma-gui.py - najprej: git pull
  exit /b 1
)
where python >nul 2>&1
if %ERRORLEVEL%==0 (
  start "" pythonw "%APP%atma-gui.py" "%ROOT%"
  exit /b 0
)
rem rezerva brez pythona: samo preverba + API + brskalnik
if not exist "%APP%build\src\workbenchApiServer.js" (
  echo [atma-app] manjka build - najprej: npm install ^&^& npm test
  exit /b 1
)
node "%APP%build\src\atmaCli.js" verify "%ROOT%"
start "Atmavictu API" /min node "%APP%build\src\workbenchApiServer.js" "%ROOT%" 4173
ping -n 3 127.0.0.1 >nul
start "" http://127.0.0.1:4173
endlocal
