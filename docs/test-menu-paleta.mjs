// Volcado de la paleta real del menú en el port (flujo completo de boot)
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
const escuchas = {};
globalThis.document = {
  getElementById: () => fakeEl,
  body: { textContent: '', classList: { add() {}, remove() {} } },
};
globalThis.fetch = async (url) => {
  const b = readFileSync(join('assets', url.replace('assets/', '')));
  return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
};
globalThis.window = {
  addEventListener: (t, fn) => { (escuchas[t] = escuchas[t] || []).push(fn); },
  removeEventListener: () => {},
};
globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 16);
globalThis.performance = { now: () => Date.now() };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

const { E, Pvirtual } = await import('./js/main.js');

function dispararTecla() {
  const ev = { code: 'KeyA', preventDefault() {} };
  for (const fn of escuchas.keydown || []) fn(ev);
}

// avanza el flujo real: creditos -> present (PULSA PARA CONTINUAR) -> windows
for (let i = 0; i < 200; i++) {
  await dormir(100);
  if (E.fase === 'present') { await dormir(1500); dispararTecla(); } // pasar PULSA
  if (E.fase === 'windows') break;
}
console.log('fase:', E.fase);
await dormir(1500); // fadeIN del menú (900 ms) terminado

// paletas de referencia
const emb = readFileSync('assets/MENU1.DAC').subarray(-768);
const l01 = readFileSync('assets/PALETA.L01');
const lut = E.lut;

const m6 = (v) => (v << 2) | (v >> 4); // 6-bit -> 8-bit como aplicarLUT
console.log('idx | lut (port en el menú) | MENU1 emb (6->8) | PALETA.L01 (6->8) | E.paleta');
for (const i of [32, 40, 48, 56, 62, 146, 148, 150, 152, 154, 156, 157, 158, 159, 192, 200]) {
  const l = [lut[i * 4], lut[i * 4 + 1], lut[i * 4 + 2]];
  const e = [m6(emb[i * 3]), m6(emb[i * 3 + 1]), m6(emb[i * 3 + 2])];
  const p = [m6(l01[i * 3]), m6(l01[i * 3 + 1]), m6(l01[i * 3 + 2])];
  const pa = [E.paleta[i * 3], E.paleta[i * 3 + 1], E.paleta[i * 3 + 2]];
  console.log(`${i} | ${JSON.stringify(l)} | ${JSON.stringify(e)} | ${JSON.stringify(p)} | ${JSON.stringify(pa)}`);
}
// ¿E.paleta coincide con la emb?
let ig = true;
for (let i = 0; i < 768; i++) if (E.paleta[i] !== emb[i]) { ig = false; break; }
console.log('E.paleta == MENU1 emb:', ig);
// RGB real de píxeles del arte (el área azul dominante): muestra algunos píxeles no-0
let vistos = 0, muestras = [];
for (let y = 0; y < 200 && vistos < 3000; y += 2)
  for (let x = 0; x < 320; x += 2) {
    const v = Pvirtual[y * 320 + x];
    if (v === 0) continue;
    vistos++;
    if (muestras.length < 25 && v >= 146 && v <= 159)
      muestras.push(`(${x},${y}) idx=${v} rgb=${[lut[v * 4], lut[v * 4 + 1], lut[v * 4 + 2]]}`);
  }
console.log('pixeles azules del arte (idx 146-159) renderizados por el port:');
for (const m of muestras) console.log('  ' + m);
process.exit(0);
