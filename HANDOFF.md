# HANDOFF — ultimul stadiu verificat

Actualizat: 2026-12-03.

## Publicat
- `main` = RC6 (merge PR #20, commit `473481d`), publicat pe GitHub Pages și verificat într-un browser real:
  https://zafa77.github.io/AI-CAD-STUDIO/ afișa „1.0.0 RC6”, motorul CAD `1.0.0-rc.6`, fără erori în pagină.

## În lucru
- RC7 (ramura `v100-rc7-stability`): istoric limitat și comasarea editărilor live, salvare compactă care
  rămâne mereu redeschisă, repornirea automată a motorului CAD, versiune într-un singur loc.
  Vezi CHANGELOG.md pentru starea PR-ului și a publicării.

## Pașii următori (prioritate)
1. Racordări tangente între arce și drepte în `engineering-fit-100.mjs` (BUG-003).
2. Limita de 124 de puncte per contur (BUG-004): evaluare dacă se poate ridica fără pierderi de performanță.
3. Scannerul RC6 pe imagini micșorate (BUG-007).
4. Benchmark reproductibil cu desenul original `2D-Drawing.webp` (lipsește din repository; trebuie primit de la autor).
5. Asocierea cotelor OCR cu geometria; detectarea tipurilor de linii (axe întrerupte, cote, săgeți).
