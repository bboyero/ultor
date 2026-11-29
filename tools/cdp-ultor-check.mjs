// Verificación del port en un Chrome limpio (perfil fresco, sin service
// worker heredado): 1) paleta del menú servida por localhost, 2) en partida,
// correr a la derecha y comprobar que al salir por un borde se dispara la
// caída (fix del salto en el aire). Uso: node cdp-ultor-check.mjs <puerto>
import { writeFileSync } from 'node:fs';
const [,, portArg] = process.argv;
const PORT = portArg || '9222';

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page');
if (!page) { console.error('No hay página abierta en el puerto', PORT); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
function send(method, params = {}) {
  return new Promise((res, rej) => {
    const mid = ++id;
    pending.set(mid, { res, rej });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
}
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { res, rej } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
  }
};
await new Promise((r) => (ws.onopen = r));
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
async function evalJS(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  return r.result.value;
}
async function esperar(expr, ms) {
  for (let i = 0; i < ms; i += 250) {
    if (await evalJS(expr)) return true;
    await dormir(250);
  }
  return false;
}
const tecla = (code) => evalJS(`window.dispatchEvent(new KeyboardEvent('keydown', {code:'${code}', key:'${code}', bubbles:true, cancelable:true}))`)
  .then(() => dormir(60))
  .then(() => evalJS(`window.dispatchEvent(new KeyboardEvent('keyup', {code:'${code}', key:'${code}', bubbles:true, cancelable:true}))`));

await send('Page.navigate', { url: 'http://localhost:8000/' });

// créditos -> present (PULSA PARA CONTINUAR)
if (!(await esperar("window.__E && window.__E.fase === 'present'", 25000))) {
  console.error('No llegó a present.'); process.exit(1);
}
await dormir(1400); // el listener de esperaTecla se registra DESPUÉS del fadeIN (900 ms)
await tecla('Enter');
if (!(await esperar("window.__E.fase === 'windows'", 12000))) {
  console.error('No llegó al menú.'); process.exit(1);
}
await dormir(1300); // fadeIN del menú (900 ms)

// 1) paleta del menú tal y como la pinta el navegador
const pal = JSON.parse(await evalJS(`(()=>{const l=window.__E.lut;const p=[];for(const i of [146,148,150,152,154,156,158])p.push([l[i*4],l[i*4+1],l[i*4+2]]);return JSON.stringify(p);})()`));
const fila0 = JSON.parse(await evalJS(`(()=>{const d=document.getElementById('lienzo').getContext('2d').getImageData(0,0,16,1).data;const p=[];for(let i=0;i<16;i++)p.push([d[i*4],d[i*4+1],d[i*4+2]]);return JSON.stringify(p);})()`));
console.log('MENU lut idx [146..158]:', JSON.stringify(pal));
console.log('MENU fila 0 del canvas (16 px):', JSON.stringify(fila0));
const rect = JSON.parse(await evalJS(`(()=>{const r=document.getElementById('lienzo').getBoundingClientRect();return JSON.stringify({x:r.x,y:r.y,w:r.width,h:r.height});})()`));
const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 } });
writeFileSync('C:/disketes/ultor/capture/menu-port-fresco.png', Buffer.from(shot.data, 'base64'));
console.log('captura: capture/menu-port-fresco.png');

// 2) partida: JUGAR (Digit3) y correr a la derecha
await tecla('Digit3');
if (!(await esperar("document.body.classList.contains('en-juego')", 12000))) {
  console.error('No entró en partida.'); process.exit(1);
}
await dormir(1000);
await evalJS(`window.dispatchEvent(new KeyboardEvent('keydown', {code:'Space', key:' ', bubbles:true}))`);
await evalJS(`window.dispatchEvent(new KeyboardEvent('keydown', {code:'ArrowRight', key:'ArrowRight', bubbles:true}))`);
const traza = [];
for (let i = 0; i < 26; i++) {
  await dormir(500);
  const st = JSON.parse(await evalJS(`JSON.stringify({x:window.__E.mapaX,y:window.__E.mapaY,py:window.__E.PosEnbaldosaY,cor:window.__E.corriendo,cay:window.__E.cayendo,sal:window.__E.saltando})`));
  traza.push(`t=${(i+1)/2}s x=${st.x} y=${st.y} py=${st.py} cor=${st.cor} cay=${st.cay} sal=${st.sal}`);
}
console.log('CARRERA (13 s):\n  ' + traza.join('\n  '));
await evalJS(`window.dispatchEvent(new KeyboardEvent('keyup', {code:'ArrowRight', key:'ArrowRight', bubbles:true}))`);
await evalJS(`window.dispatchEvent(new KeyboardEvent('keyup', {code:'Space', key:' ', bubbles:true}))`);
process.exit(0);
