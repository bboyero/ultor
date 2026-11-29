#!/usr/bin/env python3
# Convierte las pistas analizadas a docs/assets/musica-<track>.mp3.
# Lee <pista>.json: si hay 'bucle' usa el recorte periodico, si hay 'una'
# usa la cancion completa. ffmpeg con libmp3lame VBR q4 a 22050 mono.
import json, os, subprocess, sys

BASE = os.path.join(os.path.dirname(__file__), 'grabaciones')
DEST = os.path.join(os.path.dirname(__file__), '..', 'docs', 'assets')

pistas = sys.argv[1:] or ['creditos', 'menu', 'juego', 'muerte', 'final']
for nombre in pistas:
    j = os.path.join(BASE, nombre + '.json')
    if not os.path.exists(j):
        print(nombre, ': sin json, se salta')
        continue
    info = json.load(open(j, encoding='utf-8'))
    fuente = info.get('bucle') or info.get('una')
    if not fuente:
        print(nombre, ': sin recorte (bucle/una), se salta')
        continue
    # el analizador guarda la ruta tal cual se le paso: probar tal cual,
    # relativa a grabaciones/ y el nombre solo
    candidatos = [fuente, os.path.join(BASE, fuente), os.path.join(BASE, os.path.basename(fuente))]
    fuente = next((c for c in candidatos if os.path.exists(c)), None)
    if not fuente:
        print(nombre, ': no encuentro', info.get('bucle') or info.get('una'), 'se salta')
        continue
    salida = os.path.join(DEST, 'musica-' + nombre + '.mp3')
    cmd = ['ffmpeg', '-y', '-i', fuente, '-codec:a', 'libmp3lame', '-q:a', '4',
           '-ar', '22050', '-ac', '1', salida]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode == 0 and os.path.exists(salida):
        print(nombre, '->', salida, '(%d KB)' % (os.path.getsize(salida) // 1024))
    else:
        print(nombre, 'FALLO:', r.stderr[-300:])
