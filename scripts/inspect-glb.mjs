// Inspección de un GLB: imprime el árbol de nodos, cámaras, mallas
// y dimensiones (a partir de los min/max de los accessors de posición).
// Uso: node scripts/inspect-glb.mjs <ruta-al-glb>
import { readFileSync } from 'node:fs';

const ruta = process.argv[2];
if (!ruta) {
  console.error('Uso: node scripts/inspect-glb.mjs <ruta-al-glb>');
  process.exit(1);
}

const buf = readFileSync(ruta);
const magic = buf.readUInt32LE(0);
if (magic !== 0x46546c67) { // 'glTF'
  console.error('No es un GLB válido');
  process.exit(1);
}
const jsonLen = buf.readUInt32LE(12);
const jsonType = buf.readUInt32LE(16);
if (jsonType !== 0x4e4f534a) { // 'JSON'
  console.error('El primer chunk no es JSON');
  process.exit(1);
}
const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));

console.log('=== Metadatos ===');
console.log('generator:', gltf.asset?.generator);
console.log('version:', gltf.asset?.version);
console.log('extensionsUsed:', gltf.extensionsUsed ?? '(ninguna)');
console.log('escenas:', gltf.scenes?.length, '| nodos:', gltf.nodes?.length,
  '| mallas:', gltf.meshes?.length, '| materiales:', gltf.materials?.length,
  '| cámaras glTF:', gltf.cameras?.length ?? 0);
console.log('animaciones:', gltf.animations?.length ?? 0);

// min/max global de todos los accessors POSITION
let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
for (const mesh of gltf.meshes ?? []) {
  for (const prim of mesh.primitives ?? []) {
    const acc = gltf.accessors?.[prim.attributes?.POSITION];
    if (!acc?.min || !acc?.max) continue;
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i], acc.min[i]);
      max[i] = Math.max(max[i], acc.max[i]);
    }
  }
}
console.log('\n=== Dimensiones (unidades del modelo) ===');
console.log('min:', min.map(v => v.toFixed(3)).join(', '));
console.log('max:', max.map(v => v.toFixed(3)).join(', '));
console.log('tamaño:', (max[0] - min[0]).toFixed(3), 'x', (max[1] - min[1]).toFixed(3), 'x', (max[2] - min[2]).toFixed(3));

console.log('\n=== Árbol de nodos (nombre | tipo | hijos) ===');
const nodes = gltf.nodes ?? [];
function tipoDe(n) {
  if (n.camera !== undefined) return 'CÁMARA';
  if (n.mesh !== undefined) return 'malla';
  if (n.skin !== undefined) return 'skin';
  return 'grupo';
}
function imprimir(i, prof) {
  const n = nodes[i];
  const ind = '  '.repeat(prof);
  const extras = [];
  if (n.mesh !== undefined) extras.push('mesh=' + n.mesh);
  if (n.camera !== undefined) extras.push('camera=' + n.camera);
  if (n.translation) extras.push('pos=' + n.translation.map(v => v.toFixed(2)).join(','));
  console.log(`${ind}- ${n.name ?? '(sin nombre)'} [${tipoDe(n)}]${extras.length ? ' (' + extras.join(' ') + ')' : ''}`);
  for (const h of n.children ?? []) imprimir(h, prof + 1);
}
for (const s of gltf.scenes ?? []) {
  for (const r of s.nodes ?? []) imprimir(r, 0);
}

if (gltf.cameras?.length) {
  console.log('\n=== Cámaras glTF ===');
  gltf.cameras.forEach((c, i) => console.log(i, c.name ?? '(sin nombre)', c.type));
}

// ---------- AABB en mundo (componiendo transforms de los nodos) ----------
// Mat4 en orden column-major como glTF, solo lo que necesitamos.
function matIdentidad() { return [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]; }
function matMul(a, b) { // a * b
  const r = new Array(16);
  for (let c = 0; c < 4; c++) for (let f = 0; f < 4; f++) {
    r[c * 4 + f] = a[f] * b[c * 4] + a[4 + f] * b[c * 4 + 1] + a[8 + f] * b[c * 4 + 2] + a[12 + f] * b[c * 4 + 3];
  }
  return r;
}
function quatAMat(q) {
  const [x, y, z, w] = q;
  return [
    1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0,
    2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0,
    2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0,
    0, 0, 0, 1
  ];
}
function matDeNodo(n) {
  if (n.matrix) return n.matrix;
  const t = n.translation ?? [0, 0, 0];
  const r = n.rotation ? quatAMat(n.rotation) : matIdentidad();
  const s = n.scale ?? [1, 1, 1];
  return [
    r[0] * s[0], r[1] * s[0], r[2] * s[0], 0,
    r[4] * s[1], r[5] * s[1], r[6] * s[1], 0,
    r[8] * s[2], r[9] * s[2], r[10] * s[2], 0,
    t[0], t[1], t[2], 1
  ];
}
function aplicarPunto(m, p) {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]
  ];
}
function aabbNodo(i) { // AABB local del mesh del nodo i
  const n = nodes[i];
  const acc = gltf.accessors?.[gltf.meshes?.[n.mesh]?.primitives?.[0]?.attributes?.POSITION];
  if (!acc?.min) return null;
  return { min: acc.min, max: acc.max };
}
function acumular(mundo, aabb, out) {
  if (!aabb) return;
  for (const cx of [0, 1]) for (const cy of [0, 1]) for (const cz of [0, 1]) {
    const p = aplicarPunto(mundo, [
      cx ? aabb.max[0] : aabb.min[0],
      cy ? aabb.max[1] : aabb.min[1],
      cz ? aabb.max[2] : aabb.min[2]
    ]);
    for (let k = 0; k < 3; k++) {
      out.min[k] = Math.min(out.min[k], p[k]);
      out.max[k] = Math.max(out.max[k], p[k]);
    }
  }
}
function vacio() { return { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }; }
function mostrar(et, bb) {
  const t = [bb.max[0] - bb.min[0], bb.max[1] - bb.min[1], bb.max[2] - bb.min[2]];
  console.log(`${et}: tamaño ${t.map(v => v.toFixed(2)).join(' × ')} | min ${bb.min.map(v => v.toFixed(2)).join(', ')} | max ${bb.max.map(v => v.toFixed(2)).join(', ')}`);
}
console.log('\n=== AABB en mundo (por nodo raíz y total) ===');
const total = vacio();
function recorrer(i, mundo) {
  const n = nodes[i];
  const m = matMul(mundo, matDeNodo(n));
  const out = vacio();
  acumular(m, aabbNodo(i), out);
  acumular(m, aabbNodo(i), total); // los meshes de los hijos se suman al bajar
  for (const h of n.children ?? []) {
    const delHijo = recorrer(h, m);
    for (let k = 0; k < 3; k++) {
      out.min[k] = Math.min(out.min[k], delHijo.min[k]);
      out.max[k] = Math.max(out.max[k], delHijo.max[k]);
    }
  }
  return out;
}
for (const s of gltf.scenes ?? []) {
  for (const rI of s.nodes ?? []) {
    const bb = recorrer(rI, matIdentidad());
    if (bb.min[0] !== Infinity) mostrar(`  ${nodes[rI].name ?? '(sin nombre)'}`, bb);
  }
}
mostrar('TOTAL DEL MODELO', total);
