@echo off
rem Atmavictu - enotna lokalna aplikacija (zagon): najprej preverba licence in verige, potem stranski API proces + namizni exe (ali brskalnik).
rem Uporaba: atma-app.cmd [projektRoot]   (brez argumenta = trenutna mapa)
setlocal
set "ROOT=%~1"
if "%ROOT%"=="" set "ROOT=%CD%"
echo Atmavictu zaganjam... projekt: %ROOT%
if not exist build\src\workbenchApiServer.js (
  echo [atma-app] manjka build - najprej: npm install ^&^& npm test
  exit /b 1
)
rem Licenca in veriga projekta se prebereta ob vsakem zagonu (branje licence, ne samo obstoj fajla)
node build\src\atmaCli.js verify "%ROOT%" > "%TEMP%\atma-verify.txt" 2>&1
findstr /C:"VERIFY: PASS" "%TEMP%\atma-verify.txt" >nul
if %ERRORLEVEL%==0 (
  echo Veriga je preverjena: vse je v redu.
) else (
  echo POZOR: preverba ni uspela - preglej izpis spodaj, potem nadaljuj.
  type "%TEMP%\atma-verify.txt"
)
rem Knjižnica znanja (corpus) se priključi kot dodatna, samo za branje
set "EXTRA="
if exist canon set "EXTRA=%CD%\canon"
if not "%EXTRA%"=="" echo Knjižnica znanja (branje): %EXTRA%
start "Atmavictu API" /min node build\src\workbenchApiServer.js "%ROOT%" 4173 %EXTRA%
ping -n 3 127.0.0.1 >nul
echo Aplikacija tece na http://127.0.0.1:4173
if exist src-tauri\target\release\atmavictu.exe (
  start "" src-tauri\target\release\atmavictu.exe
) else (
  start "" http://127.0.0.1:4173
)
endlocal
