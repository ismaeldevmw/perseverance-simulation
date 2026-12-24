# Paisaje cinematográfico de Marte — Vite + Three.js

## Context

Escena de Marte "de película": dunas, rocas, cielo color caramelo con polvo en suspensión, sol de tarde con luz cálida y sombras suaves, y las dos lunas de Marte (Fobos y Deimos). Se ve algo en el navegador en menos de 2 minutos tras aprobar el plan, y luego se itera. La carpeta de trabajo contiene el proyecto del rover Perseverance, así que este proyecto vive en la subcarpeta `marte-vite/` sin tocar los archivos existentes.

## Pasos

### 0. Guardar el plan
Este archivo (`marte-vite/PLAN.md`).

### 1. Bootstrap rápido (≤2 min hasta verse algo)
- Archivos a mano (`package.json`, `index.html`, `src/main.js`).
- `npm install` con `three`, `vite` y `playwright` (Playwright usará el Chrome del sistema, sin descargar navegadores).
- Escena mínima visible de inmediato; `npm run dev` en background y avisar la URL.

### 2. Escena completa (`marte-vite/src/main.js`)
- **Terreno/dunas:** `PlaneGeometry` 256×256 segmentos, 400×400 m, ruido fbm de valor hecho a mano; colores por vértice.
- **Rocas:** ~100 instancias (`InstancedMesh`) de dodecaedros/icosaedros, sembradas sobre la altura del terreno, con sombras.
- **Cielo:** gradiente caramelo con `ShaderMaterial` en esfera invertida; polvo con `Points` (~1500 partículas, textura procedural en canvas).
- **Sol de tarde:** `DirectionalLight` cálida baja (elevación ~12°), `PCFSoftShadowMap`, disco solar emisivo.
- **Lunas:** Fobos y Deimos como esferas rocosas pálidas.
- **Cámara:** encuadre fijo con parallax sutil al ratón; tonemapping `ACESFilmic`.

### 3. `npm run check`
`scripts/check.mjs`: Playwright `chromium.launch({ channel: 'chrome' })`, abre `http://localhost:5173`, captura `screenshot.png`, lista errores de consola, exit 1 si hay errores.

### 4. Iteración (máximo 3 rondas)
Tras cada mejora grande: `npm run check`, mirar la captura, corregir. Listo cuando: 0 errores de consola y la captura muestra dunas, rocas, cielo caramelo con polvo, sol de tarde con sombras suaves y las dos lunas.

## Verificación
1. `npm run dev` corriendo — visible en `http://localhost:5173`.
2. `npm run check` — captura + errores, hasta 3 rondas.
3. Inspección visual de la captura contra la lista de requisitos.
