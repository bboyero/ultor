# v4 — grabación de pistas de ULTOR en DOSBox, versión verificada a fondo
# (24-nov-2026). Lecciones de las pruebas:
#  - El foco debe ir a la ventana SDL (título "DOSBox 0.74..."), no a la
#    "Status Window": MainWindowHandle era la consola y las teclas se perdían.
#  - SetForegroundWindow falla por el candado de Windows: AttachThreadInput.
#  - Las teclas de dígito (3=JUGAR) no llegan con el teclado español:
#    keyboardlayout=us. PERO con layout=us el CTRL-F6 deja de funcionar,
#    así que recwave se reasigna a F6 solo vía tools/ultor-grabar.map
#    (mapa COMPLETO de 0.74-3, SDL1 keysyms).
#  - El juego arranca la partida con '3' en el menú (ESC abre el menú desde
#    PULSA PARA CONTINUAR; cualquier tecla sirve).
#  - MUERTE: el snapshot ULTOR-MUERTE (MAPA.DAT con mortal en el spawn)
#    deja el juego mudo — NO usar. En el juego normal el enemigo del spawn
#    mata al héroe en ~25 s y la pantalla de muerte espera una tecla con
#    crowley en bucle (65 s). Se graba el juego NORMAL.
#  - FINAL: el snapshot ULTOR-FINAL (baldosa de salida bajo el spawn)
#    dispara final() y enemywin (bucle de 270 s) esperando tecla. Válido.
#  - Las capturas van a <cwd>\capture (la clave captures= la ignora 0.74-3).
param(
  [string[]]$Pistas = @('muerte', 'final')
)
$dosbox = "C:\Program Files (x86)\DOSBox-0.74-3\DOSBox.exe"
$caps = "C:\disketes\ultor\capture"
$outdir = "C:\disketes\ultor\tools\grabaciones"
$confTmp = Join-Path $env:TEMP "ultor-grabar.conf"
$mapa = "C:\disketes\ultor\tools\ultor-grabar.map"

$sig = @'
using System;
using System.Text;
using System.Runtime.InteropServices;
public class Kbd {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool attach);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc cb, IntPtr l);
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  public delegate bool EnumWindowsProc(IntPtr h, IntPtr l);
}
'@
Add-Type -TypeDefinition $sig
function KDown($vk) { [Kbd]::keybd_event($vk, 0, 0, [UIntPtr]::Zero) }
function KUp($vk) { [Kbd]::keybd_event($vk, 0, 2, [UIntPtr]::Zero) }
function Tecla($vk, $ms = 400) { KDown $vk; Start-Sleep -Milliseconds $ms; KUp $vk }
# recwave está en F6 sin modificador (ver el .map)
function RecWave { KDown 0x75; Start-Sleep -Milliseconds 200; KUp 0x75 }

# Ventana SDL del proceso (la de título "DOSBox 0.74..."), no la de estado
function VentanaSDL($p) {
    $script:hSDL = [IntPtr]::Zero
    $cb = [Kbd+EnumWindowsProc]{ param($h, $l)
        $pid2 = 0
        [Kbd]::GetWindowThreadProcessId($h, [ref]$pid2) | Out-Null
        if ($pid2 -eq $p.Id -and [Kbd]::IsWindowVisible($h)) {
            $sb = New-Object System.Text.StringBuilder 256
            [Kbd]::GetWindowText($h, $sb, 256) | Out-Null
            if ($sb.ToString().StartsWith('DOSBox 0.74')) { $script:hSDL = $h }
        }
        return $true
    }
    [Kbd]::EnumWindows($cb, [IntPtr]::Zero) | Out-Null
    return $script:hSDL
}

