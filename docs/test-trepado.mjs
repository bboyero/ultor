// Reproducción del bug del trepado: el héroe "se mantiene en el aire" tras
// escalar. Teleporta al héroe a un sitio con borde() verdadero, pulsa ARRIBA
// y observa el estado final (mapaY, PosEnbaldosaY, baldosa bajo los pies).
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
E.acelerado = true;
await dormir(100);

const BASE = 1, SOLIDO = 2;
const caractAt = (x, y) => E.caract[y * E.largo + x];

// escanear un sitio con borde() verdadero y suelo bajo los pies (incluida la
// condición del fix: la repisa necesita apoyo debajo, baldosa en my+6)
let sitio = null;
for (let my = 0; my < E.alto - 9 && !sitio; my++)
  for (let mx = 0; mx < E.largo - 11 && !sitio; mx++) {
    if (caractAt(mx + 11, my + 5) === BASE || caractAt(mx + 11, my + 5) === SOLIDO) {
      if (caractAt(mx + 10, my + 5) === 0 && caractAt(mx + 11, my + 4) === 0 &&
          caractAt(mx + 10, my + 9) !== 0 && caractAt(mx + 11, my + 6) !== 0) sitio = [mx, my];
    }
  }
if (!sitio) { console.error('NO HAY SITIOS DE TREPADO'); process.exit(1); }
const [mx, my] = sitio;
console.log('sitio de trepado: mapaX=%d mapaY=%d (repisa en +5, suelo en +9)', mx, my);

// teleportar al héroe al pie de la pared
E.mapaX = mx; E.mapaY = my; E.PX = mx * 16; E.PY = my * 16;
E.PosEnbaldosa = 0; E.PosEnbaldosaY = 0;
E.sentido = true; E.reposo = true; E.secuencia = 8;
E.keys.fill(0);

// pulsa ARRIBA: el tick debe disparar saltoq + colgarse + sube
E.keys[0x48] = 1;
await tick();
E.keys[0x48] = 0;
console.log('tras trepar: mapaX=%d mapaY=%d posX=%d posY=%d subiendo=%s cayendo=%s saltando=%s',
  E.mapaX, E.mapaY, E.PosEnbaldosa, E.PosEnbaldosaY, E.subiendo, E.cayendo, E.saltando);
const colPies = E.mapaX + 10 + (E.PosEnbaldosa > 10 ? 1 : 0);
const t = caractAt(colPies, E.mapaY + 9);
console.log('baldosa bajo los pies: col=%d fila=%d -> %d (0=vacio)', colPies, E.mapaY + 9, t);

// siguiente tick: ¿el sensor de poneH dispara la caída?
await tick();
console.log('tras el siguiente tick: cayendo=%s mapaY=%d posY=%d', E.cayendo, E.mapaY, E.PosEnbaldosaY);
process.exit(0);
