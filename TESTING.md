# TESTING — metodologie și rezultate

## Comenzi
- `node test.mjs` — teste unitare (geometrie, trasare, scanner, istoric, versiune). Ies cu cod 1 la orice eșec.
- `node smoke.mjs` — audit în Chromium real: construcții CAD, editare live, plasare, Undo/Redo, salvare și redeschidere,
  exporturi STEP/OBJ/STL, Image-to-CAD, recuperarea după crashul workerului.
- CI: `.github/workflows/audit.yml` rulează ambele la fiecare PR.

## Rezultate
| Data | Ramură | test.mjs | smoke.mjs |
|---|---|---|---|
| 2026-12-03 | RC6 original (`372f5eb`) | 220/221 (testul de grosime eșua) | — |
| 2026-12-03 | RC6 + PR #21 | 223/223 | trecut (local și CI) |
| 2026-12-03 | RC7 `v100-rc7-stability` (PR #22) | 231/231 | trecut local și în CI, inclusiv recuperarea workerului |

| 2026-12-03 | RC8 `v100-rc8-drawing` (Node 26.14) | 240/240 | trecut local |

## Benchmark local cu desenul autorului
Nu este în repository (drepturi neconfirmate). Pentru reproducere locală: decodare cu Chromium (canvas, ca în aplicație), apoi `progressiveTrace` din `drawing-progressive-100.mjs`. RC7: 4 goluri, 0 contururi interioare, fantă în triunghi. RC8: 4 goluri, 1 contur interior, fără fantă.

## Limite ale testării
- Testele Image-to-CAD folosesc fixture-uri procedurale; desenul industrial original nu e încă în repository.
- Un STEP care conține `ISO-10303-21` nu este reimportat independent (de făcut: reimport cu OpenCascade).
- Nu există încă un benchmark de memorie sau de performanță pe mai multe browsere.
