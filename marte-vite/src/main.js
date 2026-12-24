import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import './mision.js'; // control de misión: telemetría real de Percy (tecla T)

// ---------- Ruido de valor + fbm (sin dependencias) ----------
function hash2(x, z) {
  let h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return h - Math.floor(h);
}
function noiseValor(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi);
  const c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}
function fbm(x, z, octavas = 4) {
  let valor = 0, amp = 0.5, frec = 1, max = 0;
  for (let i = 0; i < octavas; i++) {
    valor += noiseValor(x * frec, z * frec) * amp;
    max += amp;
    amp *= 0.5;
    frec *= 2.03;
  }
  return valor / max; // 0..1
}

// Altura del terreno: dunas onduladas + rugosidad fina
function alturaTerreno(x, z) {
  const duna = fbm(x * 0.008 + 31.7, z * 0.011 + 12.3, 3); // ondulación larga
  const cresta = Math.pow(duna, 1.6) * 14.0; // dunas prominentes
  const media = fbm(x * 0.03, z * 0.03, 3) * 2.2;
  const fina = fbm(x * 0.15, z * 0.15, 2) * 0.35;
  return cresta + media + fina;
}

// ---------- Escena, cámara, renderer ----------
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xd9a066, 0.0035);

const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 2000);
const CAM_BASE = new THREE.Vector3(38, 16, 52);
const CAM_MIRA = new THREE.Vector3(-12, 6, -40);
camera.position.copy(CAM_BASE);
camera.lookAt(CAM_MIRA);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
document.body.appendChild(renderer.domElement);

// ---------- Cielo caramelo (esfera invertida con shader) ----------
const skyGeo = new THREE.SphereGeometry(900, 32, 16);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: {
    horizonte: { value: new THREE.Color(0xe0a060) },
    medio: { value: new THREE.Color(0xc47a4a) },
    cenit: { value: new THREE.Color(0x5a3628) },
    solDir: { value: new THREE.Vector3(-1, 0.22, -0.45).normalize() }
  },
  vertexShader: `
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    varying vec3 vDir;
    uniform vec3 horizonte, medio, cenit;
    uniform vec3 solDir;
    void main() {
      float h = clamp(vDir.y, 0.0, 1.0);
      vec3 col = mix(horizonte, medio, smoothstep(0.0, 0.28, h));
      col = mix(col, cenit, smoothstep(0.22, 0.75, h));
      // resplandor cálido alrededor del sol
      float sol = pow(max(dot(normalize(vDir), solDir), 0.0), 48.0);
      col += vec3(1.0, 0.75, 0.45) * sol * 0.9;
      float halo = pow(max(dot(normalize(vDir), solDir), 0.0), 6.0);
      col += vec3(0.9, 0.55, 0.3) * halo * 0.25;
      gl_FragColor = vec4(col, 1.0);
    }`
});
scene.add(new THREE.Mesh(skyGeo, skyMat));

// ---------- Sol de tarde: luz direccional cálida baja ----------
const solDir = new THREE.Vector3(-1, 0.22, -0.45).normalize();
const luzSol = new THREE.DirectionalLight(0xffd9a8, 2.6);
luzSol.position.copy(solDir).multiplyScalar(180);
luzSol.castShadow = true;
luzSol.shadow.mapSize.set(2048, 2048);
luzSol.shadow.camera.left = -60;
luzSol.shadow.camera.right = 60;
luzSol.shadow.camera.top = 60;
luzSol.shadow.camera.bottom = -60;
luzSol.shadow.camera.far = 400;
luzSol.shadow.radius = 8;
luzSol.shadow.bias = -0.0004;
scene.add(luzSol);
scene.add(luzSol.target);

// Disco solar emisivo, cerca del horizonte
const solMesh = new THREE.Mesh(
  new THREE.SphereGeometry(22, 24, 24),
  new THREE.MeshBasicMaterial({ color: 0xfff0d0 })
);
solMesh.position.copy(solDir).multiplyScalar(820);
scene.add(solMesh);

// Luz ambiente tenue rosada (cielo marciano)
scene.add(new THREE.HemisphereLight(0xd9a066, 0x4a2a18, 0.55));

