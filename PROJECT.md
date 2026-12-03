# PROJECT — AI CAD STUDIO

Componenta practică a disertației „Utilizarea Inteligenței Artificiale Generative pentru Generarea de Modele 3D
în Educația Inginerească”. Aplicație CAD în browser, gratuită, fără cont și fără API plătit.

## Scop
Text-to-CAD și Image-to-CAD care produc solide CAD reale (B-rep, export STEP), editabile parametric,
cu validare geometrică și incertitudinile semnalate explicit.

## Arhitectură activă
- `index.html` + `style-100.css` + `app-100.mjs`: interfața, vizualizarea Three.js, istoricul (`history-100.mjs`).
- `kernel-100.mjs` (Web Worker): Replicad + OpenCascade WASM; construiește, validează și exportă STEP, STL și OBJ.
- Image-to-CAD: `drawing-ui-100.mjs` → worker → `drawing-progressive-100.mjs` (trasare, scanner semantic RC6,
  rafinare) → `engineering-fit-100.mjs` (linii și arce) → `drawing-model-100.mjs` (plan CAD declarativ).
- Text-to-CAD: `spec-095.mjs` (parsare deterministă), `agent-097.mjs` și `ai-worker-097.mjs` (modele locale opționale),
  `ensemble-097.mjs` (selecția candidaților). Codul generat de AI nu este executat: doar planuri declarative validate.

## Constrângeri
Rulează în browser, cost zero, fără secrete în repository, biblioteci open-source, nimic declarat implementat dacă e simulat.
