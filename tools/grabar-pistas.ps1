# Graba las 5 pistas de musica de ULTOR desde DOSBox (Ctrl+F6 captura el
# mixer OPL). Una ejecucion de DOSBox por pista: monta el directorio de juego
# (copias patcheadas para forzar estados), carga sbfmdrv (GO.BAT no sirve en
# DOSBox: no existe el dispositivo EMMXXXX0) y lanza juego 0 0 E F.
# Teclas por keybd_event (SendKeys no era fiable) con foco verificado por
# Win32. El WAV queda en tools/grabaciones/<pista>.wav para el analisis.
$dosbox = "C:\Program Files (x86)\DOSBox-0.74-3\DOSBox.exe"
$caps = "C:\disketes\ultor\capture"
$outdir = "C:\disketes\ultor\tools\grabaciones"
$confTmp = Join-Path $env:TEMP "ultor-grabar.conf"
New-Item -ItemType Directory -Force $outdir | Out-Null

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
function Tecla($vk) { KDown $vk; KUp $vk }
function Enfocar($p) {
    for ($i = 0; $i -lt 10; $i++) {
        [Kbd]::ShowWindow($p.MainWindowHandle, 9) | Out-Null   # SW_RESTORE
        [Kbd]::SetForegroundWindow($p.MainWindowHandle) | Out-Null
        Start-Sleep -Milliseconds 500
        $fgPid = 0
        [Kbd]::GetWindowThreadProcessId([Kbd]::GetForegroundWindow(), [ref]$fgPid) | Out-Null
        if ($fgPid -eq $p.Id) { return $true }
    }
    return $false
}

function Escribir-Conf($mount) {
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
mount c $mount
c:
cd subdir
sbfmdrv >nul
juego 0 0 E F
"@ | Out-File -FilePath $confTmp -Encoding ascii
}

# teclas: ENTER en PULSA PARA CONTINUAR (t=20), 3 en el menu = JUGAR (t=26)
$pistas = @(
    @{ nombre = 'creditos'; mount = 'C:\disketes\msdos\ultor\ULTOR';        captura = 10; dur = 540; teclas = @() },
    @{ nombre = 'menu';     mount = 'C:\disketes\msdos\ultor\ULTOR';        captura = 10; dur = 540; teclas = @(@(20, 0x0D)) },
    @{ nombre = 'juego';    mount = 'C:\disketes\msdos\ultor\ULTOR-JUEGO';  captura = 10; dur = 600; teclas = @(@(20, 0x0D), @(26, 0x33)) },
    @{ nombre = 'muerte';   mount = 'C:\disketes\msdos\ultor\ULTOR-MUERTE'; captura = 10; dur = 480; teclas = @(@(20, 0x0D), @(26, 0x33)) },
    @{ nombre = 'final';    mount = 'C:\disketes\msdos\ultor\ULTOR-FINAL';  captura = 10; dur = 600; teclas = @(@(20, 0x0D), @(26, 0x33)) }
)

foreach ($t in $pistas) {
    Write-Output ("=== {0}: {1} ({2}s de captura)" -f $t.nombre, $t.mount, $t.dur)
    Escribir-Conf $t.mount
    $p = Start-Process $dosbox -ArgumentList "-conf", $confTmp -PassThru
    if (-not (Enfocar $p)) { Write-Output "  !! no consigo foco"; Stop-Process -Id $p.Id -Force; continue }

    Start-Sleep -Seconds $t.captura
    CtrlF6                                    # iniciar grabacion
    $elapsed = 0
    foreach ($k in $t.teclas) {
        $espera = $k[0] - $t.captura - $elapsed
        if ($espera -gt 0) { Start-Sleep -Seconds $espera }
        Enfocar $p | Out-Null
        Tecla $k[1]
        $elapsed += $espera
        Write-Output ("  tecla {0} a t={1}s" -f $k[1], $k[0])
    }
    $resta = $t.dur - $elapsed
    if ($resta -gt 0) { Start-Sleep -Seconds $resta }
    Enfocar $p | Out-Null
    CtrlF6                                    # parar grabacion
    Start-Sleep -Seconds 2
    Enfocar $p | Out-Null
    KDown 0x12; KDown 0x73; KUp 0x73; KUp 0x12   # ALT+F4 cierra el WAV como es debido
    Start-Sleep -Seconds 3
    Get-Process DOSBox -ErrorAction SilentlyContinue | Stop-Process -Force

    $wav = Get-ChildItem "$caps\*.wav" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (-not $wav) { Write-Output "  !! no hay WAV"; continue }
    Move-Item $wav.FullName (Join-Path $outdir ($t.nombre + '.wav')) -Force
    Write-Output ("  -> grabaciones\{0}.wav ({1:N1} MB)" -f $t.nombre, ($wav.Length / 1MB))
}
Write-Output 'FIN'
