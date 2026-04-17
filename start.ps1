Write-Host "============================="
Write-Host "Starting AI Financial Advisor"
Write-Host "============================="

Write-Host "1. Starting FastAPI Backend..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd C:\Users\Collabera\.gemini\antigravity\scratch\robinhood_app; .\venv\Scripts\activate; uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000"

Write-Host "2. Starting React Frontend..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd C:\Users\Collabera\.gemini\antigravity\scratch\robinhood_app\frontend; npm run dev -- --host"

Write-Host ""
Write-Host "Services are starting in new windows."
Write-Host ""
Write-Host "To access on your phone, open one more terminal and run:"
Write-Host "ngrok http 5173"
Write-Host "Then open that ngrok url on your phone browser!"
