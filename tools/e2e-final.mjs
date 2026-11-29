// Verifica solo la pista del FINAL en el port: arranca el flujo hasta el
// juego y fuerza final() (el import dinámico). Imprime __musica() en cada
// fase y sale con 0 si al final suena 'final'.
// Uso: node e2e-final.mjs <puerto>  (Chrome con --autoplay-policy=no-user-gesture-required)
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

await esperar(() => evalJS(`__E && __E.fase === 'present'`), 'presentacion');
console.log('creditos: musica =', await musica());
await tecla('a', 'KeyA');
await esperar(() => evalJS(`__E && __E.fase === 'windows'`), 'menu');
console.log('menu:     musica =', await musica());
await tecla('3', 'Digit3');
await esperar(() => evalJS(`__E.veces > 0 && !__E.cayendo`), 'juego');
console.log('juego:    musica =', await musica());

await evalJS(`(await import('/js/menus.js')).final()`);
let ok = false;
for (let i = 0; i < 50; i++) {
  const m = await musica();
  if (m === 'final') { ok = true; break; }
  await evalJS(sleep(200));
}
console.log('final:    musica =', await musica(), ok ? '(OK)' : '(FALLO)');
process.exit(ok ? 0 : 1);
