# Proyecto: Simulación 3D del rover Perseverance en Marte

## Objetivo de hoy (2026-12-23)

Construir en una **clase de 60 minutos** una simulación 3D en el navegador del rover
**Perseverance** de la NASA sobre el suelo marciano, con un modelo del rover (cuerpo,
ruas, brazo robótico, RTG, cámaras), terreno de Marte, cielo/ambiente marciano y
controles para conducirlo.

## Decisiones técnicas

- **Three.js** vía CDN en un solo `index.html` — sin instalaciones ni builds, ideal
  para una clase de tiempo limitado.
- El rover se construye con geometrías primitivas (cajas, cilindros) agrupadas, no
  con modelos externos: más rápido de armar y más didáctico.
- Terreno procedural con ruido para simular el suelo de Jezero, color ocre/rojizo.
- Controles: teclado (WASD / flechas) para avanzar, girar y girar en el sitio
  (skid-steer, como un rover real de 6 ruedas).

## Plan de la clase (60 minutos)

| Fase | Min | Qué hacemos |
|------|-----|-------------|
| 1. Escena base | 0–10 | Escena, cámara, luces, cielo marciano, suelo inicial |
| 2. Terreno de Marte | 10–20 | Relieve procedural, color, rocas dispersas |
| 3. El rover Perseverance | 20–35 | Cuerpo, 6 ruedas con suspensión rocker-bogie simplificada, mástil con cámaras, brazo robótico, RTG |
| 4. Movimiento | 35–50 | Controles de conducción, rotación de ruedas, cámara que sigue al rover |
| 5. Detalles finales | 50–60 | Polvo al avanzar, sombras, HUD con velocidad/odómetro, ajustes |

## Registro del proceso

- [x] Crear este `claude.md` con el objetivo y el plan de la clase.
- [x] Fase 1: escena base (escena, cámara, luces, cielo, suelo) — `index.html` con Three.js 0.170 vía CDN, importmap, cielo butterscotch con niebla de polvo, sol direccional con sombras, suelo plano provisional y OrbitControls.
- [x] Fase 2: terreno de Marte — ruido de valor + fbm (4 octavas) hecho a mano en `alturaTerreno(x,z)`: colinas ±4.5 m + rugosidad fina, con la zona central aplanada (zona de aterrizaje). Malla de 160×160 con vertex colors (ocre oscuro → claro según altura + moteado con ruido) y ~70 rocas (dodecaedros/icosaedros escalados al azar, fuera del radio de aterrizaje).
- [ ] Fase 3: construcción del rover (cuerpo, ruedas, mástil, brazo, RTG).
- [ ] Fase 4: conducción con teclado y cámara perseguidora.
- [ ] Fase 5: polvo, sombras y HUD.

## Datos reales del Perseverance (para el modelo)

- Largo ≈ 3 m, ancho ≈ 2.7 m, alto ≈ 2.2 m; masa ≈ 1,025 kg.
- 6 ruedas de aluminio (20 cm ancho) con suspensión rocker-bogie.
- Mástil con cámaras Mastcam-Z y SuperCam (a ~2 m de altura).
- Brazo robótico de 2.1 m con taladro y analizadores de muestras.
- RTG (generador nuclear) en la parte trasera del cuerpo.
- Aterrizó en el cráter Jezero el 18 de febrero de 2021.
