// npm run check — abre la página en el Chrome del sistema (sin descargar
// navegadores), guarda screenshot.png y lista los errores de consola.
import { chromium } from 'playwright';
import { existsSync, mkdirSync } from 'node:fs';

const URL = 'http://localhost:5173';
const SALIDA = 'screenshot.png';

if (!existsSync('node_modules/playwright')) {
  console.error('Falta instalar dependencias: npm install');
  process.exit(1);
}

const errores = [];
const navegador = await chromium.launch({ channel: 'chrome' });
const pagina = await navegador.newPage({ viewport: { width: 1280, height: 720 } });

pagina.on('console', (msg) => {
  if (msg.type() === 'error') errores.push(msg.text());
});
pagina.on('pageerror', (err) => errores.push(String(err)));

try {
  await pagina.goto(URL, { waitUntil: 'networkidle', timeout: 15000 });
} catch (e) {
  console.error(`No se pudo abrir ${URL}: ${e.message}`);
  console.error('¿Está corriendo npm run dev?');
  await navegador.close();
  process.exit(1);
}

try {
  await pagina.waitForFunction(() => window.__marteReady === true, { timeout: 8000 });
} catch {
  errores.push('La escena nunca marcó window.__marteReady (¿falló el render?)');
}

await pagina.screenshot({ path: SALIDA });
await navegador.close();

console.log(`Captura guardada: ${SALIDA}`);
if (errores.length === 0) {
  console.log('Sin errores de consola ✔');
} else {
  console.log(`ERRORES DE CONSOLA (${errores.length}):`);
  for (const e of errores) console.log('  -', e);
  process.exit(1);
}