# Deja la ventana SDL en primer plano DE VERDAD (verifica el handle exacto)
function Enfocar($p) {
    for ($i = 0; $i -lt 15; $i++) {
        $h = VentanaSDL $p
        if ($h -eq [IntPtr]::Zero) { Start-Sleep -Milliseconds 500; continue }
        [Kbd]::ShowWindow($h, 9) | Out-Null
        $fg = [Kbd]::GetForegroundWindow()
        $fgTid = 0
        if ($fg -ne [IntPtr]::Zero) { [Kbd]::GetWindowThreadProcessId($fg, [ref]$fgTid) | Out-Null }
        $miTid = [Kbd]::GetCurrentThreadId()
        # AttachThreadInput: desactiva el candado de foreground de Windows
        if ($fgTid -ne 0 -and $fgTid -ne $miTid) { [Kbd]::AttachThreadInput($fgTid, $miTid, $true) | Out-Null }
        [Kbd]::SetForegroundWindow($h) | Out-Null
        [Kbd]::BringWindowToTop($h) | Out-Null
        if ($fgTid -ne 0 -and $fgTid -ne $miTid) { [Kbd]::AttachThreadInput($fgTid, $miTid, $false) | Out-Null }
        Start-Sleep -Milliseconds 400
        if ([Kbd]::GetForegroundWindow() -eq $h) { return $true }
    }
    return $false
}
# TeclaConFoco: reenfoca hasta 4 veces; devuelve true si la tecla salió
function TeclaConFoco($p, $vk) {
    for ($i = 0; $i -lt 4; $i++) {
        if (Enfocar $p) { Tecla $vk; return $true }
        Write-Output "    (foco perdido, reintento $($i+1))"
        Start-Sleep -Seconds 2
    }
    return $false
}
# RecWaveConFoco: reenfoca, F6 y verifica que aparezca un WAV nuevo
function RecWaveConFoco($p) {
    for ($i = 0; $i -lt 3; $i++) {
        if (-not (Enfocar $p)) { Write-Output "    (foco perdido para F6)"; continue }
        $antes = @(Get-ChildItem "$caps\*.wav" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1).LastWriteTime
        RecWave
        Start-Sleep -Seconds 3
        $despues = @(Get-ChildItem "$caps\*.wav" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1)
        if ($despues -and ($null -eq $antes -or $despues.LastWriteTime -gt $antes)) {
            Write-Output "    (captura activa: $($despues.Name))"
            return $true
        }
        Write-Output "    (sin WAV nuevo tras F6, reintento $($i+1))"
        Start-Sleep -Seconds 2
    }
    return $false
}
function Escribir-Conf($mount) {
@"
[sdl]
windowed=true
output=surface
fullresolution=original
mapperfile=$mapa

[dosbox]
machine=svga_s3
memsize=16
keyboardlayout=us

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

# ESC (a los ~80 s, abre el menú desde PULSA PARA CONTINUAR) y '3' (JUGAR
# a los ~86 s). MUERTE: juego NORMAL y muerte POR TIEMPO (cronometro llega a
# maxtime=1000 s ~16,7 min de partida -> calavera + crowley 65 s en bucle
# esperando tecla). El snapshot ULTOR-MUERTE no sirve: la muerte por trampa
# deja el juego en silencio (play(muerto) por DMA rompe el FM en DOSBox).
# FINAL: ULTOR-FINAL funciona (salida bajo el spawn -> enemywin 270 s).
# MENU (baserhap 86 s): ESC al menú y quedarse (sin '3').
# JUEGO (darkmoon 128 s): ESC + '3' y grabar antes de la muerte por tiempo.
# CREDITOS (jerrylee ~105 s, sin bucle): no tocar nada.
$planes = @{
  'muerte'   = @{ mount = 'C:\disketes\msdos\ultor\ULTOR';       dur = 1280; teclas = @(@{ t = 80; vk = 0x1B }, @{ t = 86; vk = 0x33 }) };
  'final'    = @{ mount = 'C:\disketes\msdos\ultor\ULTOR-FINAL'; dur = 640;  teclas = @(@{ t = 80; vk = 0x1B }, @{ t = 86; vk = 0x33 }) };
  'menu'     = @{ mount = 'C:\disketes\msdos\ultor\ULTOR';       dur = 400;  teclas = @(@{ t = 80; vk = 0x1B }) };
  'juego'    = @{ mount = 'C:\disketes\msdos\ultor\ULTOR';       dur = 600;  teclas = @(@{ t = 80; vk = 0x1B }, @{ t = 86; vk = 0x33 }) };
  'creditos' = @{ mount = 'C:\disketes\msdos\ultor\ULTOR';       dur = 150;  teclas = @() };
}

foreach ($nombre in $Pistas) {
    $t = $planes[$nombre]
    if (-not $t) { Write-Output "!! pista desconocida: $nombre"; continue }
    Write-Output ("=== {0}: {1} ({2}s de captura)" -f $nombre, $t.mount, $t.dur)
    Escribir-Conf $t.mount
    # cwd fijo: DOSBox 0.74-3 escribe las capturas en <cwd>\capture
    $p = Start-Process $dosbox -ArgumentList "-conf", $confTmp -WorkingDirectory 'C:\disketes\ultor' -PassThru
    if (-not (Enfocar $p)) { Write-Output "  !! no consigo foco"; Stop-Process -Id $p.Id -Force; continue }

    Start-Sleep -Seconds 10
    if (-not (RecWaveConFoco $p)) { Write-Output "  !! la captura no arrancó"; Stop-Process -Id $p.Id -Force; continue }
    $elapsed = 10
    foreach ($k in $t.teclas) {
        $espera = $k.t - $elapsed
        if ($espera -gt 0) { Start-Sleep -Seconds $espera }
        $ok = TeclaConFoco $p $k.vk
        $elapsed += $espera
        Write-Output ("  tecla {0} a t={1}s {2}" -f $k.vk, $k.t, $(if ($ok) { 'OK' } else { 'FALLO' }))
    }
    $resta = $t.dur - $elapsed
    if ($resta -gt 0) { Start-Sleep -Seconds $resta }
    # parar la captura CON foco verificado (si el F6 no llega, el WAV se
    # queda abierto y al matar DOSBox se trunca)
    $parada = $false
    for ($i = 0; $i -lt 4; $i++) {
        if (Enfocar $p) {
            RecWave
            Start-Sleep -Seconds 2
            $w = @(Get-ChildItem "$caps\*.wav" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1)
            $antes = if ($w) { $w.LastWriteTime } else { $null }
            Start-Sleep -Seconds 3
            $w2 = @(Get-ChildItem "$caps\*.wav" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1)
            if ($w2 -and $antes -and $w2.LastWriteTime -le $antes) { $parada = $true; break }
        } else {
            Write-Output "  !! foco perdido al parar (reintento $($i+1))"
            Start-Sleep -Seconds 2
        }
    }
    if (-not $parada) { Write-Output "  !! no se pudo parar la captura con foco" }
    Start-Sleep -Seconds 2
    Get-Process DOSBox -ErrorAction SilentlyContinue | Stop-Process -Force

    $wav = Get-ChildItem "$caps\*.wav" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (-not $wav) { Write-Output "  !! no hay WAV"; continue }
    Move-Item $wav.FullName (Join-Path $outdir ($nombre + '.wav')) -Force
    Write-Output ("  -> grabaciones\{0}.wav ({1:N1} MB)" -f $nombre, ($wav.Length / 1MB))
}
Write-Output 'FIN'
