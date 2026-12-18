@echo off
rem Atmavictu - EDINA datoteka za zagon (dvoklik). Odpre python kontrolno okno (atma-gui.py),
rem ki preverja verigo in zažene LOKALNO aplikacijo (exe z vgrajenim UI, brez streznika). Brez exeja ni zagona.
rem Uporaba: atma-app.cmd [projektRoot]   (brez argumenta = mapa aplikacije %~dp0, NE trenutna mapa procesa)
setlocal
set "ROOT=%~1"
if "%ROOT%"=="" set "ROOT=%~dp0"
set "APP=%~dp0"
if not exist "%APP%atma-gui.py" (
  echo [atma-app] manjka atma-gui.py - najprej: git pull
  exit /b 1
)
where python >nul 2>&1
if %ERRORLEVEL%==0 (
  start "" pythonw "%APP%atma-gui.py" "%ROOT%"
) else (
  echo [atma-app] manjka python - namesti ga; brez kontrolnega okna ni zagona.
  exit /b 1
)
endlocal
