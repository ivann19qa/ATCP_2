@echo off
setlocal

REM Zapusk GUI bez IDE iz kornya proekta.
cd /d "%~dp0"

REM Port mozhno pereopredelit do zapuska, naprimer: set GUI_PORT=3031
if not defined GUI_PORT set "GUI_PORT=3030"

REM Startuem server GUI v otdelnom okne.
start "BH AutoTests GUI" cmd /c "npm run gui"

REM Daem serveru podnyatsya i otkryvaem brauzer.
timeout /t 2 >nul
start "" "http://localhost:%GUI_PORT%"

echo GUI zapushchen. Eto okno mozhno zakryt posle raboty.
pause
