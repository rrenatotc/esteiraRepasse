# Instala n8n + Evolution API neste PC, sem Docker. Rode no PowerShell, nesta pasta:
#   powershell -ExecutionPolicy Bypass -File .\instalar.ps1
# Pode rodar de novo: refaz o que faltar e reinicia os serviços.
$ErrorActionPreference = 'Stop'
$Pasta = $PSScriptRoot
Set-Location $Pasta

function Passo($texto) { Write-Host "`n==> $texto" -ForegroundColor Cyan }
function Falha($texto) { Write-Host "`nERRO: $texto" -ForegroundColor Red; exit 1 }
# Roda um comando ignorando saída e avisos. Pelo cmd, porque no Windows PowerShell
# um aviso em stderr redirecionado vira erro e, com 'Stop', interrompe o script.
function Quieto($comando) { cmd /c "$comando >nul 2>&1" }

# 1. Pré-requisitos ---------------------------------------------------------
Passo 'Conferindo Node.js e Git'
$node = (Get-Command node -ErrorAction SilentlyContinue)
if (-not $node) { Falha 'Node.js não encontrado. Instale o Node 24 LTS (nodejs.org) e rode de novo.' }
$versao = [int]((node -v).TrimStart('v').Split('.')[0])
if ($versao -lt 24) { Falha "O n8n precisa do Node 24 ou mais novo (este PC tem $(node -v))." }
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Falha 'Git não encontrado. Instale o Git for Windows e rode de novo.' }

$livreGB = [math]::Round((Get-PSDrive C).Free / 1GB, 1)
$minimoGB = if (Test-Path "$Pasta\node_modules\n8n") { 2 } else { 3 }  # n8n já instalado: falta só o Evolution
if ($livreGB -lt $minimoGB) { Falha "Só $livreGB GB livres no C:. Libere pelo menos $minimoGB GB antes de instalar." }

# 2. Configuração -----------------------------------------------------------
Passo 'Lendo o .env'
if (-not (Test-Path "$Pasta\.env")) {
  Copy-Item "$Pasta\.env.example" "$Pasta\.env"
  Falha "Criei o arquivo .env nesta pasta. Preencha SUPABASE_SERVICE_KEY, EVOLUTION_DATABASE_URL e EVOLUTION_API_KEY e rode de novo."
}
$cfg = @{}
Get-Content "$Pasta\.env" | ForEach-Object {
  if ($_ -match '^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$') { $cfg[$Matches[1]] = $Matches[2] }
}
foreach ($k in 'SUPABASE_URL', 'SUPABASE_SERVICE_KEY', 'EVOLUTION_DATABASE_URL', 'EVOLUTION_API_KEY') {
  if (-not $cfg[$k] -or $cfg[$k] -match '\[SENHA\]') { Falha "Preencha $k no arquivo .env." }
}
$VersaoEvolution = if ($cfg['EVOLUTION_VERSAO']) { $cfg['EVOLUTION_VERSAO'] } else { '2.3.7' }

# 3. n8n e PM2 ----------------------------------------------------------------
Passo 'Instalando n8n e PM2 (alguns minutos)'
npm install --omit=dev --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { Falha 'npm install falhou. Se o erro for ENOSPC, falta espaço no C:.' }
Quieto 'npm cache clean --force'  # o cache do npm passa de 1 GB; libera disco

# 4. Evolution API ------------------------------------------------------------
Passo "Baixando o Evolution API $VersaoEvolution"
if (-not (Test-Path "$Pasta\evolution-api")) {
  git clone --depth 1 --branch $VersaoEvolution https://github.com/EvolutionAPI/evolution-api.git "$Pasta\evolution-api"
  if ($LASTEXITCODE -ne 0) { Falha 'Não consegui baixar o Evolution API.' }
}

# O Prisma do Evolution lê o .env da pasta dele.
@"
DATABASE_PROVIDER=postgresql
DATABASE_CONNECTION_URI=$($cfg['EVOLUTION_DATABASE_URL'])
"@ | Set-Content -Encoding utf8 "$Pasta\evolution-api\.env"

Push-Location "$Pasta\evolution-api"
try {
  Passo 'Instalando o Evolution API (alguns minutos)'
  npm install --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { Falha 'npm install do Evolution falhou. Se o erro for ENOSPC, falta espaço no C:.' }
  Quieto 'npm cache clean --force'
  Passo 'Criando as tabelas do Evolution no Supabase (schema evolution)'
  npm run db:generate
  if ($LASTEXITCODE -ne 0) { Falha 'db:generate falhou.' }
  # Versão Windows do comando (a padrão usa rm/cp do Linux). Limpa a cópia antiga antes.
  if (Test-Path "$Pasta\evolution-api\prisma\migrations") { Remove-Item -Recurse -Force "$Pasta\evolution-api\prisma\migrations" }
  npm run db:deploy:win
  if ($LASTEXITCODE -ne 0) { Falha 'db:deploy falhou. Confira EVOLUTION_DATABASE_URL (Session pooler, porta 5432).' }
  Passo 'Compilando o Evolution API'
  npm run build
  if ($LASTEXITCODE -ne 0) { Falha 'build do Evolution falhou.' }
} finally {
  Pop-Location
}

# 5. Sobe tudo com PM2 --------------------------------------------------------
Passo 'Iniciando n8n e Evolution'
$pm2 = "$Pasta\node_modules\.bin\pm2.cmd"
Push-Location "$Pasta\node_modules\.bin"; Quieto 'pm2.cmd delete all'; Pop-Location
& $pm2 start "$Pasta\ecosystem.config.js"
& $pm2 save

# 6. Religar quando o Windows iniciar (ao entrar no usuário) -----------------
Passo 'Agendando para iniciar junto com o Windows'
$acao = New-ScheduledTaskAction -Execute $pm2 -Argument 'resurrect' -WorkingDirectory $Pasta
$gatilho = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$config = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit 0
Register-ScheduledTask -TaskName 'Esteira WhatsApp' -Action $acao -Trigger $gatilho -Settings $config -Force | Out-Null

Write-Host "`nPronto." -ForegroundColor Green
Write-Host 'Próximos passos (LEIA-ME.md):'
Write-Host '  1. Abra http://127.0.0.1:5678, crie o login do n8n e importe os 3 arquivos da pasta workflows.'
Write-Host '  2. Rode .\conectar.ps1 e leia o QR Code com o celular do chip da empresa.'
