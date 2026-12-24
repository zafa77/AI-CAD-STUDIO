# AGENTS.md — reguli obligatorii pentru orice agent AI care modifică AI CAD STUDIO

## Înainte de orice modificare
1. Citește HANDOFF.md (ultimul stadiu verificat), BUGS.md, DECISIONS.md și CHANGELOG.md.
2. Verifică `main`, ramurile active și PR-urile deschise; nu suprascrie munca altui agent.
3. Lucrează pe o ramură dedicată (`v100-rcN-<subiect>`), niciodată direct pe `main`. Fără force push.

## Ce cod este activ
Aplicația încarcă doar `index.html` → `app-100.mjs` și graful lui de importuri. Cele ~180 de fișiere
`*-0xx.mjs` sunt în mare parte istorice. Înainte să modifici un fișier, verifică că este importat:
```
app-100.mjs → kernel-100.mjs (worker CAD), drawing-ui-100.mjs → drawing-worker-100.mjs →
drawing-progressive-100.mjs → annotation-filter-100.mjs (cote/culori, RC19; fixture: dim-fixture-100.mjs), semantic-scanner-100.mjs, drawing-geometry-100.mjs,
engineering-fit-100.mjs, drawing-model-100.mjs, drawing-vector-100.mjs, history-100.mjs, version-100.mjs,
scan-ui-100.mjs → scan-mesh-100.mjs (Scan to print), photo-scan-ui-100.mjs → photo-scan-100.mjs (Photo scan), quick-scan-ui-100.mjs → quick-scan-100.mjs (Quick scan, 2 poze), isometric-ui-100.mjs → isometric-100.mjs (desen izometric → plan CAD, RC20), photogrammetry-ui-100.mjs → capture-guide-ui-100.mjs → capture-guide-100.mjs (captură ghidată), photogrammetry-worker-100.mjs → photogrammetry-100.mjs → sfm-100.mjs, mvs-100.mjs (Fotogrammetrie; fixture de test: pg-fixture-100.mjs; mod rotire obiect RC21/RC22: staticMask, stabilize, turntableFrame, deskSilhouettes; fila Scan 3D arată doar acest mod, restul cu ?allscans) ...
```
Atenție: `test.mjs` testează și unele module istorice (ex. `drawing-model-0913`, `placement-091`, `delete-094`).

Strength check (RC40): `app-100.mjs` → `stress-ui-100.mjs` (alegerea fețelor, culori, legendă) → `fea-worker-100.mjs` → `fea-100.mjs` (voxelizare, element hexaedric cu moduri incompatibile, gradient conjugat, von Mises; teste față de FL/EA, Timoshenko și Mc/I în `test.mjs`). Este o estimare elastică liniară; nu o prezenta drept analiză certificată.

Strengthen (RC41): `stress-ui-100.mjs` → `topo-worker-100.mjs` → `topo-100.mjs` (`optimizeShape`: SIMP pe voxeli cu multigrid; `voxelMesh`: rețea închisă din voxeli) → `fea-100.mjs` (`feaModel`, `feaStresses`). Este o sugestie de formă (rigiditate), rezultatul e o rețea STL, nu un solid CAD.

Text → CAD (RC28/RC30): `app-100.mjs` → `spec-095.mjs` (`parseLocal`) → `profiles-095.mjs`, `industrial-100.mjs` (piese standard și compunere de operații din text, inclusiv sertarul din RC42), `concept-100.mjs` (modele conceptuale din forme simple: robot, braț robotic, gripper, figurină, mașină etc.), apoi parserul de piese. Tabul Scan 3D e ascuns implicit (`?scan` / `?allscans`).

Biblioteca de obiecte (RC43): `spec-095.mjs` → `objects-100.mjs` (potrivirea numelui, mărimi, numere) → `objects-home-100.mjs`, `objects-kitchen-100.mjs`, `objects-vehicles-100.mjs`, `objects-misc-100.mjs`, `objects-more-100.mjs` (intrări) → `parts-100.mjs` (limbajul de piese → pași CAD). Obiect nou = o intrare nouă, cu `id` unic; formatul este descris în antetele `objects-100.mjs` și `parts-100.mjs`. `plan-100.mjs`: cererea pentru AI, citirea și verificarea răspunsului, cardul „I don't have … yet” din `app-100.mjs`. Biblioteca este bazată pe reguli, nu o numi AI.

