# BUGS — defecte cunoscute

Severitate: Critical / High / Medium / Low. Stare: Deschis / Rezolvat (versiune).

| ID | Sev. | Stare | Problemă |
|---|---|---|---|
| BUG-001 | High | Rezolvat (RC7) | Proiectul salvat putea depăși 1 MB și nu mai putea fi redeschis |
| BUG-002 | High | Rezolvat (RC7) | Istoricul creștea nelimitat la editarea live |
| BUG-003 | High | Deschis | Arcele nu sunt racordate tangent la drepte (colțuri mici la tranziții) |
| BUG-004 | Medium | Deschis | Maximum 124 de puncte per contur în planul de desen |
| BUG-005 | Medium | Rezolvat (RC7) | Motorul CAD nu repornea după timeout sau crash |
| BUG-006 | Medium | Rezolvat (RC7) | Versiunea era scrisă de mână în ~6 locuri |
| BUG-007 | Medium | Deschis | Scannerul RC6 rulează doar pe imagini nemicșorate (≤ ~1 MP) |
| BUG-008 | Low | Deschis | Module duplicate încărcate simultan (`profile-primitives-0911` și `-0912`, `curve-fit-0910` și `-0912`) |
| BUG-009 | Low | Deschis | Mesh-ul de vizualizare folosește toleranța unghiulară 0,15 rad: arcele par fațetate pe ecran (STEP este exact) |
| BUG-010 | Low | Rezolvat (RC7) | `Undo` era configurat de două ori în `controls()`; README avea titlul „v0.8.0” |
| BUG-011 | High | Rezolvat (RC6, PR #21) | Testul scannerului RC6 eșua; a scos la iveală puncte rămase la intersecțiile liniilor subțiri |

## BUG-011 — testul RC6 eșuat
- **Cauza:** testul verifica pixelul (110,92), aflat la 1 px în afara inelului gros al cercului, exact unde axa
  subțire îl atinge. Deschiderea morfologică cu rază 1 păstrează corect acel ciot de joncțiune: problema era poziția de măsurare.
- **Defect real găsit apoi:** elementul structurant cu rază 1 are forma „+”; două linii de 1 px care se
  intersectează îl conțin, deci intersecțiile (de ex. axele în centrul găurilor) supraviețuiau ca puncte izolate.
- **Corecție:** componentele 8-conexe izolate sub 3·(2r+1)² px sunt eliminate (`semantic-scanner-100.mjs`).
- **Teste:** comparare cu fixture-ul fără adnotări (≥90% adnotări eliminate: 92,3%; ≥98% contur păstrat: 99,9%),
  test pentru reziduuri și contra-test pentru o gaură mică reală.

## BUG-001 / BUG-002 — istoric și salvare
- **Cauza:** fiecare reconstrucție live (pauză > 450 ms la tastare) adăuga o copie completă a piesei în
  istoric, fără limită; Save scria JSON indentat (un număr pe linie); Open refuza fișierele > 1 MB.
- **Măsurat:** desenul de test cu 12 goluri ocupă 19,6 KB per revizie în formatul vechi, deci ~51 de revizii depășeau 1 MB.
- **Corecție (`history-100.mjs`):** maximum 100 de revizii; o rafală de editări live (sub 4 s între ele) devine o singură
  revizie, iar Undo revine la starea dinaintea rafalei; JSON compact; limita de deschidere a crescut la 8 MB;
  dacă proiectul tot depășește limita, se omit cele mai vechi revizii, iar revizia curentă se păstrează mereu.
- **Teste:** 6 teste RC7 în `test.mjs`.

## BUG-005 — repornirea motorului CAD
- **Cauza:** la timeout (120 s) sau crash, workerul era oprit și lăsat `null`, deci orice construcție ulterioară eșua.
- **Corecție:** `restartWorker()` în `app-100.mjs` (maximum 3 reporniri per pagină); mesh-ul afișat rămâne, iar exportul cere o reconstrucție.
- **Test:** `smoke.mjs` simulează un crash și verifică o reconstrucție reușită fără reîncărcare.
