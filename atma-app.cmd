@echo off
rem Atmavictu - enotna lokalna aplikacija (zagon): najprej preverba licence in verige, potem namizni exe (vgrajen UI, VBL revizija prek nativnih ukazov) ali brskalnik prek lokalnega API streznika.
rem Uporaba: atma-app.cmd [projektRoot]   (brez argumenta = trenutna mapa)
rem POZOR: poti do programa so vezane na mapo tega skripta (%~dp0), ne na trenutno mapo (PADC-458).
setlocal
set "ROOT=%~1"
if "%ROOT%"=="" set "ROOT=%CD%"
set "APP=%~dp0"
echo Atmavictu zaganjam... projekt: %ROOT%
if not exist "%APP%build\src\workbenchApiServer.js" (
  echo [atma-app] manjka build - najprej: npm install ^&^& npm test
  exit /b 1
)
rem Licenca in veriga projekta se prebereta ob vsakem zagonu (branje licence, ne samo obstoj fajla)
node "%APP%build\src\atmaCli.js" verify "%ROOT%" > "%TEMP%\atma-verify.txt" 2>&1
findstr /C:"VERIFY: PASS" "%TEMP%\atma-verify.txt" >nul
if %ERRORLEVEL%==0 (
  echo Veriga je preverjena: vse je v redu.
) else (
  echo POZOR: preverba ni uspela - preglej izpis spodaj, potem nadaljuj.
  type "%TEMP%\atma-verify.txt"
)
rem Knjižnica znanja (corpus) se priključi kot dodatna, samo za branje
set "EXTRA="
if exist "%APP%canon" set "EXTRA=%APP%canon"
if not "%EXTRA%"=="" echo Knjižnica znanja (branje): %EXTRA%
start "Atmavictu API" /min node "%APP%build\src\workbenchApiServer.js" "%ROOT%" 4173 %EXTRA%
ping -n 3 127.0.0.1 >nul
if exist "%APP%src-tauri\target\release\atmavictu.exe" (
  echo Zaganjam NAMIZNO aplikacijo - lokalno okno, vgrajen UI, revizija VBL brez streznika...
  start "" "%APP%src-tauri\target\release\atmavictu.exe"
) else (
  echo Ni exeja - odpiram brskalnik na lokalnem naslovu http://127.0.0.1:4173
  start "" http://127.0.0.1:4173
)
endlocal
