// ---------- Control de misión (patrón de telemetría, estilo Open MCT) ----------
// Igual que en Open MCT, cada dato se declara UNA sola vez con sus metadatos
// — nombre, unidad y proveedor — más cómo se mide y qué significa. El panel
// se construye solo desde esa lista: añadir un dato nuevo es añadir una
// entrada, nada más.
// La tecla T oculta y muestra el panel.

const URL_NASA = 'https://mars.nasa.gov/mmgis-maps/M20/Layers/json/M20_waypoints.json';
const URL_RESPALDO = '/data/M20_waypoints.json'; // copia local, por si falla la red
const ATERRIZAJE_MS = Date.UTC(2021, 1, 18);     // aterrizaje en Jezero (18 feb 2021)
const MIN_LUZ_POR_AU = 8.3167;                  // minutos que tarda la luz en cruzar 1 UA
const RAD = Math.PI / 180;

// ---------- Tiempo de luz Tierra→Marte, calculado en vivo ----------
// Elementos keplerianos aproximados (JPL, válidos 1800–2050): posición
// heliocéntrica de cada planeta → distancia entre ambos → minutos de luz.
const PLANETAS = {
  tierra: {
    a: 1.00000261, e: 0.01671123, i: -0.00001531, L: 100.46457166, w: 102.93768193, N: 0.0,
    ra: 0.00000562, re: -0.00004392, ri: -0.01294668, rL: 35999.37244981, rw: 0.32327364, rN: 0.0
  },
  marte: {
    a: 1.52371034, e: 0.09339410, i: 1.84969142, L: -4.55343205, w: -23.94362959, N: 49.55953891,
    ra: 0.00001847, re: 0.00007882, ri: -0.00813131, rL: 19140.29934243, rw: 0.44441088, rN: -0.29257343
  }
};
function posHelio(el, T) {
  const a = el.a + el.ra * T, e = el.e + el.re * T;
  const i = (el.i + el.ri * T) * RAD;
  const L = (el.L + el.rL * T) * RAD;
  const peri = (el.w + el.rw * T) * RAD; // longitud del perihelio
  const N = (el.N + el.rN * T) * RAD;
  const w = peri - N;                     // argumento del perihelio
  const M = L - peri;                     // anomalía media
  let E = M;
  for (let k = 0; k < 12; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const xv = a * (Math.cos(E) - e), yv = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const v = Math.atan2(yv, xv), r = Math.hypot(xv, yv);
  const u = v + w;
  return [
    r * (Math.cos(N) * Math.cos(u) - Math.sin(N) * Math.sin(u) * Math.cos(i)),
    r * (Math.sin(N) * Math.cos(u) + Math.cos(N) * Math.sin(u) * Math.cos(i)),
    r * (Math.sin(u) * Math.sin(i))
  ];
}
function distanciaTierraMarte(ms) {
  const T = (ms / 86400000 + 2440587.5 - 2451545.0) / 36525; // siglos julianos desde J2000
  const A = posHelio(PLANETAS.tierra, T), B = posHelio(PLANETAS.marte, T);
  return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); // UA
}
function luzMin(ms) {
  return distanciaTierraMarte(ms) * MIN_LUZ_POR_AU;
}

// ---------- Formato es-ES ----------
const fmtKm = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });
const fmtM = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 });
const fmt1 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });
const fmtFecha = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });

