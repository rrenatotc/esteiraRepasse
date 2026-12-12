# Depois que o PC hiberna, a conexão do Evolution com o WhatsApp fica
# "congelada": diz conectado, mas nada sai. Esta tarefa reinicia o Evolution
# 30 s depois que o Windows acorda. Rode uma vez:
#   powershell -ExecutionPolicy Bypass -File .\ao-acordar.ps1
$Pasta = $PSScriptRoot
$pm2 = "$Pasta\node_modules\.bin\pm2.cmd"
$classe = Get-CimClass -ClassName MSFT_TaskEventTrigger -Namespace Root/Microsoft/Windows/TaskScheduler
$gatilho = New-CimInstance -CimClass $classe -ClientOnly
$gatilho.Enabled = $true
$gatilho.Subscription = '<QueryList><Query Id="0" Path="System"><Select Path="System">*[System[Provider[@Name=''Microsoft-Windows-Power-Troubleshooter''] and EventID=1]]</Select></Query></QueryList>'
$gatilho.Delay = 'PT30S'
$acao = New-ScheduledTaskAction -Execute $pm2 -Argument 'restart evolution' -WorkingDirectory $Pasta
$config = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName 'Esteira WhatsApp - ao acordar' -Action $acao -Trigger $gatilho -Settings $config -Force | Out-Null
Write-Host 'Pronto: o Evolution vai reiniciar sozinho sempre que o PC acordar.' -ForegroundColor Green
