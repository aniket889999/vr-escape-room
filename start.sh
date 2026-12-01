#!/usr/bin/env sh
# Starts a local web server (camera + WebXR need http://localhost or https).
cd "$(dirname "$0")" || exit 1
echo "Open http://localhost:8080"
if command -v python3 >/dev/null; then python3 -m http.server 8080; else npx --yes http-server -p 8080 -c-1; fi
