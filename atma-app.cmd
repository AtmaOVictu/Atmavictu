@echo off
rem Atmavictu - enotna lokalna aplikacija (zagon): stranski API proces + namizni exe (ali brskalnik).
rem Uporaba: atma-app.cmd [projektRoot]   (brez argumenta = trenutna mapa)
setlocal
set "ROOT=%~1"
if "%ROOT%"=="" set "ROOT=%CD%"
if not exist build\src\workbenchApiServer.js (
  echo [atma-app] manjka build - najprej: npm install ^&^& npm test
  exit /b 1
)
start "Atmavictu API" /min node build\src\workbenchApiServer.js "%ROOT%" 4173
timeout /t 2 /nobreak >nul
if exist src-tauri\target\release\atmavictu.exe (
  start "" src-tauri\target\release\atmavictu.exe
) else (
  start "" http://127.0.0.1:4173
)
endlocal