Laborator studenți (RC44): `app-100.mjs` (`labStage`, `openLab`) → `hunt-ui-100.mjs` (ecrane) → `hunt-text-100.mjs` (texte RO/EN), `hunt-cases-100.mjs` (piese și adevărul lor), `hunt-100.mjs` (sesiuni, notare, raport). `inspect-ui-100.mjs` (Measure / Section) se creează o singură dată, la pornire. Verificări: `hunt-check-100.mjs` (cu `hunt-solid-100.mjs`), `hunt-smoke-100.mjs`, `hunt-answers-100.mjs`. O piesă cu `origin:'ai'` trebuie să rămână identică cu răspunsul din `hunt-ai-raw-100.json`; o greșeală scrisă de noi este `authored`. După schimbarea pieselor din teste se schimbă și `CASE_SET`. RC45: `hunt-reasons-100.mjs` are cele trei motive ale fiecărei piese (unul adevărat pentru fiecare greșeală, toate false la piesele corecte); un motiv fals trebuie să contrazică o cerință pe care `hunt-check-100.mjs` o măsoară ca respectată. Parcursul test → exersare → test este în `pathNext`.

„Fă o piesă și încearc-o” (RC46): `app-100.mjs` (`openTry`, aceeași scenă `labStage` și același panou ca laboratorul) → `try-ui-100.mjs` (ecran) → `try-parts-100.mjs` (piese, citirea textului, prindere, sarcină, verdict, formulă), `try-text-100.mjs` (texte RO/EN), `stress-view-100.mjs` (culori și deplasări, comun cu `stress-ui-100.mjs`), `fea-worker-100.mjs`. Verificare în browser: `try-smoke-100.mjs`. Un voxel nu are voie să fie mai mare decât `fine` (cel mai subțire perete al piesei).

Ghicirea greutății (RC47): `try-ui-100.mjs` (`startGame`, `piece`, `endPage`) → `predict-100.mjs` (cele 8 cereri, piesele scrise de noi, seria de 6, rezumat, CSV), `predict-ui-100.mjs` (strângerea răspunsurilor de la alte AI-uri), `try-ai-raw-100.json` (răspunsuri păstrate neschimbate). Textul cererilor nu se mai schimbă: a fost trimis unui AI, iar toate AI-urile trebuie să primească același text. Un AI nou = încă un obiect în `try-ai-raw-100.json`, cu `series:'light'`; atunci se actualizează și suma de control din `test.mjs`. `node try-smoke-100.mjs game` rulează doar jocul.

Pornirea calculelor (RC48): `solver-100.mjs` (`startSolver`), folosit de `try-ui-100.mjs` și `stress-ui-100.mjs`; nu porni `fea-worker-100.mjs` sau `topo-worker-100.mjs` direct cu `new Worker`. Test în browser: `node try-smoke-100.mjs blocked`.

## Versiunea
Se schimbă DOAR în `version-100.mjs` (RELEASE, LABEL), plus `package.json` și eticheta din `index.html`.
Testul „one release identifier everywhere” pică dacă cele trei nu concordă sau dacă reapare o versiune
scrisă de mână în `app-100.mjs`, `kernel-100.mjs` sau `smoke.mjs`.

## Testare obligatorie înainte de PR
```
node test.mjs
npm install --ignore-scripts --no-audit --no-fund
node node_modules/playwright/cli.js install chromium   # pe Windows, dacă `npx` eșuează din cauza caracterelor din cale
node smoke.mjs
```
Nu elimina și nu slăbi un test pentru a obține PASS. Dacă un test pică, stabilește dacă problema este în
algoritm, în fixture sau în poziția de măsurare și documentează cauza în BUGS.md.

## Onestitate
- Nu declara implementat ceva simulat; nu numi „antrenare” calibrarea de reguli.
- „Commit creat”, „PR deschis”, „PR integrat” și „publicat pe GitHub Pages” sunt stadii diferite.
- Un solid valid topologic nu înseamnă că este piesa din desen.
- Fără chei API sau secrete în repository. Costul utilizării normale trebuie să rămână zero.