// ---------- Terreno con dunas ----------
const TER_SIZE = 480, TER_SEG = 256;
const terGeo = new THREE.PlaneGeometry(TER_SIZE, TER_SIZE, TER_SEG, TER_SEG);
terGeo.rotateX(-Math.PI / 2);
const pos = terGeo.attributes.position;
const colores = [];
const cOscuro = new THREE.Color(0x6b3a22);
const cClaro = new THREE.Color(0xc98a54);
for (let i = 0; i < pos.count; i++) {
  const x = pos.getX(i), z = pos.getZ(i);
  const y = alturaTerreno(x, z);
  pos.setY(i, y);
  const t = THREE.MathUtils.clamp(y / 16, 0, 1);
  const c = cOscuro.clone().lerp(cClaro, t * 0.85 + hash2(x * 3.1, z * 7.7) * 0.15);
  colores.push(c.r, c.g, c.b);
}
terGeo.setAttribute('color', new THREE.Float32BufferAttribute(colores, 3));
terGeo.computeVertexNormals();
const terreno = new THREE.Mesh(
  terGeo,
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 })
);
terreno.receiveShadow = true;
terreno.castShadow = true;
scene.add(terreno);

// ---------- Rocas instanciadas ----------
const rocaGeo = new THREE.DodecahedronGeometry(1, 0);
const rocaMat = new THREE.MeshStandardMaterial({ color: 0x8a5a38, roughness: 0.9, flatShading: true });
const N_ROCAS = 130;
const rocas = new THREE.InstancedMesh(rocaGeo, rocaMat, N_ROCAS);
rocas.castShadow = true;
rocas.receiveShadow = true;
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3();
for (let i = 0; i < N_ROCAS; i++) {
  const x = (hash2(i * 12.9, 7.1) - 0.5) * TER_SIZE * 0.92;
  const z = (hash2(i * 4.7, 19.3) - 0.5) * TER_SIZE * 0.92;
  const esc = 0.5 + hash2(i * 3.3, 55.5) * 2.6;
  e.set(hash2(i, 1) * 3.14, hash2(i, 2) * 3.14, hash2(i, 3) * 3.14);
  q.setFromEuler(e);
  s.set(esc * (0.8 + hash2(i, 4) * 0.5), esc * (0.6 + hash2(i, 5) * 0.4), esc);
  m.compose(new THREE.Vector3(x, alturaTerreno(x, z) + esc * 0.25, z), q, s);
  rocas.setMatrixAt(i, m);
}
scene.add(rocas);

// ---------- El rover Perseverance (modelo GLB oficial de la NASA) ----------
// El modelo viene comprimido con Draco: hacemos servir el decodificador local.
const draco = new DRACOLoader();
draco.setDecoderPath('/draco/');
const cargadorGLTF = new GLTFLoader();
cargadorGLTF.setDRACOLoader(draco);

// Grupo del rover: su origen queda a ras de suelo, entre las ruedas.
// El frente del modelo mira a +Z (ahí están las hazcams_front).
const rover = new THREE.Group();
scene.add(rover);

// Controles de conducción (skid-steer, como el rover real)
const teclas = {};
addEventListener('keydown', (e) => { teclas[e.code] = true; });
addEventListener('keyup', (e) => { teclas[e.code] = false; });

const VEL_MAX = 1.6;   // m/s de demostración (el real va a 0.042 m/s)
const GIRO_MAX = 1.0;  // rad/s
let yaw = 0;           // rumbo: 0 = mirando a +Z
let vel = 0;
const posRover = new THREE.Vector3(0, 0, 0);
let roverCargado = false;

// ---------- Huellas de las ruedas (buffer circular de marcas) ----------
const N_HUELLAS = 900;
const huellaGeo = new THREE.PlaneGeometry(0.26, 0.62);
huellaGeo.rotateX(-Math.PI / 2);
const huellas = new THREE.InstancedMesh(
  huellaGeo,
  new THREE.MeshBasicMaterial({
    color: 0x402916, transparent: true, opacity: 0.55, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
  }),
  N_HUELLAS
);
huellas.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
huellas.frustumCulled = false;
{
  const mOculto = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < N_HUELLAS; i++) huellas.setMatrixAt(i, mOculto);
}
scene.add(huellas);
let idxHuellas = 0;
let distDesdeHuellas = 0;
const mHuellas = new THREE.Matrix4();
const qHuellas = new THREE.Quaternion();

