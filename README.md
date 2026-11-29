# ULTOR

Port 1:1 a JavaScript/navegador del juego **ULTOR** (DOS, 1994 — Turbo Pascal +
ensamblador). Sin dependencias ni build: `docs/` es el juego completo, servido
tal cual.

La versión original vive en un repositorio privado. Este repo contiene solo el
port, publicado en **https://bboyero.github.io/ultor/**.

## Jugar

En línea: https://bboyero.github.io/ultor/ (se despliega solo desde la rama
`main` con la carpeta `docs/`).

En local (los `fetch` y los ES modules no funcionan con `file://`):

```bash
python -m http.server 8000 --directory docs
```

y abrir `http://localhost:8000/` (Chrome o Firefox).

## Controles

### Menús

| Tecla | Acción |
|---|---|
| Cualquier tecla | Pasar de «PULSA PARA CONTINUAR» al menú |
| 3 | JUGAR |
| 1 | CONFIG |
| 2 | OPCIONES |
| 5 o ESC | SALIR |
| S / N | En el aviso de abandono: sí (salir) / no (seguir) |

### En partida

| Tecla | Acción |
|---|---|
| ← → | Moverse (8 direcciones, estilo Jet Set Willy) |
| ↑ | Saltar (junto a un borde: colgarse y trepar) |
| Espacio | Correr |
| Ctrl | Ponerse en guardia |
| Ctrl + Alt (o AltGr) | Puñetazo |
| Ctrl + ↑/↓ | Patadas |
| ↓ | Agacharse |
| ESC | Pausa / abandonar |
| TAB | Minimapa |
| T | Overlay de depuración (`traceando` del original) |
| P | Pausa |

En pantallas táctiles aparecen la cruceta y los botones (GOLPE, GUARDIA,
CORRER…). La PWA es instalable y funciona sin conexión (service worker con
caché versionada — subir la versión en `docs/sw.js` siempre que cambie
`docs/`).

## Estructura

- `docs/` — el juego: `index.html`, `js/` (main, menus, musica, sonido,
  entrada-tactil), `assets/` (DACs, mapas, sprites, CMFs y las pistas mp3) y
  `probar-musica.html` (escuchar las pistas sueltas).
- `tools/` — el pipeline de trabajo:
  - `grabar-pistas2.ps1` + `ultor-grabar.map` — grabación de las pistas de
    música del original en DOSBox (foco en la ventana SDL, `keyboardlayout=us`
    y recwave en F6: con el teclado español los dígitos no llegan y el
    CTRL-F6 deja de funcionar).
  - `analizar-pista.py` — detección del bucle (`--rango` por canción,
    `--desde` para la zona y respaldo por envolvente: el OPL2 resetea fases
    entre vueltas y la forma de onda no correlaciona, la envolvente sí).
  - `convertir-pistas.py` — recorte a `docs/assets/musica-*.mp3` (ffmpeg).
  - `e2e-musica.mjs`, `e2e-final.mjs`, `e2e-musica-muerte-final.mjs` —
    verificación de la música por CDP (Chrome headless con
    `--autoplay-policy=no-user-gesture-required --mute-audio`).
  - `test-node.mjs` — smoke test del flujo en Node.
- `tools/grabaciones/` — los WAVs de DOSBox (no se suben al repo).

## Música

Las 5 pistas del original se grabaron desde DOSBox (sbfmdrv, el driver FM del
juego) y se convierten a mp3 en bucle:

| Fase | Pista | Bucle |
|---|---|---|
| Créditos | `musica-creditos.mp3` (jerrylee, 118 s) | no |
| Menú | `musica-menu.mp3` (baserhap, 83 s) | no (el original la toca una vez) |
| Juego | `musica-juego.mp3` (darkmoon, 128 s) | sí |
| Muerte / tiempo agotado | `musica-muerte.mp3` (crowley, 66,4 s) | sí |
| Final | `musica-final.mp3` (enemywin, 257,6 s) | sí |

## Fidelidad con el original

El código bueno del original es **`ultor-original/ULTORFNT/BACKUP/`** — la
fuente FINAL con la que se compiló el juego distribuido (menús, música por
INT 80h, los 75 enemigos, colisiones por el array `caract`). El port se
escribe exclusivamente contra esta fuente.

OJO: `ultor-original/disk3/` es una versión ANTIGUA e incompleta — sin menús
ni música, con 10 enemigos y con la colisión por bits altos de la baldosa,
que ni siquiera encaja con el MAPA.DAT que se distribuyó. No usar como
referencia.

En el BACKUP, los comentarios `{x}` del autor marcan valores viejos: el valor
vigente es el del código (p. ej. `if posenbaldosaY>4 then inc(aux2,largo);{6}`
— el 6 era el valor antiguo).

El repositorio con las fuentes originales es **privado**; este repo público
solo contiene el port.

## Despliegue

GitHub Pages sirve `docs/` desde la rama `main` (Settings → Pages → Source:
"Deploy from a branch", branch `main`, carpeta `/docs`). Cada push actualiza
la versión publicada.

## Notas de desarrollo

- El juego corre a paso fijo de 26 fps (como el `frames_por_seg` del DOS) y se
  repinta a 60 Hz; cada frame de animación (`poneYsend`) espera su turno de
  26 fps — sin esa espera las secuencias se ejecutan en ráfaga.
- Los desbordes benignos del Pascal (el enemigo número 75, el índice `num`
  global tras los bucles) están replicados con los mismos efectos.
- La barra de vida del enemigo golpeado persiste (como en el VGA del
  original) y el panel la repinta desde `E.vidaEBarra`.
- Sin los menús animados `.DAC`… el juego usa las pantallas DAC del original
  (créditos, presentación, menú, pausa, abandono, tumba).
