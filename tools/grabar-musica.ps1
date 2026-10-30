# Graba la música del menú de ULTOR (baserhap.cmf) desde DOSBox — v2:
# foco con reintentos y varias pulsaciones (la PRG de créditos puede tardar).
$dosbox = "C:\Program Files (x86)\DOSBox-0.74-3\DOSBox.exe"
$conf = "C:\disketes\ultor\tools\dosbox-grabar.conf"
$capture = "C:\Program Files (x86)\DOSBox-0.74-3\capture"

if (Test-Path $capture) { Remove-Item "$capture\*.wav" -ErrorAction SilentlyContinue }

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName Microsoft.VisualBasic

$p = Start-Process $dosbox -ArgumentList "-conf", $conf

function Enfocar {
    for ($i = 0; $i -lt 20; $i++) {
        try {
            [Microsoft.VisualBasic.Interaction]::AppActivate($p.Id) | Out-Null
            Start-Sleep -Milliseconds 300
            $activo = [Microsoft.VisualBasic.Interaction]::AppActivate($p.Id)
            if ($activo) { return $true }
        } catch {}
        Start-Sleep -Seconds 1
    }
    return $false
}

Start-Sleep -Seconds 35   # arranque + créditos + ultor.prg (puede tardar)

if (-not (Enfocar)) { Write-Output "FALLO DE FOCO"; Stop-Process -Id $p.Id -Force; exit 1 }

# PULSA PARA CONTINUAR (y por si acaso, repetir)
for ($i = 0; $i -lt 3; $i++) {
    [System.Windows.Forms.SendKeys]::SendWait("a")
    Start-Sleep -Seconds 4
}

Start-Sleep -Seconds 10   # menú + baserhap sonando

[System.Windows.Forms.SendKeys]::SendWait("^{F6}")   # grabar
Start-Sleep -Seconds 90
[System.Windows.Forms.SendKeys]::SendWait("^{F6}")   # parar
Start-Sleep -Seconds 3

Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
Get-ChildItem $capture -Filter *.wav | Select-Object Name, Length
