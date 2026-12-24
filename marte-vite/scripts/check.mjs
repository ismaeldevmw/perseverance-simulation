// npm run check — abre la página en el Chrome del sistema (sin descargar
// navegadores), guarda screenshot.png, y verifica la simulación y el
// control de misión: los 4 datos reales cargados (nombre, unidad y
// proveedor cada uno), que la tecla T oculte y muestre el panel, y que
// la consola no tenga errores.
import { chromium } from 'playwright';
import { existsSync } from 'node:fs';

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
  await pagina.goto(URL, { waitUntil: 'networkidle', timeout: 20000 });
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

// ---------- 1. El control de misión: los 4 datos reales ----------
try {
  await pagina.waitForFunction(
    () => Array.isArray(window.__misionLista) && window.__misionLista.length === 4,
    { timeout: 25000 } // el fetch del historial de la NASA puede tardar
  );
} catch {
  errores.push('El control de misión no marcó window.__misionLista con los 4 datos (¿falló la red y el respaldo?)');
}

const { datos: lista, fuente } = await pagina.evaluate(() => {
  const l = window.__misionLista ?? [];
  // el evaluate serializa solo los índices del array: sacamos aparte los extras
  return { fuente: l.fuente ?? null, datos: Array.from(l) };
});
// El único error tolerable: que falle el fetch EN VIVO a la NASA (red caída,
// CORS, etc.) SIEMPRE QUE el respaldo local haya cargado los 4 datos reales.
// Cualquier otro error de consola sigue siendo fatal.
const esFalloDeRedVivo = (e) =>
  /Failed to load resource|blocked by CORS policy|net::ERR_FAILED/.test(e) &&
  /mars\.nasa\.gov|ERR_FAILED|CORS/.test(e) &&
  lista.length === 4;
// Rango realista de cada dato durante la misión (unidad mostrada por el panel)
const RANGOS = {
  distancia: [20, 2000],    // km del odómetro de Percy
  elevacion: [-4500, -500], // m del suelo de Jezero, bajo el «nivel del mar»
  inclinacion: [0, 45],     // grados de inclinación
  luz: [3, 23]              // minutos de luz Tierra→Marte
};
if (lista.length === 4) {
  const vistos = new Set();
  for (const d of lista) {
    const rango = RANGOS[d.id];
    if (!rango) { errores.push(`Dato inesperado en la telemetría: ${JSON.stringify(d.id)}`); continue; }
    vistos.add(d.id);
    for (const campo of ['nombre', 'unidad', 'proveedor']) {
      if (!d[campo]) errores.push(`Falta el ${campo} de «${d.id}»`);
    }
    if (typeof d.valor !== 'number' || !Number.isFinite(d.valor)) {
      errores.push(`«${d.id}» sin valor numérico real (${d.valor})`);
    } else if (d.valor < rango[0] || d.valor > rango[1]) {
      errores.push(`«${d.id}» fuera de rango realista: ${d.valor} ${d.unidad}`);
    }
    if (!d.serie || d.serie < 50) {
      errores.push(`«${d.id}» sin gráfica de toda la misión (${d.serie ?? 0} puntos)`);
    }
  }
  for (const id of Object.keys(RANGOS)) {
    if (!vistos.has(id)) errores.push(`Falta el dato «${id}» en la telemetría`);
  }
  console.log(`Control de misión: los 4 datos reales cargaron ✔ (fuente: ${fuente ?? '—'})`);
  for (const d of lista) {
    console.log(`  · ${d.nombre} — ${d.valor} ${d.unidad} · gráfica de ${d.serie} puntos · ${d.proveedor}`);
  }
} else {
  errores.push(`Telemetría incompleta: se esperaban 4 datos y hay ${lista.length}`);
}

// ---------- 2. La tecla T oculta y muestra el panel ----------
const panelVisible = () =>
  pagina.evaluate(() => {
    const p = document.getElementById('mision');
    return !!p && p.offsetWidth > 0 && p.offsetHeight > 0;
  });
if (await panelVisible()) {
  await pagina.keyboard.press('T'); // ocultar
  if (await panelVisible()) errores.push('La tecla T no ocultó el control de misión');
  else console.log('Tecla T: el control de misión se oculta ✔');
  await pagina.keyboard.press('T'); // mostrar
  if (!(await panelVisible())) errores.push('La tecla T no volvió a mostrar el control de misión');
  else console.log('Tecla T: el control de misión vuelve a aparecer ✔');
} else {
  errores.push('El control de misión no estaba visible al abrir la página');
}

await pagina.waitForTimeout(400); // que repinten las sparklines ya visibles
await pagina.screenshot({ path: SALIDA });
await navegador.close();

console.log(`Captura guardada: ${SALIDA}`);
const fallosDeRedVivo = errores.filter(esFalloDeRedVivo);
const erroresGraves = errores.filter((e) => !esFalloDeRedVivo(e));
if (fallosDeRedVivo.length) {
  console.log(
    `⚠ El fetch en vivo a la NASA falló (${fallosDeRedVivo.length} mensajes de red); ` +
    `los 4 datos se cargaron igual desde el respaldo local. No cuenta como error.`
  );
}
if (erroresGraves.length === 0) {
  console.log('Sin errores de consola ✔');
} else {
  console.log(`ERRORES DE CONSOLA (${erroresGraves.length}):`);
  for (const e of erroresGraves) console.log('  -', e);
  process.exit(1);
}
