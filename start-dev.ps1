$procId = (Get-NetTCPConnection -LocalPort 3001 -ErrorAction SilentlyContinue).OwningProcess | Select-Object -First 1
if ($procId) { Stop-Process -Id $procId -Force; Start-Sleep -Seconds 1 }
Set-Location $PSScriptRoot
npx next dev --port 3001
