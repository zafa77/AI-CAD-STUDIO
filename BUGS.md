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
| BUG-012 | High | Rezolvat (RC8) | Conturul interior lipsea când axele și cotele îl împart în mai multe zone albe |
| BUG-013 | High | Rezolvat (RC8) | Linia de cotă care atinge un gol lăsa o fantă (fisură în 3D) |
| BUG-014 | High | Rezolvat (RC8) | Zonele din interiorul conturului interior erau raportate drept goluri false |
| BUG-003 | High | Parțial rezolvat (RC9) | Racordări tangente: 17 → 4 colțuri pe desenul autorului |
| BUG-016 | Medium | Deschis | La toleranța curentă, o latură dreaptă cu racordări mici (r ≈ 12 px) poate fi încă aproximată de un arc turtit sau de teșituri; creșterea ponderii erorii a dublat segmentele (14 → 57) și a fost respinsă |
| BUG-017 | Medium | Deschis | Desen tip planșă: liniile ajutătoare de cotă care ating conturul piesei închid regiuni false (ex. dreptunghiul cotei 60) care se unesc cu profilul exterior. Chenarul și cartușul sunt eliminate din RC11; pentru cote lipite, decupați imaginea sau ștergeți cotele |
| BUG-015 | Low | Deschis | Mici pinteni la colțurile racordate atinse de linii de cotă (ex. R7) |
| BUG-018 | Medium | Rezolvat (RC36) | Repetarea circulară cu peste 12 copii dubla o parte din copii (roți de lanț, roți dințate mari) |
| BUG-020 | Medium | Ocolit (RC39) | O extrudare doar îngustată (fără răsucire) cu un profil în evolventă dădea un solid stricat în OpenCascade: tăierea scotea mai mult material decât unealta (pinionul conic ieșea fără dinți); motorul adaugă o răsucire de 0,01° |
| BUG-021 | Medium | Ameliorat (RC41, multigrid în optimizare; Strength check încă pe bloc-Jacobi) | Strength check: piesele lungi și subțiri (de ex. 300×5×5 mm) converg lent cu precondiționarea pe blocuri (≈5600 iterații, 30–40 s); ar trebui multigrid |
| BUG-022 | Low | Deschis | Strength check: alegerea feței urmărește unghiul dintre triunghiuri vecine, deci poate trece peste o racordare tangentă pe fața următoare |
| BUG-023 | Low | Deschis | Strengthen: netezirea Taubin a rețelei finale subțiază barele de un voxel; volumul STL poate fi cu câteva procente sub volumul voxelilor păstrați (afișat în rezultat) |
| BUG-024 | High | Rezolvat (RC42) | „vreau un sertar de 2000mm lugime si 1000mm latime” nu construia nimic: „sertar” nu era o piesă cunoscută, iar validatorul refuza orice latură peste 1000 mm |
| BUG-019 | Medium | Ocolit (RC36) | OpenCascade nu taie uneori filetul interior la anumite lungimi (ex. M8 × 10); motorul reîncearcă mai scurt, altfel lasă gaura de burghiu și o spune |
| BUG-011 | High | Rezolvat (RC6, PR #21) | Testul scannerului RC6 eșua; a scos la iveală puncte rămase la intersecțiile liniilor subțiri |
| BUG-012 | Medium | Rezolvat (RC37) | „arbore cu canal de pană și filet” dădea eroare de program (expresie regulată fără flag g în matchAll); acum aplicația cere treptele |
| BUG-013 | Medium | Rezolvat (RC37) | Tăierile cu unelte suprapuse într-un singur pas (crucea șurubelniței PH, piramida, racordul rapid) dădeau „Cut did not remove material” sau „memory access out of bounds” în OpenCascade; acum se taie pe rând |
| BUG-028 | High | Rezolvat (RC48) | „Nu a mers: worker”: calculul nu pornea când browserul nu putea încărca fișierul worker |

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

## BUG-012 / 013 / 014 — desenul de test al autorului (623 × 465, „What is a CAD 2D Drawing”)
Imaginea a fost primită de la autor; provine de pe un site public, deci NU este inclusă în repository (drepturi neconfirmate). Rezultatele sunt măsurate local și reproduse procedural în `nested-annotated-fixture-100.mjs`.
- **Cauza BUG-012:** `nestedProfiles` căuta conturul interior ca o singură zonă albă care conține goluri. Axa verticală și cotele „18” împart interiorul în mai multe zone, deci nicio zonă nu are forma conturului. La pragurile ≥ 200, aceeași zonă era chiar clasificată ca gol.
- **Corecție:** `bandNested` din `drawing-geometry-100.mjs`. Zonele care ating conturul exterior sunt banda; restul, unite peste liniile subțiri și cu golurile interne umplute, formează conturul interior; zonele care ating conturul interior sunt fundul buzunarului, deci nu goluri (BUG-014). Calculul se face doar în dreptunghiul zonelor candidate.
- **Cauza BUG-013:** linia „R10” atinge vârful triunghiului; conturul golului ocolea linia, lăsând o adâncitură de 2 px lățime și 6 px adâncime (puncte 302,194 → 301,200 → 303,200 → 304,195), construită ca o fisură de material.
- **Corecție:** `removeNecks` elimină excursiile cu deschidere sub grosimea liniei (max(2,6 px, latura/350)) și adâncime ≥ 2 × deschiderea.
- **Înainte (RC7) → după (RC8), pe desenul autorului:** contururi interioare 0 → 1 (81 de puncte, urmează linia desenului); golul triunghiular 71 → 64 de puncte, fără fantă; goluri 4 → 4; timp de trasare (Node 26) 2,87 s → 3,15 s.
- **Fixture procedural:** RC7 raporta 8 goluri (zonele fundului de buzunar); RC8 raportează 1 gol (triunghiul, arie −9% față de adevăr, din grosimea liniei) și 1 contur interior (arie −3%).
- **Limită:** adâncimea și tipul (buzunar / treaptă / străpuns) nu se deduc dintr-o singură vedere; conturul este propus ca „Reference only”, iar utilizatorul alege.

## BUG-025 — obiecte necunoscute și potriviri greșite (RC43)
- **Simptom:** un obiect fără regulă („dulap”, „bicicletă”) afișa doar „Generation failed … WebGPU unavailable”, iar piesa veche rămânea pe ecran. „comodă cu 3 sertare” construia un singur sertar (regresie RC42), „oală cu capac” un capac de țeavă, „organizator birou” o masă.
- **Cauza:** cuvintele-cheie erau căutate oriunde în text, iar pentru restul exista doar AI-ul local.
- **Corecție:** `objects-100.mjs` alege după numele de la începutul cererii (câștigă numele cel mai lung), înaintea pieselor industriale, cu excepții (`not`) pentru piesele tehnice; cardul pentru obiecte necunoscute.
- **Teste schimbate:** „new unsupported object never edits old” folosea „avion”, care acum există în bibliotecă; regula se verifică cu „gramofon”, iar un test nou verifică faptul că „avion” este un model nou, nu o editare a conului.
- **Rămas deschis:** „capac cu 4 găuri diametru 80” iese fără găuri; „clopot de ambreiaj” dă un disc de ambreiaj; „scaun și masă” construiește doar scaunul (nota o spune).

## BUG-026 — găsite de verificatori în laboratorul RC44, înainte de publicare
- **Laboratorul se bloca la „Trimite” cu o muchie încă selectată în Measure:** marcajele se desenau pe un corp deja șters. Selecțiile se golesc înainte de schimbarea piesei.
- **Greșeală găsită, dar trecută la alt tip:** la piesele cu două greșeli, profilul o număra la tipul principal. Acum se reține greșeala potrivită (`matched_type`), iar piesele din teste au o singură greșeală.
- **Zone de clic prea mari sau prea mici:** acum urmează locul real al greșelii.
- **Measure și Section erau ascunse în afara laboratorului** de o regulă din `style-100.css`; găsit de pasul nou din `smoke.mjs`. Regula a fost scoasă, iar mesajul „not built” stă acum sub butoane.
- **Deschis:** „tube 40 mm outer 30 mm inner 60 long” se construiește cu diametrul exterior de 50 mm (parserul de text, mai vechi decât RC44).

## BUG-027 — verificarea planurilor AI dădea alarme false
- **Simptom:** pe cele 24 de răspunsuri AI păstrate în `hunt-ai-raw-100.json`, `checkPlan` reclama 13 din cele 18 piese corecte. La 5 din cele 6 piese greșite reclama altceva decât greșeala reală.
- **Cauza:** primele mărimi din cerere erau luate drept gabarit, deși descriau o parte („base 60 x 60 x 6” cu aripioare, „a 4 x 2 mm keyway”); două jumătăți cerute cu un spațiu de 2 mm erau socotite „în aer”.
- **Corecție:** trei mărimi scrise împreună pot fi ale unei părți; într-o cerere detaliată se reclamă doar un plan în care nicio mărime nu se regăsește sau a cărui scară este mult diferită; un spațiu cerut este permis până la 3 mm. Cererile scurte („gramofon 900x900x900”) se verifică la fel de strict ca înainte.
- **Măsurat după corecție:** 0 alarme false din 18; 0 din 74 pe cerințele laboratorului, care nu au fost folosite la scrierea regulii inițiale (două piese au dus la o ajustare). Aceleași 24 de planuri mărite de 10 ori: toate 24 reclamate; mărite de 2 ori: 11; micșorate la jumătate: 14.
- **Deschis:** nu recunoaște greșelile reale de proiectare (gaură acoperită, joc greșit, perete subțire). Lipsa unei reclamații nu înseamnă că piesa este corectă.

## BUG-028 — „Nu a mers: worker” la „Încearcă”
- **Simptom:** raportat de autor pe site (RC47, „raft de perete 400x200 care ține 20 kg”). Piesa apare, calculul nu pornește.
- **Cauza:** evenimentul de eroare al worker-ului nu avea mesaj, ceea ce înseamnă că fișierul `fea-worker-100.mjs` (sau modulul lui) nu s-a încărcat. Aplicația se oprea la prima încercare. De ce nu s-a încărcat pe acel calculator nu se știe; într-un browser curat aceeași cerere mergea.
- **Corecție:** `solver-100.mjs`: a doua încercare cu altă adresă, apoi calculul în pagină. Efectul a fost reprodus prin blocarea fișierului în `try-smoke-100.mjs`.
- **Deschis:** la Strengthen și la detaliul „Fine” nu există calcul în pagină (ar îngheța prea mult), doar a doua încercare și un mesaj clar.
