// Música por situación: los .CMF del original (BASERHAP, DARKMOON, CROWLEY,
// ENEMYWIN, JERRYLEE — AdLib/OPL2) se sirven como mp3 pregrabados. Los ficheros
// se cargan si existen (assets/musica-<track>.mp3); si faltan, el juego sigue
// mudo de música. La grabación se hace en DOSBox (Ctrl+F6 con la música sonando).
const TRACKS = {
  menu: 'musica-menu.mp3',     // baserhap.cmf (menú principal)
  juego: 'musica-juego.mp3',   // darkmoon.cmf (partida)
  muerte: 'musica-muerte.mp3', // crowley.cmf (muerte / tiempo agotado)
  final: 'musica-final.mp3',   // enemywin.cmf (escapar)
  creditos: 'musica-creditos.mp3', // jerrylee.cmf (créditos)
};
// bucle por pista: lo que hace el original (verificado con las capturas de
// DOSBox del 28-nov): el menú toca baserhap UNA vez (~83 s) y se queda en
// silencio; el juego/muerte/final reinician la pista cada ciclo del driver.
// jerrylee suena UNA vez (~118 s) y luego silencio en PULSA PARA CONTINUAR.
const LOOP = {
  menu: false, juego: true, muerte: true, final: true, creditos: false,
};

let actual = null;
let bucle = null;

async function empezarMusica(track) {
  const nombre = TRACKS[track];
  if (!nombre || typeof Audio === 'undefined') return; // sin DOM: mudos
  if (bucle) { bucle.pause(); bucle = null; }
  const a = new Audio('assets/' + nombre);
  a.loop = LOOP[track] !== false;
  a.volume = 0.6;
  try {
    await a.play(); // si el fichero no existe, play() rechaza y seguimos mudos
    bucle = a;
    actual = track;
  } catch (e) { /* sin música para este track */ }
}

function pararMusica() {
  if (bucle) { bucle.pause(); bucle = null; }
  actual = null;
}

if (typeof window !== 'undefined') window.__musica = () => actual; // diagnóstico por CDP

export { empezarMusica, pararMusica };