// ---------- La lista de telemetría (una declaración por dato) ----------
// deWaypoint: cómo se mide este dato sobre un waypoint del historial de
// manejos de la NASA (null = ese punto no vale). eje: 'sol' o 'fecha'.
const DATOS = [
  {
    id: 'distancia',
    nombre: 'Distancia recorrida',
    unidad: 'km',
    proveedor: 'NASA/JPL · historial de manejos (waypoints M20)',
    frase: 'Todo lo que Percy ha rodado desde que aterrizó: ya cruzó la meta de un maratón.',
    color: '#338ced',
    eje: 'sol',
    deWaypoint: (p) => p.dist_total_m / 1000,
    formato: (v) => fmtKm.format(v)
  },
  {
    id: 'elevacion',
    nombre: 'Altura del terreno',
    unidad: 'm',
    proveedor: 'NASA/JPL · historial de manejos (waypoints M20)',
    frase: 'Cuánto sube o baja el suelo de Jezero bajo las ruedas, medido desde el «nivel del mar» de Marte.',
    color: '#e76624',
    eje: 'sol',
    deWaypoint: (p) => (p.elev_geoid !== null && p.elev_geoid > -9999 ? p.elev_geoid : null),
    formato: (v) => fmtM.format(v)
  },
  {
    id: 'inclinacion',
    nombre: 'Inclinación',
    unidad: '°',
    proveedor: 'NASA/JPL · historial de manejos (waypoints M20)',
    frase: 'Cuánto se tumba Percy sobre la pendiente en cada parada; el equipo lo vigila para que no vuelque.',
    color: '#00a888',
    eje: 'sol',
    deWaypoint: (p) => (p.tilt !== null && p.tilt > -9999 ? p.tilt : null),
    formato: (v) => fmt1.format(v)
  },
  {
    id: 'luz',
    nombre: 'Tiempo de luz',
    unidad: 'min',
    proveedor: 'Calculado en vivo · elementos keplerianos JPL',
    frase: 'Lo que tarda una señal de radio en llegar de la Tierra a Percy; sus órdenes y fotos viajan a esa velocidad.',
    color: '#d28e05',
    eje: 'fecha',
    formato: (v) => fmt1.format(v)
  }
];
for (const d of DATOS) { d.serie = []; d.valor = null; d.hover = null; }

// ---------- Cargar el historial de manejos ----------
async function cargarWaypoints() {
  let resp, fuente = 'NASA (en vivo)';
  try {
    resp = await fetch(URL_NASA);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  } catch (err) {
    fuente = 'respaldo local de la NASA';
    resp = await fetch(URL_RESPALDO);
    if (!resp.ok) throw new Error(`Ni NASA (${err.message}) ni el respaldo local (HTTP ${resp.status})`);
  }
  const geo = await resp.json();
  const props = geo.features.map((f) => f.properties).filter((p) => p && typeof p.sol === 'number');
  props.sort((a, b) => a.sol - b.sol);
  const porSol = new Map();
  for (const p of props) porSol.set(p.sol, p); // nos quedamos con el último registro de cada sol
  return { puntos: [...porSol.values()], fuente };
}

function serieLuz() {
  const hoy = Date.now(), SEMANA = 7 * 86400000, pts = [];
  for (let t = ATERRIZAJE_MS; t <= hoy; t += SEMANA) pts.push({ x: t, y: luzMin(t) });
  pts.push({ x: hoy, y: luzMin(hoy) });
  return pts;
}

// ---------- Construcción del panel (solo DOM + textContent) ----------
function el(tag, cls, texto) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (texto != null) e.textContent = texto;
  return e;
}

const panel = el('section', null);
panel.id = 'mision';
{
  const cabecera = el('div', 'mision-cabecera');
  const titulo = el('div', 'mision-titulo');
  titulo.append(el('h2', null, 'Control de misión'));
  const estado = el('p', 'estado');
  estado.append(el('span', 'punto'), document.createTextNode('Enlace con la Tierra activo'));
  titulo.append(estado);
  const chipSol = el('span', 'chip', 'SOL —');
  chipSol.id = 'mision-sol';
  cabecera.append(titulo, chipSol);
  panel.append(cabecera);
}
for (const dato of DATOS) {
  const tile = el('article', 'dato');
  const fila = el('div', 'fila-nombre');
  fila.append(el('h3', 'nombre', dato.nombre), el('span', 'chip', dato.unidad));
  const valor = el('p', 'valor', '—');
  const spark = el('canvas', 'spark');
  spark.tabIndex = 0;
  spark.setAttribute('role', 'img');
  tile.append(
    fila,
    el('p', 'proveedor', dato.proveedor),
    valor,
    spark,
    el('p', 'frase', dato.frase)
  );
  panel.append(tile);
  dato.dom = { tile, valor, spark };
}
document.body.append(panel);