// ---------- Orientación sobre el terreno ----------
// Muestrea la altura delante/detrás y a ambos lados y construye una
// base ortonormal (ejeX, normal, adelante) para tumbar el rover en la pendiente.
const _pA = new THREE.Vector3(), _pB = new THREE.Vector3();
const _pS1 = new THREE.Vector3(), _pS2 = new THREE.Vector3();
const _vF = new THREE.Vector3(), _vS = new THREE.Vector3(), _n = new THREE.Vector3();
const _f2 = new THREE.Vector3(), _ejeX = new THREE.Vector3();
const _mBase = new THREE.Matrix4();
function orientarTerreno(x, z, rumbo, outQuat) {
  const fx = Math.sin(rumbo), fz = Math.cos(rumbo);
  const sx = Math.cos(rumbo), sz = -Math.sin(rumbo);
  _pA.set(x + fx * 1.6, 0, z + fz * 1.6);
  _pB.set(x - fx * 1.6, 0, z - fz * 1.6);
  _pS1.set(x + sx * 1.3, 0, z + sz * 1.3);
  _pS2.set(x - sx * 1.3, 0, z - sz * 1.3);
  _pA.y = alturaTerreno(_pA.x, _pA.z);
  _pB.y = alturaTerreno(_pB.x, _pB.z);
  _pS1.y = alturaTerreno(_pS1.x, _pS1.z);
  _pS2.y = alturaTerreno(_pS2.x, _pS2.z);
  _vF.copy(_pA).sub(_pB).normalize();     // adelante, siguiendo el terreno
  _vS.copy(_pS1).sub(_pS2).normalize();   // lateral, siguiendo el terreno
  _n.copy(_vF).cross(_vS).normalize();    // normal del terreno
  if (_n.y < 0) _n.negate();              // que siempre mire hacia arriba
  _f2.copy(_vS).cross(_n).normalize();    // adelante ortogonal a la normal
  _ejeX.copy(_n).cross(_f2).normalize();
  _mBase.makeBasis(_ejeX, _n, _f2);
  outQuat.setFromRotationMatrix(_mBase);
  return outQuat;
}
const qObjetivo = new THREE.Quaternion();
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
const puntoMira = new THREE.Vector3();

// ---------- Piezas del modelo que son cámaras ----------
// Las registramos en consola y las guardamos para usarlas al final.
const PIEZAS_CAMARA = {
  Mastcam_Z_cams: 'Mastcam-Z — cámaras con zoom del mástil',
  NavCams: 'NavCams — cámaras de navegación del mástil',
  head: 'SuperCam — cabeza instrumental del mástil',
  lens: 'SuperCam — lente del telescopio',
  'microphones.001': 'Micrófono del SuperCam (mástil)',
  hazcams_front: 'Hazcams frontales',
  hazcams_rear: 'Hazcams traseras',
  Up_Look_Camera: 'Cámara que mira hacia arriba (EDL)',
  Down_Look_Camera: 'Cámara que mira hacia abajo (EDL)',
  WATSON: 'WATSON — cámara del brazo robótico'
};
window.__camarasRover = {};

