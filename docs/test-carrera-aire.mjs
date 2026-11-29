// Reproducción del glitch "saltar en el aire": al correr (SPACE), el port no
// pasa por poneH (el BACKUP sí: carrera llama a poneH), así que los sensores
// de suelo no corren y el corredor flota en el aire al salir por un borde.
// Test: con corriendo=true, ponemos posenbaldosaY=14 (pies en el aire) y un
// tick debe disparar la caída. Antes del fix: se queda en 14 (glitch).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const fakeCtx = {
  createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
  putImageData: () => {},
};
const fakeEl = {
  getContext: () => fakeCtx,
  addEventListener: () => {}, removeEventListener: () => {},
  classList: { add() {}, remove() {}, toggle() {} }, style: {},
};
globalThis.document = {
  getElementById: () => fakeEl,
  body: { textContent: '', classList: { add() {}, remove() {} } },
};
globalThis.fetch = async (url) => {
  const b = readFileSync(join('assets', url.replace('assets/', '')));
  return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
};
globalThis.window = { addEventListener: () => {}, removeEventListener: () => {} };
globalThis.requestAnimationFrame = () => {};
globalThis.performance = { now: () => Date.now() };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

const { E, tick } = await import('./js/main.js');
E.acelerado = true; // los bucles de animación no duermen en los tests
await dormir(100);

// arrancar a correr (SPACE = scancode 0x39)
E.keys[0x39] = 1;
for (let i = 0; i < 5 && !E.corriendo; i++) await tick();
if (!E.corriendo) { console.error('NO ARRANCA A CORRER'); process.exit(1); }
console.log('corriendo:', E.corriendo, 'mapaX=%d mapaY=%d posY=%d', E.mapaX, E.mapaY, E.PosEnbaldosaY);

// simular pies en el aire (desfase vertical dentro de la baldosa)
E.PosEnbaldosaY = 14;
const antes = E.PosEnbaldosaY;
await tick(); // con el glitch: carrera dibuja directo y no cae
const despues = E.PosEnbaldosaY;
console.log('tras tick: posY=%d (antes %d) cayendo=%s corriendo=%s', despues, antes, E.cayendo, E.corriendo);
if (despues === 14) {
  console.error('GLITCH CONFIRMADO: corre por el aire sin que se dispare la caída (y con ARRIBA+dirección salta en el aire)');
  process.exit(1);
}
console.log('OK: la caída se dispara al correr sin suelo');
process.exit(0);
