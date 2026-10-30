# Regraba la pista de creditos empezando ANTES del arranque de la cancion
# (la primera toma empezo a t=10s con jerrylee ya sonando). Captura desde
# t~4s, 150 s: silencio + cancion completa + silencio.
$dosbox = "C:\Program Files (x86)\DOSBox-0.74-3\DOSBox.exe"
$caps = "C:\disketes\ultor\capture"
$outdir = "C:\disketes\ultor\tools\grabaciones"
$confTmp = Join-Path $env:TEMP "ultor-grabar.conf"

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
function CtrlF6 { KDown 0x11; KDown 0x75; KUp 0x75; KUp 0x11 }
function Enfocar($p) {
    for ($i = 0; $i -lt 10; $i++) {
        [Kbd]::ShowWindow($p.MainWindowHandle, 9) | Out-Null
        [Kbd]::SetForegroundWindow($p.MainWindowHandle) | Out-Null
        Start-Sleep -Milliseconds 500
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
Start-Sleep -Seconds 2
CtrlF6
Start-Sleep -Seconds 150
Enfocar $p | Out-Null
CtrlF6
Start-Sleep -Seconds 2
Enfocar $p | Out-Null
KDown 0x12; KDown 0x73; KUp 0x73; KUp 0x12
Start-Sleep -Seconds 3
Get-Process DOSBox -ErrorAction SilentlyContinue | Stop-Process -Force

$wav = Get-ChildItem "$caps\*.wav" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $wav) { Write-Output "!! no hay WAV"; exit 1 }
Move-Item $wav.FullName (Join-Path $outdir 'creditos-bis.wav') -Force
Write-Output ("-> grabaciones\creditos-bis.wav ({0:N1} MB)" -f ($wav.Length / 1MB))
