# Diagnostico con capturas de pantalla (Ctrl+F5) en momentos clave + audio
# (Ctrl+F6). Uso: .\diagnostico-pantallas.ps1 <nombre> <teclas> <pantallazos>
#   <nombre>       prefijo para los PNG en tools/grabaciones
#   <teclas>       lista "t:vk,t:vk" (ENTER=13, 3=51)
#   <pantallazos>  lista "t,t,t" de segundos desde el arranque de DOSBox
param([string]$Nombre, [string]$Teclas = '', [string]$Pantallazos)
$dosbox = "C:\Program Files (x86)\DOSBox-0.74-3\DOSBox.exe"
$caps = "C:\disketes\ultor\capture"
$outdir = "C:\disketes\ultor\tools\grabaciones"
$confTmp = Join-Path $env:TEMP "ultor-diag.conf"

$sig = @'
using System;
using System.Runtime.InteropServices;
public class Kbd {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
}
'@
Add-Type -TypeDefinition $sig
function KDown($vk) { [Kbd]::keybd_event($vk, 0, 0, [UIntPtr]::Zero) }
function KUp($vk) { [Kbd]::keybd_event($vk, 0, 2, [UIntPtr]::Zero) }
function CtrlF5 { KDown 0x11; KDown 0x74; KUp 0x74; KUp 0x11 }
function CtrlF6 { KDown 0x11; KDown 0x75; KUp 0x75; KUp 0x11 }
function Tecla($vk) { KDown $vk; KUp $vk }
function Enfocar($p) {
    for ($i = 0; $i -lt 10; $i++) {
        [Kbd]::ShowWindow($p.MainWindowHandle, 9) | Out-Null
        [Kbd]::SetForegroundWindow($p.MainWindowHandle) | Out-Null
        Start-Sleep -Milliseconds 400
        $fgPid = 0
        [Kbd]::GetWindowThreadProcessId([Kbd]::GetForegroundWindow(), [ref]$fgPid) | Out-Null
        if ($fgPid -eq $p.Id) { return $true }
    }
    return $false
}

@"
[sdl]
windowed=true
output=opengl
fullresolution=original

[dosbox]
machine=svga_s3
memsize=16
captures=$caps

[render]
aspect=true
scaler=normal2x

[cpu]
cycles=auto

[mixer]
nosound=false
rate=22050
blocksize=1024
prebuffer=20

[sblaster]
sbtype=sb16
sbbase=220
irq=7
dma=1
hdma=5
sbmixer=true
oplmode=auto
oplemu=default
oplrate=44100

[autoexec]
mount c C:\disketes\msdos\ultor\ULTOR
c:
cd subdir
sbfmdrv >nul
juego 0 0 E F
"@ | Out-File -FilePath $confTmp -Encoding ascii

$p = Start-Process $dosbox -ArgumentList "-conf", $confTmp -PassThru
if (-not (Enfocar $p)) { Write-Output "!! no consigo foco"; Stop-Process -Id $p.Id -Force; exit 1 }

$eventos = @()
foreach ($kv in $Teclas.Split(',')) {
    if (-not $kv) { continue }
    $t, $vk = $kv.Split(':')
    $eventos += @{ t = [int]$t; vk = [byte]$vk; tipo = 'tecla' }
}
foreach ($t in $Pantallazos.Split(',')) {
    if ($t) { $eventos += @{ t = [int]$t; vk = 0; tipo = 'pantallazo' } }
}
$eventos = @($eventos | Sort-Object { $_.t })

Start-Sleep -Seconds 8
CtrlF6   # audio de todo el diagnostico
$elapsed = 8
foreach ($e in $eventos) {
    $espera = $e.t - $elapsed
    if ($espera -gt 0) { Start-Sleep -Seconds $espera }
    $elapsed += [Math]::Max($espera, 0)
    if (-not (Enfocar $p)) { Write-Output "  (t=$($e.t) sin foco)"; continue }
    if ($e.tipo -eq 'tecla') { Tecla $e.vk; Write-Output "  tecla $($e.vk) a t=$($e.t)" }
    else { CtrlF5; Write-Output "  pantallazo a t=$($e.t)" }
}
$resta = $eventos[-1].t + 20 - $elapsed
if ($resta -gt 0) { Start-Sleep -Seconds $resta }
Enfocar $p | Out-Null
CtrlF6
Start-Sleep -Seconds 2
Enfocar $p | Out-Null
KDown 0x12; KDown 0x73; KUp 0x73; KUp 0x12
Start-Sleep -Seconds 3
Get-Process DOSBox -ErrorAction SilentlyContinue | Stop-Process -Force

$pngs = Get-ChildItem "$caps\*.png" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime
for ($i = 0; $i -lt $pngs.Count; $i++) {
    Move-Item $pngs[$i].FullName (Join-Path $outdir ($Nombre + '-' + $i + '.png')) -Force
    Write-Output ("  {0}-{1}.png" -f $Nombre, $i)
}
$wav = Get-ChildItem "$caps\*.wav" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if ($wav) { Move-Item $wav.FullName (Join-Path $outdir ($Nombre + '.wav')) -Force; Write-Output ("  {0}.wav" -f $Nombre) }
