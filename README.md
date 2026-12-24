# Perseverance en Marte · Simulación 3D en el navegador

Simulación 3D del rover **Perseverance** de la NASA sobre el suelo del cráter Jezero,
corriendo por completo en el navegador. El rover es el modelo 3D oficial de la NASA
(comprimido con Draco) a escala real, y el panel de telemetría muestra **datos reales
de la misión**: el odómetro del rover, la elevación e inclinación del terreno por donde
ha rodado, y el tiempo que tarda hoy una señal de radio en llegar de la Tierra a Marte.

![Captura de la simulación](screenshot.png)

## Características

- **Escena marciana cinematográfica** — dunas generadas proceduralmente con ruido fbm
  (480 × 480 m, colores por vértice), ~130 rocas instanciadas, cielo color caramelo con
  shader propio, polvo en suspensión (1 600 partículas), sol de tarde con sombras suaves
  y las dos lunas de Marte (Fobos y Deimos).
- **El rover real, no una caja con ruedas** — el modelo GLB oficial de la NASA cargado
  con `GLTFLoader` + `DRACOLoader`, normalizado a las dimensiones reales del vehículo
  (2,7 m de vía entre ruedas).
- **Conducción skid-steer**, como el rover de 6 ruedas real: avanza y gira también
  sobre su propio eje, se tumba sobre las pendientes muestreando la altura del terreno
  en cuatro puntos alrededor del vehículo, y deja **huellas de ruedas** que se acumulan
  sobre el suelo (buffer circular de 900 marcas instanciadas).
- **Panel de control de misión** (tecla `T`), inspirado en [Open MCT](https://nasa.github.io/openmct/),
  el framework de telemetría de la NASA: cada dato se declara una sola vez con sus
  metadatos — nombre, unidad, proveedor, color, función de medida — y el panel se
  construye solo desde esa lista.
- **Telemetría real de la misión**, cargada en vivo desde los waypoints oficiales del
  M20 (NASA/JPL) con una copia local de respaldo:
  - Distancia recorrida desde el aterrizaje (18 feb 2021).
  - Elevación del terreno y inclinación en cada parada.
  - **Tiempo de luz Tierra→Marte** calculado en vivo con los elementos keplerianos
    del JPL (válidos 1800–2050): posición heliocéntrica de ambos planetas → distancia
    → minutos que tarda una señal de radio.
- **Verificación automatizada** de la simulación con Playwright sobre el Chrome del
  sistema: captura de pantalla, cero errores de consola y aserciones sobre los datos
  reales (rangos plausibles, series completas, tecla `T` funcional).

## Stack

| Capa | Tecnología |
|------|------------|
| Render 3D | [Three.js](https://threejs.org/) 0.171 — WebGL, sombras PCF, tonemapping ACES Filmic |
| Bundler / dev server | [Vite](https://vite.dev/) 6 |
| Pruebas y capturas | [Playwright](https://playwright.dev/) (Chrome del sistema) |
| Datos | NASA MMGIS (waypoints M20) · elementos keplerianos JPL |
| Modelo 3D | GLB oficial del Perseverance (NASA), compresión Draco |

Sin backend, sin base de datos: todo el cómputo —terreno, física simplificada,
órbitas planetarias— ocurre en el cliente.

## Cómo usarlo

```bash
npm install
npm run dev        # → http://localhost:5173
```

**Controles en la simulación:**

| Tecla | Acción |
|-------|--------|
| `W` / `S` o ↑ / ↓ | avanzar y retroceder |
| `A` / `D` o ← / → | girar (también en el sitio, como el rover real) |
| `T` | ocultar / mostrar el panel de control de misión |

El ratón añade un parallax sutil a la cámara perseguidora.

**Otros comandos:**

```bash
npm run check      # abre la página con Playwright, captura screenshot.png
                   # y verifica telemetría, tecla T y consola sin errores
npm run build      # build de producción con Vite
node scripts/inspect-glb.mjs public/models/perseverance.glb
                   # utilidad: árbol de nodos y dimensiones del GLB
```

> `npm run check` necesita `npm run dev` corriendo en paralelo. El único fallo
> tolerado es que el fetch en vivo a la NASA no responda, siempre que los cuatro
> datos carguen desde el respaldo local.

## Estructura

```
index.html                  # shell de la app: loader, ayuda y estilos del panel
src/main.js                 # escena, terreno, rover, conducción y bucle de render
src/mision.js               # panel de telemetría: 4 datos reales + sparklines
scripts/check.mjs           # verificación automatizada (Playwright)
scripts/inspect-glb.mjs     # inspección de modelos GLB
public/models/              # perseverance.glb — modelo oficial NASA (Draco)
public/draco/               # decodificador Draco servido localmente
public/data/                # respaldo local de los waypoints M20
```

## Fuentes y créditos

- Modelo 3D del Perseverance y waypoints de la misión: [NASA/JPL-Caltech](https://mars.nasa.gov/mars2020/)
  (vía [MMGIS](https://mars.nasa.gov/mmgis-maps/M20/Layers/json/M20_waypoints.json)).
- Elementos keplerianos aproximados: JPL, válidos 1800–2050.
- El diseño del panel de telemetría sigue el patrón de declaración de datos de
  [Open MCT](https://nasa.github.io/openmct/) (NASA Ames).

Proyecto educativo sin afiliación con la NASA.
