# Conecta o chip da empresa: cria a instância no Evolution (se faltar) e abre o
# QR Code para ler no celular (WhatsApp > Aparelhos conectados > Conectar).
#   powershell -ExecutionPolicy Bypass -File .\conectar.ps1
$ErrorActionPreference = 'Stop'
$Pasta = $PSScriptRoot
$cfg = @{}
Get-Content "$Pasta\.env" | ForEach-Object {
  if ($_ -match '^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$') { $cfg[$Matches[1]] = $Matches[2] }
}
$instancia = if ($cfg['EVOLUTION_INSTANCIA']) { $cfg['EVOLUTION_INSTANCIA'] } else { 'repasse' }
$cab = @{ apikey = $cfg['EVOLUTION_API_KEY'] }
$base = 'http://127.0.0.1:8080'

try {
  $estado = Invoke-RestMethod "$base/instance/connectionState/$instancia" -Headers $cab
  if ($estado.instance.state -eq 'open') {
    Write-Host 'O WhatsApp já está conectado.' -ForegroundColor Green
    exit 0
  }
} catch {
  Write-Host "Criando a instância '$instancia'"
  $corpo = @{ instanceName = $instancia; integration = 'WHATSAPP-BAILEYS'; qrcode = $true } | ConvertTo-Json
  Invoke-RestMethod "$base/instance/create" -Method Post -Headers $cab -ContentType 'application/json' -Body $corpo | Out-Null
}

$qr = Invoke-RestMethod "$base/instance/connect/$instancia" -Headers $cab
if (-not $qr.base64) { Write-Host 'O Evolution não devolveu o QR Code. Veja: node_modules\.bin\pm2 logs evolution' -ForegroundColor Red; exit 1 }
$arquivo = Join-Path $env:TEMP 'whatsapp-qrcode.png'
[IO.File]::WriteAllBytes($arquivo, [Convert]::FromBase64String(($qr.base64 -replace '^data:image/png;base64,', '')))
Start-Process $arquivo
Write-Host 'Leia o QR Code no celular do chip: WhatsApp > Aparelhos conectados > Conectar um aparelho.'
Write-Host 'O código vale cerca de 40 segundos; se expirar, rode este script de novo.'