// ---------- Carga del modelo a tamaño real ----------
cargadorGLTF.load(
  '/models/perseverance.glb',
  (gltf) => {
    const modelo = gltf.scene;
    // Tamaño real: el modelo está en metros; normalizamos por el ancho
    // de vía real del rover (2.7 m de rueda a rueda).
    const caja = new THREE.Box3().setFromObject(modelo);
    const escala = 2.7 / (caja.max.x - caja.min.x);
    modelo.scale.setScalar(escala);
    // Ruedas al suelo del grupo y centrado entre ejes
    modelo.position.set(
      -(caja.min.x + caja.max.x) * 0.5 * escala,
      -caja.min.y * escala,
      -(caja.min.z + caja.max.z) * 0.5 * escala
    );
    modelo.traverse((o) => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    });
    rover.add(modelo);

    // Punto de partida sobre el terreno
    posRover.set(0, alturaTerreno(0, 0), 0);
    rover.position.copy(posRover);
    orientarTerreno(0, 0, yaw, qObjetivo);
    rover.quaternion.copy(qObjetivo);

    // En consola: las piezas que son cámaras (las usaremos al final)
    console.log('%c📷 Piezas del Perseverance que son cámaras:', 'font-weight:bold;color:#e8a04a');
    for (const [nombre, descripcion] of Object.entries(PIEZAS_CAMARA)) {
      const pieza = modelo.getObjectByName(nombre);
      if (!pieza) continue;
      pieza.getWorldPosition(_v);
      window.__camarasRover[nombre] = pieza;
      console.log(
        `📷 ${nombre} — ${descripcion} · mástil/cuerpo, offset local ` +
        `(${_v.x.toFixed(2)}, ${_v.y.toFixed(2)}, ${_v.z.toFixed(2)}) m`
      );
    }

    document.getElementById('cargando')?.remove();
    roverCargado = true;
  },
  undefined,
  (err) => {
    console.error('No se pudo cargar el modelo del rover:', err);
    document.getElementById('cargando')?.remove();
  }
);