// ---------- Pintado de una sparkline ----------
function etiquetaX(dato, p) {
  return dato.eje === 'sol' ? `SOL ${p.x}` : fmtFecha.format(new Date(p.x));
}
function punto(ctx, x, y, color) {
  // marcador r=4 con su anillo de superficie de 2px
  ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(25,25,25,0.95)'; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2);
  ctx.fillStyle = color; ctx.fill();
}
function lectura(ctx, w, texto) {
  ctx.font = '10.5px system-ui, -apple-system, "Segoe UI", sans-serif';
  const tw = ctx.measureText(texto).width, pw = tw + 14, ph = 17;
  let px = 4;
  if (px + pw > w - 4) px = Math.max(4, w - pw - 4);
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(px, 4, pw, ph, 8.5);
  else ctx.rect(px, 4, pw, ph);
  ctx.fillStyle = 'rgba(11,11,11,0.88)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#efefef';
  ctx.textBaseline = 'middle';
  ctx.fillText(texto, px + 7, 13.5);
}
function pintar(dato) {
  const cv = dato.dom.spark, serie = dato.serie;
  const w = cv.clientWidth, h = cv.clientHeight;
  if (!w || !serie.length) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  if (cv.width !== Math.round(w * dpr)) cv.width = Math.round(w * dpr);
  if (cv.height !== Math.round(h * dpr)) cv.height = Math.round(h * dpr);
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const pad = 5;
  let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
  for (const p of serie) {
    if (p.x < minx) minx = p.x;
    if (p.x > maxx) maxx = p.x;
    if (p.y < miny) miny = p.y;
    if (p.y > maxy) maxy = p.y;
  }
  const X = (x) => pad + ((x - minx) / (maxx - minx || 1)) * (w - 2 * pad);
  const Y = (y) => h - pad - ((y - miny) / (maxy - miny || 1)) * (h - 2 * pad);
  dato._X = X; // para encontrar el punto más cercano al puntero

  // lavado de área al 10 % bajo la línea
  ctx.beginPath();
  serie.forEach((p, i) => (i ? ctx.lineTo(X(p.x), Y(p.y)) : ctx.moveTo(X(p.x), Y(p.y))));
  ctx.lineTo(X(maxx), h - 1); ctx.lineTo(X(minx), h - 1); ctx.closePath();
  ctx.fillStyle = dato.color + '1a'; ctx.fill();
  // línea de 2px
  ctx.beginPath();
  serie.forEach((p, i) => (i ? ctx.lineTo(X(p.x), Y(p.y)) : ctx.moveTo(X(p.x), Y(p.y))));
  ctx.strokeStyle = dato.color; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.stroke();
  // punto actual
  const ult = serie[serie.length - 1];
  punto(ctx, X(ult.x), Y(ult.y), dato.color);

  // hover/foco: crosshair + lectura
  const i = dato.hover;
  let leido = ult;
  if (i != null && serie[i]) {
    const p = serie[i];
    ctx.strokeStyle = '#474747'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(X(p.x), 3); ctx.lineTo(X(p.x), h - 3); ctx.stroke();
    punto(ctx, X(p.x), Y(p.y), dato.color);
    leido = p;
  }
  if (i != null) lectura(ctx, w, `${etiquetaX(dato, leido)} · ${dato.formato(leido.y)} ${dato.unidad}`);
}

function refrescarDato(dato) {
  const v = dato.valor;
  dato.dom.valor.textContent = v == null ? '—' : dato.formato(v);
  if (v != null && dato.serie.length) {
    const ys = dato.serie.map((p) => p.y);
    dato.dom.spark.setAttribute('aria-label',
      `${dato.nombre} (${dato.unidad}), ${dato.proveedor}. ` +
      `Actual: ${dato.formato(v)} ${dato.unidad}; mínimo ${dato.formato(Math.min(...ys))} ` +
      `y máximo ${dato.formato(Math.max(...ys))} de toda la misión.`);
  }
  pintar(dato);
}

