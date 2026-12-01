@echo off
REM Starts a local web server and opens the game (camera + WebXR need http://localhost or https).
cd /d "%~dp0"
start "" http://localhost:8080
where python >nul 2>nul && (python -m http.server 8080 & goto :eof)
where py >nul 2>nul && (py -m http.server 8080 & goto :eof)
npx --yes http-server -p 8080 -c-1
