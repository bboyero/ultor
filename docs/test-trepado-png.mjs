// Trepado completo en (46,7) con fondo reconstruido: vuelca PNG del estado
// final para compararlo con la captura del usuario (C:\temp\escala.png).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import zlib from 'node:zlib';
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

const { E, Pvirtual, Pfondo, tick } = await import('./js/main.js');
E.acelerado = true;
await dormir(100);

// fondoCompleto (réplica del interno) para que el fondo cuadre con la posición
function fondoCompleto() {
  let py = 0;
  for (let i = 0; i < 11; i++) {
    for (let j = 0; j < 20; j++) {
      const nro = E.mapa[(E.mapaY + i) * E.largo + E.mapaX + j];
      const tile = nro * 256;
      for (let k = 0; k < 16; k++)
        Pfondo.set(E.fondo.subarray(tile + k * 16, tile + k * 16 + 16), (py + k) * 320 + j * 16);
    }
    py += 16;
  }
}

function pngDe(px, lut, path) {
  const w = 320, h = 200;
  const rows = [];
  for (let y = 0; y < h; y++) {
    const row = new Uint8Array(1 + w * 3);
    for (let x = 0; x < w; x++) {
      const i = px[y * w + x] * 4;
      row[1 + x * 3] = lut[i]; row[2 + x * 3] = lut[i + 1]; row[3 + x * 3] = lut[i + 2];
    }
    rows.push(Buffer.from(row));
  }
  const raw = Buffer.concat(rows);
  const chunk = (t, d) => {
    const c = Buffer.concat([Buffer.from(t), d]);
    const crc = zlib.crc32(c) >>> 0;
    const out = Buffer.alloc(12 + d.length);
    out.writeUInt32BE(d.length, 0); c.copy(out, 4); out.writeUInt32BE(crc, 8 + d.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0)),
  ]);
  writeFileSync(path, png);
}

// teleportar a (46,7) y trepar
E.mapaX = 46; E.mapaY = 7; E.PX = 46 * 16; E.PY = 7 * 16;
E.PosEnbaldosa = 0; E.PosEnbaldosaY = 0;
E.sentido = true; E.reposo = true; E.secuencia = 8;
E.keys.fill(0);
fondoCompleto();
// frame previo (el héroe al pie de la pared)
Pvirtual.set(Pfondo.subarray(0, 176 * 320));
pngDe(Pvirtual, E.lut, 'C:/disketes/ultor/capture/trepado-antes.png');
E.keys[0x48] = 1;
await tick();
E.keys[0x48] = 0;
console.log('fin del trepado: mapaX=%d mapaY=%d posX=%d posY=%d', E.mapaX, E.mapaY, E.PosEnbaldosa, E.PosEnbaldosaY);
// reconstruir el fondo en la posición final y presentar el frame de reposo
fondoCompleto();
Pvirtual.set(Pfondo.subarray(0, 176 * 320));
// héroe en reposo (ANDA secuencia 8) en (Hx, Hy) — como el siguiente tick
import { readFileSync as rfs } from 'node:fs';
// blit del héroe ANDA frame 8 sin flip (sentido=true -> espejo)... el port usa !E.sentido:
// sentido=true -> blitSprite(..., !sentido=false) -> sin espejo
// replicamos blitSprite (color-5)
const ANDA = { X: 24, Y: 43, off: 0 };
const d = E.hombre.subarray(ANDA.off + ANDA.X * ANDA.Y * 8, ANDA.off + ANDA.X * ANDA.Y * 9);
for (let a = 0; a < ANDA.Y; a++)
  for (let b = 0; b < ANDA.X; b++) {
    const v = d[a * ANDA.X + b];
    if (v !== 0) {
      const x = 155 + b, y = 101 + a;
      if (x >= 0 && x < 320 && y >= 0 && y < 200) Pvirtual[y * 320 + x] = v - 5;
    }
  }
// panel
Pvirtual.fill(0, 176 * 320, 200 * 320);
pngDe(Pvirtual, E.lut, 'C:/disketes/ultor/capture/trepado-despues.png');
console.log('PNGs: capture/trepado-antes.png y capture/trepado-despues.png');
process.exit(0);
