$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Write-Host "Starting WinterShield (Strands Agent :8001, Backend :4000, Frontend :5173)..." -ForegroundColor Cyan

Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\agent'; .\.venv\Scripts\python.exe server.py"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\backend'; npm run dev"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\frontend'; npm run dev"

Write-Host "All 3 services launching! Open http://localhost:5173 once Vite starts." -ForegroundColor Green
