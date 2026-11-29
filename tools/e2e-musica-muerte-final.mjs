// E2E de la música de MUERTE y FINAL: verifica que el port arranca cada pista.
// Uso: node e2e-musica-muerte-final.mjs <puerto>  (Chrome con
// --autoplay-policy=no-user-gesture-required sirviendo web/)
// Flujo: presentacion -> windows -> JUGAR -> juego -> muerte (vida=0) -> MENU.
// Luego fuerza final() por import dinámico (llegar a la baldosa de salida
// andando no es fiable en un e2e).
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
async function esperar(fn, que, ms = 20000) {
  for (let i = 0; i < ms / 200; i++) {
    if (await fn()) return true;
    await evalJS(sleep(200));
  }
  throw new Error('no llega: ' + que);
}
const musica = () => evalJS(`window.__musica && window.__musica()`);

// 1) flujo normal hasta el juego (igual que e2e-musica.mjs)
await esperar(() => evalJS(`__E && __E.fase === 'present'`), 'presentacion');
console.log('creditos: musica =', await musica(), '(esperado creditos)');
await tecla('a', 'KeyA');               // PULSA PARA CONTINUAR
await esperar(() => evalJS(`__E && __E.fase === 'windows'`), 'menu');
console.log('menu:     musica =', await musica(), '(esperado menu)');
await tecla('3', 'Digit3');             // JUGAR
await esperar(() => evalJS(`__E.veces > 0 && !__E.cayendo`), 'juego');
console.log('juego:    musica =', await musica(), '(esperado juego)');

// 2) muerte: vida a 0 -> muerte() -> crowley
await evalJS(`__E.vida = 0; (await import('/js/main.js')).actualizaVIDA()`);
await esperar(() => musica().then(m => m === 'muerte'), 'musica de muerte', 10000);
console.log('muerte:   musica =', await musica(), '(esperado muerte)');

// 3) volver al menú y forzar final() -> enemywin
await esperar(() => evalJS(`__E && __E.fase === 'windows'`), 'volver al menu', 20000);
await evalJS(`(await import('/js/menus.js')).final()`);
await esperar(() => musica().then(m => m === 'final'), 'musica del final', 10000);
console.log('final:    musica =', await musica(), '(esperado final)');
process.exit(0);
