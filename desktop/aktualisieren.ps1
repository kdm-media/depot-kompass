# Depot-Kompass Desktop aktualisieren (Windows, PowerShell) - ab 0.90.
# Holt die neue Version von GitHub (git pull) und baut den Container neu. Deine Daten in daten\ bleiben erhalten.
# Aufruf im Ordner desktop:   powershell -ExecutionPolicy Bypass -File aktualisieren.ps1
$ErrorActionPreference = "Stop"
Set-Location -Path $PSScriptRoot
git -C .. rev-parse --is-inside-work-tree *> $null
if ($LASTEXITCODE -ne 0) {
  Write-Host "Dieser Ordner kommt aus einer ZIP, nicht aus Git."
  Write-Host "Neue ZIP von GitHub laden, den Ordner daten\ (und .env) hinueberkopieren - siehe README, Abschnitt Aktualisieren."
  exit 1
}
git -C .. pull --ff-only; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
docker compose build --pull; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
docker compose up -d; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host "Fertig -> http://127.0.0.1:8098 (oder dein Port aus .env)"
