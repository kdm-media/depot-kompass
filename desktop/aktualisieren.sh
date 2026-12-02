#!/bin/sh
# Depot-Kompass Desktop aktualisieren (Linux/macOS) - ab 0.90.
# Holt die neue Version von GitHub (git pull) und baut den Container neu. Deine Daten in daten/ bleiben erhalten.
# Aufruf im Ordner desktop:   sh aktualisieren.sh
set -e
cd "$(dirname "$0")"
if ! git -C .. rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "Dieser Ordner kommt aus einer ZIP, nicht aus Git."
  echo "Neue ZIP von GitHub laden, den Ordner daten/ (und .env) hinueberkopieren - siehe README, Abschnitt Aktualisieren."
  exit 1
fi
git -C .. pull --ff-only
docker compose build --pull
docker compose up -d
V=$(grep -o 'versionName="[^"]*"' ../AndroidManifest.xml | cut -d'"' -f2)
echo "Fertig - Version $V -> http://127.0.0.1:8098 (oder dein Port aus .env)"
