// E2E de la musica: verifica que cada fase arranca su pista (__musica()).
// Uso: node e2e-musica.mjs <puerto>  (Chrome con --autoplay-policy=no-user-gesture-required)
const [,, portArg] = process.argv;
const PORT = portArg || '9224';

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page') || list[0];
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
await new Promise(r => ws.onopen = r);
async function evalJS(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || 'exception');
  return r.result.value;
}
const sleep = (ms) => `new Promise(r=>setTimeout(r,${ms}))`;
async function tecla(key, code) {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code });
}
async function esperarFase(f) {
  for (let i = 0; i < 60; i++) {
    if (await evalJS(`__E && __E.fase`) === f) return;
    await evalJS(sleep(200));
  }
  throw new Error('la fase ' + f + ' no llega');
}
const musica = () => evalJS(`window.__musica && window.__musica()`);

await esperarFase('present');
console.log('creditos: musica =', await musica(), '(esperado creditos)');
await tecla('a', 'KeyA');               // PULSA PARA CONTINUAR
await esperarFase('windows');
console.log('menu:     musica =', await musica(), '(esperado menu)');
await tecla('3', 'Digit3');             // JUGAR
for (let i = 0; i < 60; i++) {
  if ((await evalJS(`__E.veces`)) > 0 && !(await evalJS(`__E.cayendo`))) break;
  await evalJS(sleep(200));
}
console.log('juego:    musica =', await musica(), '(esperado juego)');
process.exit(0);