// interacción de cada sparkline
for (const dato of DATOS) {
  const cv = dato.dom.spark;
  cv.addEventListener('pointermove', (ev) => {
    if (!dato.serie.length) return;
    const r = cv.getBoundingClientRect();
    const px = ev.clientX - r.left;
    let mejor = 0, mejorD = Infinity;
    dato.serie.forEach((p, i) => {
      const d = Math.abs(dato._X(p.x) - px);
      if (d < mejorD) { mejorD = d; mejor = i; }
    });
    dato.hover = mejor;
    pintar(dato);
  });
  cv.addEventListener('pointerleave', () => { dato.hover = null; pintar(dato); });
  cv.addEventListener('focus', () => { dato.hover = dato.serie.length - 1; pintar(dato); });
  cv.addEventListener('blur', () => { dato.hover = null; pintar(dato); });
}

addEventListener('resize', () => { for (const d of DATOS) pintar(d); });

// ---------- La tecla T oculta y muestra el panel ----------
addEventListener('keydown', (e) => {
  if (e.code !== 'KeyT' || e.repeat) return;
  panel.classList.toggle('oculto');
  if (!panel.classList.contains('oculto')) for (const d of DATOS) pintar(d); // reencuadrar
});

// ---------- Arranque: cargar datos y encender el panel ----------
(async () => {
  // el tiempo de luz no depende de la red: siempre en vivo
  const dLuz = DATOS.find((d) => d.id === 'luz');
  dLuz.serie = serieLuz();
  dLuz.valor = dLuz.serie[dLuz.serie.length - 1].y;
  refrescarDato(dLuz);
  setInterval(() => { // se recalcula en vivo cada 30 s
    const ahora = Date.now();
    dLuz.valor = luzMin(ahora);
    dLuz.serie[dLuz.serie.length - 1] = { x: ahora, y: dLuz.valor };
    refrescarDato(dLuz);
  }, 30000);

  // los otros tres vienen del historial de manejos de la NASA
  let fuente = null;
  try {
    const { puntos: waypoints, fuente: f } = await cargarWaypoints();
    fuente = f;
    let solActual = 0;
    for (const dato of DATOS) {
      if (!dato.deWaypoint) continue;
      for (const p of waypoints) {
        const v = dato.deWaypoint(p);
        if (v == null || !Number.isFinite(v)) continue;
        dato.serie.push({ x: p.sol, y: v });
        if (p.sol > solActual) solActual = p.sol;
      }
      dato.valor = dato.serie.length ? dato.serie[dato.serie.length - 1].y : null;
      refrescarDato(dato);
    }
    document.getElementById('mision-sol').textContent = `SOL ${solActual}`;
  } catch (err) {
    console.error('Control de misión: no se pudo cargar el historial de manejos de la NASA:', err.message);
    for (const dato of DATOS) {
      if (dato.deWaypoint) dato.dom.tile.classList.add('sin-datos');
    }
    return; // sin datos reales no marcamos la lista como lista
  }

  // lista de telemetría para npm run check (y para curiosear en consola)
  window.__misionLista = DATOS.map((d) => ({
    id: d.id,
    nombre: d.nombre,
    unidad: d.unidad,
    proveedor: d.proveedor,
    valor: d.valor,
    etiqueta: d.serie.length ? etiquetaX(d, d.serie[d.serie.length - 1]) : null,
    serie: d.serie.length
  }));
  window.__misionLista.fuente = fuente;
  console.log(
    `%c🛰️ Control de misión: telemetría cargada (${fuente}) — mira window.__misionLista`,
    'font-weight:bold;color:#e76624'
  );
  window.__misionLista.sol = (() => {
    const d = DATOS.find((x) => x.id === 'distancia');
    return d.serie.length ? d.serie[d.serie.length - 1].x : null;
  })();
})();