// ---------- Polvo en suspensión ----------
function texturaPolvo() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255, 220, 170, 0.9)');
  g.addColorStop(0.5, 'rgba(230, 180, 120, 0.35)');
  g.addColorStop(1, 'rgba(230, 180, 120, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}
const N_POLVO = 1600;
const polvoGeo = new THREE.BufferGeometry();
const pPos = new Float32Array(N_POLVO * 3);
const pVel = [];
for (let i = 0; i < N_POLVO; i++) {
  pPos[i * 3] = (Math.random() - 0.5) * 300;
  pPos[i * 3 + 1] = Math.random() * 40 + 0.5;
  pPos[i * 3 + 2] = (Math.random() - 0.5) * 300;
  pVel.push({ x: (Math.random() - 0.5) * 0.6, y: 0.05 + Math.random() * 0.12, z: (Math.random() - 0.5) * 0.6 });
}
polvoGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
const polvo = new THREE.Points(polvoGeo, new THREE.PointsMaterial({
  map: texturaPolvo(), size: 0.9, transparent: true, opacity: 0.55,
  depthWrite: false, blending: THREE.AdditiveBlending
}));
scene.add(polvo);

// ---------- Las dos lunas: Fobos y Deimos ----------
const matLuna = new THREE.MeshStandardMaterial({ color: 0x9a8a78, roughness: 1, flatShading: true });
const fobos = new THREE.Mesh(new THREE.IcosahedronGeometry(9, 1), matLuna);
fobos.position.set(-320, 240, -520);
scene.add(fobos);
const deimos = new THREE.Mesh(new THREE.IcosahedronGeometry(4.5, 1), matLuna.clone());
deimos.material.color.set(0xb0a090);
deimos.position.set(280, 320, -620);
scene.add(deimos);

// ---------- Parallax sutil con el ratón ----------
let ratonX = 0, ratonY = 0;
addEventListener('pointermove', (ev) => {
  ratonX = (ev.clientX / innerWidth - 0.5) * 2;
  ratonY = (ev.clientY / innerHeight - 0.5) * 2;
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------- Bucle ----------
const reloj = new THREE.Clock();
let frames = 0;
function animar() {
  requestAnimationFrame(animar);
  const dt = Math.min(reloj.getDelta(), 0.05); // evita saltos tras cargar el modelo

  if (roverCargado) {
    // --- conducción (skid-steer: WASD / flechas) ---
    const acelera =
      (teclas.KeyW || teclas.ArrowUp ? 1 : 0) -
      (teclas.KeyS || teclas.ArrowDown ? 1 : 0);
    const gira =
      (teclas.KeyA || teclas.ArrowLeft ? 1 : 0) -
      (teclas.KeyD || teclas.ArrowRight ? 1 : 0);
    const velObjetivo = acelera > 0 ? VEL_MAX : acelera < 0 ? -VEL_MAX * 0.55 : 0;
    vel += (velObjetivo - vel) * (1 - Math.exp(-2.4 * dt));
    // gira también en el sitio (como un rover de 6 ruedas), y un poco más al moverse
    yaw += gira * GIRO_MAX * dt * (0.45 + 0.55 * Math.min(Math.abs(vel) / VEL_MAX, 1));
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    posRover.x += fx * vel * dt;
    posRover.z += fz * vel * dt;
    const LIM = TER_SIZE * 0.46; // sin salir del terreno
    posRover.x = THREE.MathUtils.clamp(posRover.x, -LIM, LIM);
    posRover.z = THREE.MathUtils.clamp(posRover.z, -LIM, LIM);
    posRover.y = alturaTerreno(posRover.x, posRover.z);
    rover.position.copy(posRover);
    // tumba el rover sobre la pendiente, con suavizado
    orientarTerreno(posRover.x, posRover.z, yaw, qObjetivo);
    rover.quaternion.slerp(qObjetivo, 1 - Math.exp(-6 * dt));

    // --- huellas de las ruedas ---
    distDesdeHuellas += Math.abs(vel) * dt;
    if (distDesdeHuellas > 0.5) {
      distDesdeHuellas = 0;
      const sx = Math.cos(yaw), sz = -Math.sin(yaw);
      for (const lado of [-1.12, 1.12]) { // una marca por banda de ruedas
        const hx = posRover.x + sx * lado - fx * 1.05;
        const hz = posRover.z + sz * lado - fz * 1.05;
        orientarTerreno(hx, hz, yaw, qHuellas);
        mHuellas.compose(_v2.set(hx, alturaTerreno(hx, hz) + 0.02, hz), qHuellas, _v.set(1, 1, 1));
        huellas.setMatrixAt(idxHuellas, mHuellas);
        idxHuellas = (idxHuellas + 1) % N_HUELLAS;
      }
      huellas.instanceMatrix.needsUpdate = true;
    }

    // --- cámara perseguidora (con algo de parallax del ratón) ---
    _v.set(
      posRover.x - fx * 9 + ratonX * 2.5,
      posRover.y + 4.3 - ratonY * 1.6,
      posRover.z - fz * 9
    );
    // que la cámara no se meta bajo las dunas
    _v.y = Math.max(_v.y, alturaTerreno(_v.x, _v.z) + 1.4);
    camera.position.lerp(_v, 1 - Math.exp(-2.2 * dt));
    _v2.set(posRover.x + fx * 2.2, posRover.y + 1.5, posRover.z + fz * 2.2);
    puntoMira.lerp(_v2, 1 - Math.exp(-3.5 * dt));
    camera.lookAt(puntoMira);

    // el sol y su cámara de sombras siguen al rover
    luzSol.position.copy(posRover).addScaledVector(solDir, 180);
    luzSol.target.position.copy(posRover);
  } else {
    // mientras carga: encuadre fijo con parallax
    camera.position.x = CAM_BASE.x + ratonX * 4;
    camera.position.y = CAM_BASE.y - ratonY * 2.5;
    camera.lookAt(CAM_MIRA);
  }

  // polvo flotando
  const arr = polvoGeo.attributes.position.array;
  for (let i = 0; i < N_POLVO; i++) {
    const v = pVel[i];
    arr[i * 3] += v.x * dt;
    arr[i * 3 + 1] += v.y * dt;
    arr[i * 3 + 2] += v.z * dt;
    if (arr[i * 3 + 1] > 42) arr[i * 3 + 1] = 0.5;
    if (Math.abs(arr[i * 3]) > 160) arr[i * 3] *= -0.98;
    if (Math.abs(arr[i * 3 + 2]) > 160) arr[i * 3 + 2] *= -0.98;
  }
  polvoGeo.attributes.position.needsUpdate = true;
  // lunas derivando muy despacio
  fobos.rotation.y += dt * 0.02;
  deimos.rotation.y += dt * 0.03;
  renderer.render(scene, camera);
  if (roverCargado && ++frames >= 10) window.__marteReady = true; // flag para el check
}
animar();
