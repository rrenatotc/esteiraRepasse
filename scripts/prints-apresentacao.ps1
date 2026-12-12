# Tira os prints da Esteira para a apresentação. Você navega; o script fotografa
# só a janela da Esteira (nada mais da tela) e salva com o nome de cada tela.
#   powershell -ExecutionPolicy Bypass -File .\scripts\prints-apresentacao.ps1
Add-Type -AssemblyName System.Drawing
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class Janela {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int s);
}
'@

$destino = Join-Path $env:USERPROFILE 'Desktop\prints-esteira'
New-Item -ItemType Directory -Force $destino | Out-Null

$telas = @(
  @('01-consulta', 'Consultar: digite uma placa que já tenha venda e clique em Consultar'),
  @('02-registrar', 'Registrar venda (entre com um usuário vendedor ou use o menu Registrar): passo da placa'),
  @('03-fila', 'Fila, com uma demanda selecionada mostrando o detalhe à direita'),
  @('04-detalhe-pasta', 'Fila: role o detalhe até aparecer o bloco "Pasta do carro"'),
  @('05-documentos', 'Documentos (as colunas do processo depois da nota)'),
  @('06-whatsapp', 'WhatsApp, com uma conversa aberta'),
  @('07-estoque', 'Estoque'),
  @('08-planilha', 'Planilha'),
  @('09-painel', 'Painel'),
  @('10-fipe', 'FIPE, com um carro consultado'),
  @('11-lojistas', 'Lojistas'),
  @('12-ajustes', 'Ajustes (role até "Pastas dos documentos")')
)

function Fotografar([string]$nome) {
  $p = Get-Process EsteiraRepasse, electron -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
  if (-not $p) { Write-Host 'Não achei a janela da Esteira aberta.' -ForegroundColor Red; return }
  $h = $p.MainWindowHandle
  [Janela]::ShowWindow($h, 9) | Out-Null
  [Janela]::SetForegroundWindow($h) | Out-Null
  Start-Sleep -Milliseconds 700
  $r = New-Object Janela+RECT
  # Retângulo sem a sombra da janela (DWMWA_EXTENDED_FRAME_BOUNDS = 9).
  if ([Janela]::DwmGetWindowAttribute($h, 9, [ref]$r, 16) -ne 0) { [Janela]::GetWindowRect($h, [ref]$r) | Out-Null }
  $l = $r.R - $r.L; $a = $r.B - $r.T
  $bmp = New-Object System.Drawing.Bitmap $l, $a
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen($r.L, $r.T, 0, 0, $bmp.Size)
  $arquivo = Join-Path $destino "$nome.png"
  $bmp.Save($arquivo, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
  Write-Host "  salvo: $arquivo" -ForegroundColor Green
}

Write-Host "Deixe a Esteira aberta e maximizada. Para cada tela: abra na Esteira, volte aqui e aperte Enter."
Write-Host "Digite p + Enter para pular uma tela.`n"
foreach ($t in $telas) {
  $resp = Read-Host "[$($t[0])] $($t[1])"
  if ($resp -eq 'p') { continue }
  Fotografar $t[0]
}
Write-Host "`nPronto. Os prints estão em $destino" -ForegroundColor Green
explorer $destino
