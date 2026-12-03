# HANDOFF — ultimul stadiu verificat

Actualizat: 2026-12-03.

## Publicat
- `main` = RC7 (merge PR #22, commit `81f1044`), audit CI trecut, publicat pe GitHub Pages.
- Verificat pe site-ul live într-un Chromium real: antet „1.0.0 RC7”, motor `CAD 1.0.0-rc.7`, rafală de editări live
  (modul 2 → 2,5 → 3) anulată cu un singur Undo înapoi la 2, fără erori în pagină.
- Istoric: RC6 publicat prin PR #20 (+ fixul de test din PR #21).

## RC8 publicat (PR #24). RC9 (ramura `v100-rc9-tangent`): racordări tangente, vezi CHANGELOG.

## Detalii RC8
Contururi interioare tăiate de cote, fante de cotă, goluri false în fundul buzunarului. Vezi BUGS.md (BUG-012…014) și CHANGELOG.md.

## Pașii următori (prioritate)
1. BUG-016: arce turtite pe laturi cu racordări mici; reconstruire automată la schimbarea modului conturului interior (cerere a autorului).
2. Limita de 124 de puncte per contur (BUG-004): evaluare dacă se poate ridica fără pierderi de performanță.
3. Scannerul RC6 pe imagini micșorate (BUG-007).
4. Benchmark reproductibil cu desenul original `2D-Drawing.webp` (lipsește din repository; trebuie primit de la autor).
5. Asocierea cotelor OCR cu geometria; detectarea tipurilor de linii (axe întrerupte, cote, săgeți).
