# CHANGELOG

## 1.0.0 RC48 — „Încearcă” merge și când browserul nu poate încărca fișierul de calcul
- Raportat de autor: „raft de perete 400x200 care ține 20 kg” → „Nu a mers: worker” (BUG-028). Pe site, într-un browser curat, aceeași cerere mergea: calculul nu greșea, ci fișierul lui nu se încărca.
- Acum fișierul se cere încă o dată, cu altă adresă; dacă nici atunci nu se încarcă, calculul rulează direct în pagină (`solver-100.mjs`). Rezultatul este același, dar pagina poate îngheța câteva secunde. La fel în Strength check, la detaliul „Fast” și „Normal”; la „Fine” și la Strengthen se face doar a doua încercare, apoi apare un mesaj care spune ce să verifici.
- Verificat în browser cu fișierul blocat o dată și mereu: aceeași tensiune ca în mod normal. O greșeală reală de calcul se arată ca înainte și nu se repetă.
- Limită: de ce nu s-a încărcat fișierul la autor nu se știe (rețea, extensie sau antivirus); nu am putut reproduce cauza, doar efectul.

## 1.0.0 RC47 — „Ghicește: câte kg ține?” și cererile pentru studiu
- În „Make & try” studentul spune înainte de calcul câte kg crede că ține piesa. În jocul de 6 piese (4 făcute de un AI, 2 scrise de noi) spune și cât de sigur este; apoi vede calculul, de câte ori a greșit, de ce, și de la cine este piesa. Pentru o piesă proprie estimarea este opțională.
- La final: de câte ori a crezut prea mult sau prea puțin, primele 3 piese față de ultimele 3, la câte piese a avut încredere degeaba. Rezultatele rămân în browser și se descarcă drept CSV.
- 8 cereri fixe pentru orice AI (`predict-100.mjs`), cu greutate, distanță și masă maximă. Limitele de masă au fost stabilite înainte de a vedea răspunsurile, dintr-un calcul cu o bară simplă. Un test pică dacă textul cererilor sau răspunsurile păstrate se schimbă.
- 16 răspunsuri reale ale unui model Claude, păstrate neschimbate în `try-ai-raw-100.json`: 8 fără limită de masă, 8 cu limită. În joc intră doar cele cu limită.
- Ce a ieșit: toate cele 16 piese țin greutatea cerută în calcul (fără limită de masă de cel puțin 30 de ori mai mult, cu limită de aproximativ 4,5 până la 29 de ori). O piesă din cele 8 cu limită nu respectă masa: suportul de bicicletă are 249 g, cerința era 230 g, iar AI-ul scrisese „circa 220 g”.
- „Pentru studiu: strânge piese de la alte AI-uri”: copiezi cererea, lipești răspunsul, aplicația spune dacă se poate citi și descarcă un fișier. Fișierul se adaugă de mână în proiect; nu se trimite nimic nicăieri.
- Limite: un singur AI până acum, câte un răspuns la fiecare cerere, obținut prin Claude Code, nu din chat; toate piesele care cedează sunt scrise de noi. Greutatea calculată depinde de finețea grilei (până la ~20 % pe aceste piese) și nu verifică peretele, șuruburile sau straturile printate. „Aproape” înseamnă de cel mult 1,5 ori, prag ales de noi. Șase piese nu sunt o notă.

## 1.0.0 RC46 — „Fă o piesă și încearc-o”
- Buton nou, „Make & try”: scrii ce vrei („cârlig de perete care ține 5 kg”), vezi piesa, apeși „Încearcă”. Piesa se îndoaie pe ecran și se colorează; roșu înseamnă limita materialului. Totul în browser, fără cont și fără AI online.
- Patru piese cu mărimi reglabile: cârlig, raft, consolă, suport de ghiveci (`try-parts-100.mjs`). Prinderea de perete și locul greutății se aleg singure. Prima variantă are mărimi obișnuite și nu este calculată pentru greutatea cerută: asta află studentul.
- După încercare: rezultat (nu ține / la limită / se îndoaie prea mult / ține), explicația cu cifre, greutatea la care ar ceda, formula din manual (σ = M/W) lângă rezultatul aplicației. „Repar-o”: grosime, lungime, nervură, material; apoi înainte și acum, alăturate.
- Pentru alte obiecte: cererea se copiază într-un chat AI gratuit și răspunsul se lipește înapoi; piesa se încearcă la fel, iar cererea de reparare conține cifrele găsite.
- Calcul: locurile de prindere și de sarcină pot fi date ca zone, iar grila de voxeli se aliniază la fața brațului, ca plăcile subțiri să nu-și schimbe grosimea. Deplasarea se poate citi în orice punct (`stress-view-100.mjs`, comun cu Strength check).
- Verificat față de formulă pe cele patru piese, fără nervură: diferență sub 5 % în browser la valorile inițiale, cu excepția raftului (8 %); la alte mărimi măsurate, până la ~20 %.
- Limite: estimare liniar-elastică; nu verifică șuruburile, peretele sau lipirea dintre straturile printate; pragurile (rezervă de 2 ori, săgeată 1/50) sunt alese de noi; la capătul nervurii tensiunea depinde de finețea grilei; piesele sunt făcute cu reguli, nu de un AI; răspunsul AI din teste este scris de mână.

## 1.0.0 RC45 — Laborator mai simplu, cu „De ce este greșit?”
- Fiecare piesă are patru pași, afișați pe rând: citești cerința, spui „Corectă” sau „Greșită”, apeși pe locul greșelii, alegi motivul din trei variante scurte (`hunt-reasons-100.mjs`, română și engleză). Tipul greșelii nu se mai alege: rezultă din locul marcat. Explicația cu cuvintele proprii este opțională, iar siguranța are trei trepte.
- Motivele apar abia după ce locul este marcat, ca să nu dea greșeala de gol. Dacă studentul schimbă apoi locul sau răspunsul, raportul arată asta (`revised`). Piesele corecte au și ele trei motive, toate false.
- Un singur buton „Începe”: primul test, exersare, al doilea test (cealaltă formă), cu pauză și reluare după reîncărcarea paginii. La final cele două teste apar unul lângă altul. Părțile separate sunt sub „Pentru profesor”.
- O greșeală este „găsită” când răspunsul și locul sunt corecte și „înțeleasă” când și motivul este corect. Raportul are coloane noi: `path`, `step`, `answer_why`, `why_right`, `revised`, `sure`. Rezultatele RC44 rămân citibile, dar „găsită” cerea acolo și tipul: nu se amestecă în același studiu (`case_set`).
- Verificarea automată a planurilor AI (`checkPlan`) nu mai dă alarme false pe cele 24 de răspunsuri AI păstrate: înainte 13 din 18 piese corecte, acum 0 (BUG-027).
- Limite: `checkPlan` nu găsește niciuna dintre cele 6 greșeli reale din acele răspunsuri; prinde doar mărimi și scări mult greșite, părți care plutesc și tăieturi care nu ating piesa. Trei variante pot fi și ghicite (o treime din cazuri).

## 1.0.0 RC44 — Laborator pentru studenți: „Prinde greșeala”, plus Măsoară și Secțiune
- „Student lab” este acum un exercițiu real: studentul primește o cerință și o piesă 3D, decide dacă piesa o respectă, alege tipul greșelii (dimensiune, element lipsă, prea aproape de margine, perete prea subțire, nu se potrivește), marchează locul pe model, explică și spune cât de sigur este. Română și engleză.
- 22 de piese: Test A (7), Test B (7), exersare (8). La fiecare greșeală se poate vedea varianta corectă, cu valoarea cerută și cea reală. Cotele, istoricul și notele sunt ascunse în laborator.
- 8 piese au exact geometria returnată de modele AI la cererea platformei (24 de răspunsuri strânse pe 2026-12-23, păstrate neschimbate în `hunt-ai-raw-100.json`; 18 corecte, 6 greșite). Restul sunt scrise de autori și sunt etichetate așa după răspuns.
- Exersare: răspuns imediat, iar piesele următoare favorizează tipurile de greșeli ratate. Teste: niciun răspuns până la final. O greșeală este „găsită” doar dacă verdictul, tipul și locul sunt corecte; explicația se salvează, dar nu se notează automat.
- Rezultat: profil pe tipuri de greșeli, alarme false, siguranță față de corectitudine, timp; raport CSV și JSON cu un cod anonim. Datele rămân în browser și se pot șterge.
- Unelte noi pentru orice piesă: „Measure” (distanțe, grosimi, diametre, axe) și „Section” (tăietură pe X, Y sau Z cu fața hașurată). 53 de măsurători de control în limita de 0,05 mm.
- Verificare: `hunt-check-100.mjs` măsoară fiecare piesă din programul CAD (348 de verificări) și arată că exact greșelile listate încalcă cerința.
- Limite: dificultatea testelor A și B nu a fost calibrată pe studenți; fiecare test are câte o piesă pentru fiecare tip de greșeală și o singură greșeală reală de la AI; telefonul a fost verificat doar emulat.

## 1.0.0 RC43 — Biblioteca de obiecte și cardul pentru obiecte necunoscute
- Cerința autorului: „vreau ca el să știe când eu îi zic”. Din 99 de obiecte obișnuite încercate pe RC42, erau recunoscute 20.
- Bibliotecă nouă de 552 de obiecte (mobilă, bucătărie, baie, birou, vehicule, jucării, clădiri, unelte, instrumente, animale etc.), cu nume în română și engleză. Mărimile și numerele se citesc din text („dulap 1800x600x2000 cu 3 uși și 5 polițe”); ce lipsește ia valori uzuale, spuse în notă. Fiecare parte este o componentă selectabilă.
- Limbajul de piese (`parts-100.mjs`): obiectul este o listă scurtă de forme (cutie, cilindru, con, sferă, profil rotit, profil extrudat) cu poziție, rotire, oglindire și repetare, compilată în pași CAD validați.
- Mărimi în text: „AxBxC cm”, „A cm x B cm”, „120 cu 80”, „doi metri”, „metru și jumătate”, L= l= h=. Greșelile simple de scriere („dulp”) sunt înțelese, iar nota spune ce s-a citit.
- Obiect necunoscut: apare un card vizibil („I don't have “X” yet”) și o notă pe vederea 3D că modelul afișat este cel vechi. Trei căi: cererea gata de copiat într-un chat AI gratuit și câmp pentru răspuns („Build from answer”), AI-ul local (doar cu WebGPU, cu mărimea descărcării afișată, pornit numai la cerere) și cele mai apropiate modele din bibliotecă.
- Planurile AI pentru obiecte noi folosesc limbajul de piese; cititorul acceptă text în jurul planului, blocuri de cod, virgule în plus; `checkPlan` semnalează mărimi greșite și părți care plutesc și pregătește o cerere de corecție.
- Validator: până la 99 de pași (înainte 40) și buget de complexitate 240 pentru pașii obișnuiți; multiplicările (pattern) păstrează limita de 120.
- Verificare: 188 de cereri scrise de un agent înainte să vadă biblioteca — prima rulare 163 bune (87 %); după corecții toate 188 se construiesc. Al doilea set, mai greu (151 de cereri): 142 se construiesc, 9 dau cardul „necunoscut”.
- Limite: modelele sunt simplificate și bazate pe reguli, nu AI; clădirile și vehiculele mari sunt machete; maximum 3000 mm pe latură; „minge 3 m” durează ~18 s. AI-ul local nu a putut fi rulat în mediul de test (fără GPU), iar răspunsurile de chat din teste sunt scrise de mână, nu primite de la un serviciu real.

## 1.0.0 RC42 — Sertar din text și piese mari (până la 3 m)
- Piesă nouă din text: sertar („sertar”, „drawer”). Lățimea este fața, lungimea (sau adâncimea) este din față în spate, înălțimea implicită ~15 % din latura mică (100–250 mm).
  - Peste 300 mm: sertar de mobilă din panouri de 18 mm, fund de 8 mm, front aplicat de 18 mm care depășește cu 10 mm, mâner bară cu distanța standard între găuri (64–640 mm, cea mai mare până la 40 % din lățime).
  - Sub 300 mm: sertar printat cu pereți subțiri (1,5–4 mm).
  - „cu glisiere” adaugă o pereche de glisiere laterale (blocuri simplificate, nu mecanismul cu bile).
  - Componentele „Drawer box”, „Front panel”, „Handle” (și „Drawer slides”) se pot selecta separat; notele dau dimensiunile interioare și volumul în litri.
- Dimensiunile se citesc în ambele ordini („lățime 600” și „600 mm lățime”), cu greșeala „lugime” acceptată; ordinea primei cote decide pentru toată propoziția. Metrii se citesc ca milimetri („2 m” = 2000 mm).
- Motorul acceptă acum piese până la 3000 mm pe o latură (înainte 1000 mm) și poziții până la ±5000 mm, pentru mobilier.
- Cauza raportată de autor: „vreau un sertar de 2000mm lugime si 1000mm latime” nu făcea nimic, pentru că „sertar” nu era o piesă cunoscută (apărea doar mesajul „obiect nerecunoscut”), iar 2000 mm depășea oricum limita de 1000 mm.
- Limite: sertarul este un model de proiectare, fără îmbinări (cep, dibluri), canal pentru fund sau mecanismul real al glisierelor; la sertare foarte mari (peste 1,2 m) notele avertizează că trebuie un suport central.

## 1.0.0 RC41 — „Strengthen / lighten”: forma optimizată în browser
- Secțiune nouă „Strengthen / lighten” sub verificarea de rezistență: cu aceleași fețe (prindere și sarcină), același material și aceeași forță, platforma păstrează doar procentul ales de material (30–70 %) acolo unde trece sarcina. Piesa devine o formă organică, ca un os.
- Metoda: optimizare topologică SIMP (minimizarea complianței, adică maximizarea rigidității) pe voxeli, cu filtru de densitate și actualizare prin criteriile de optimalitate; 40 de iterații într-un Web Worker, fără server. Voxelii de pe fața de prindere și de pe fața de sarcină rămân mereu.
- Solverul are acum precondiționare multigrid geometrică pe 3 niveluri (cazul de test a scăzut de la 63 s la 17 s).
- Forma se vede cum evoluează pe ecran; originalul rămâne transparent în spate. La final: material păstrat/eliminat (procente și grame, din densitatea materialului), săgeata, tensiunea maximă și coeficientul de siguranță înainte și după, graficul rigidității pe iterații.
- Descărcare STL (rețea închisă, în coordonatele reale ale piesei); designul final este o singură bucată legată de prindere și de sarcină.
- Validare în `test.mjs`: la consola 120×10×40 mm cu 50 % material, forma optimizată se îndoaie cu 25 % mai puțin decât o grindă tăiată simplu la jumătate (raport 0,748, limita 0,85); volum exact 50 %; rigiditatea crește de ~5 ori pe parcursul iterațiilor; rețeaua STL este închisă și orientată spre exterior; masa este exactă.
- Materialele au densitate (g/cm³) pentru calculul masei.
- Limite: un singur caz de încărcare; tensiunea nu este o constrângere, deci tensiunea maximă poate crește după optimizare (aplicația o arată); rezoluția este cea a voxelilor (~1,3–1,7 mm la 15k); netezirea subțiază puțin barele foarte subțiri (volumul real al STL-ului este afișat); rezultatul este o rețea pentru printare 3D, nu un solid CAD editabil.

## 1.0.0 RC40 — Verificarea de rezistență (Strength check)
- Secțiune nouă „Strength check” în panoul din dreapta: alegi fața de care piesa e prinsă („Pick held face”), fața pe care apasă sarcina („Pick load face”), materialul (PLA, PETG, ABS, Nylon PA12, aluminiu 6061-T6, oțel S235, oțel C45), forța în N sau kg și direcția (în față, în jos −Z sau pe o axă).
- Calculul rulează în browser, într-un Web Worker, fără server și fără cost: piesa e împărțită în cubulețe (15k / 40k / 80k voxeli), se rezolvă un model elastic liniar cu elemente hexaedrice cu 8 noduri și moduri incompatibile (fără blocare la încovoiere), prin gradient conjugat cu precondiționare pe blocuri.
- Rezultat: piesa colorată de la albastru la roșu după tensiunea von Mises, tensiunea maximă, coeficientul de siguranță (limita de curgere / tensiunea maximă) cu verdict simplu („will likely fail” / „low margin” / „OK for this load”), săgeata maximă, numărul de voxeli și timpul de calcul.
- Validare automată față de formulele din manual (în `test.mjs`): bară trasă (săgeată −0,4 %, tensiune sub 0,01 %), grindă în consolă (săgeată −0,5 % față de Timoshenko), placă subțire (tensiunea la suprafață +0,7 % față de Mc/I), liniaritate, alegerea feței, piese neprinse refuzate.
- Refuzuri cinstite în loc de numere inventate: piesă neprinsă (sau prinsă doar pe o muchie), fără față de prindere sau de sarcină, „în față” pe o față curbă închisă (de exemplu tot cilindrul), mesh deschis (avertisment), perete prea subțire față de voxeli (avertisment), calcul neconvergent (avertisment).
- Pe telefon, la alegerea feței, vederea 3D vine în ecran și apare o indicație peste model.
- Limite: estimare elastică liniară pentru compararea variantelor, nu analiză certificată; fără contact, șuruburi, flambaj sau anizotropia straturilor printate; fețele curbe sunt aproximate în trepte; vârfurile de tensiune la marginea prinderii și a sarcinii depind de rețea; piesele lungi și subțiri pot dura 30–40 s.

## 1.0.0 RC39 — Dinți în evolventă și piese cu interior real
- Dinți în evolventă (unghi de presiune 20°) la toate roțile dințate generate din text: cu butuc, dublă, elicoidală, în V, interioară, reductor planetar, pompă cu roți dințate, roată melcată; până acum flancurile erau drepte.
- Pinionul conic are dinți în evolventă care se îngustează spre vârful conului (aproximarea Tredgold, pe conul spate).
- Reductorul planetar: cei 3 sateliți sunt rotiți astfel încât dinții lor intră în golurile soarelui și ale coroanei (angrenare reală, verificată numeric și pentru număr impar de dinți).
- Piulița cu bile are canal elicoidal interior pe 3 spire, bilele circuitului (de exemplu 44 de bile Ø3,1 la SFU1605), tub de retur și 2 racleți; pe șurub, bilele cad exact în canalul șurubului.
- Cilindrul pneumatic (ISO 15552): cilindru gol cu piston, 2 garnituri de piston, inel magnetic pentru senzori, piuliță de piston, tijă care trece prin capac, raclet de tijă, 4 filete de prindere M6–M10 la fiecare capăt.
- Cilindrul hidraulic: cămașă goală, cap de ghidare (gland) cu garnitură de tijă și raclet, piston cu 2 garnituri, tija scoasă parțial.
- Robinetul cu bilă: corp cu cameră sferică, bilă cu trecere integrală și fantă pentru tijă, 2 scaune din PTFE, tijă și manetă.
- Valva fluture: căptușeală de cauciuc cu buze pe fețe, disc lenticular cu butuc, flanșă superioară cu 4 găuri.
- Toate aceste piese interioare apar în lista „Components”: le selectezi și le vezi prin corpul devenit transparent.
- Operație CAD nouă `helixPattern[număr, rotire pe copie, urcare pe copie]`: copii de-a lungul unei elice (bilele din piulița cu bile).
- Motorul CAD: o extrudare doar îngustată, fără răsucire, dădea un solid stricat în OpenCascade pentru unele profile; acum primește o răsucire de 0,01°.
- Limite: profilul evolventei nu are subtăiere la sub 17 dinți; dinții roții melcate sunt înclinați drept, nu generați de freza-melc; garniturile sunt profile simple; robinetele și cilindrii nu au amortizare sau filet de țeavă.

## 1.0.0 RC38 — Componente selectabile și piese mai realiste
- Componente: la o piesă formată din mai multe părți (rulment, cilindru pneumatic, ghidaj liniar, menghină, robot, gripper…), panoul din dreapta arată lista „Components”. Un clic pe o componentă, în listă sau direct pe model, o colorează cu portocaliu, iar în panou rămân doar pașii din care e făcută; modificările lor schimbă doar acea parte. Pașii folosiți și de alte componente sunt marcați „shared”. „All parts” sau RESET revin la tot modelul; după Rebuild componenta rămâne selectată.
- Componentele au nume: părțile modelelor conceptuale (robot, braț robotic, gripper, animale…) se numesc „Torso”, „Arm (left)”, „Finger (right)” etc.; părțile fără nume primesc o descriere a formei („Cylinder Ø30 × 10”).
- Operație CAD nouă `twist[înălțime, unghi, scară sus]`: un profil extrudat care se rotește și/sau se îngustează.
- Piese mai realiste:
  - rulmenții 6xxx au căi de rulare, bile și colivie; capacele apar doar la „2Z” / „2RS”;
  - burghiul are 2 canale elicoidale reale (30°), freza deget are 2–6 canale elicoidale limitate la lungimea de tăiere;
  - roata dințată elicoidală și cea în V au dinți pe o elice reală, nu fante drepte înclinate;
  - elicea, ventilatorul și turbina au pale cu profil aerodinamic curbat, răsucite de la rădăcină la vârf;
  - șurubul cu bile are o canelură rotundă pe elice pentru orice pas (și 1610 / 2510 / 3210), nu filet de 60°.
- Motorul CAD: canelurile lungi se fac din bucăți de cel mult 25 de spire, pentru că OpenCascade refuza o elice lungă dintr-o singură bucată.
- Limite: flancurile dinților sunt drepte (nu evolventă exactă), palele sunt pentru vizualizare (nu proiectare aerodinamică), profilul gotic al canelurii de bile e aproximat cu un cerc; șurubul cu bile SFU1605 × 300 se construiește în aproximativ 30 de secunde.

## 1.0.0 RC37 — Încă aproape 100 de piese de inginerie
- Rulmenți și lagăre: rulment axial (51100–51206), rulment cu role conice (30203–30210), rulment cu ace, lagăr de alunecare cu canal de ungere, bucșă cu flanșă, inel distanțier; „UCP 205” / „UCF 205” dau lagărul cu talpă sau cu flanșă pentru 6205.
- Transmisii și mișcare: roată de lanț dublă / triplă, cuplaj cardanic, Oldham, cuplaj cu bolțuri, disc de frână (plin sau ventilat, găurit), etrier, saboți și tambur de frână, disc de ambreiaj, arbore și butuc canelat (ISO 14), mecanism Geneva, șurub cu bile și piuliță (SFU), ghidaj liniar cu sanie (mărimile 15–35), roată dințată cu butuc, roată dublă, roată în V (herringbone), pompă cu roți dințate, carcasă de reductor, tensionar de curea sau de lanț, roată de pod rulant.
- Fluide și pneumatică: cilindru pneumatic (ISO 15552) și hidraulic, tijă de piston, robinet cu bilă, valvă fluture, racord rapid, duză, filtru Y, schimbător de căldură, rezervor sub presiune (vertical sau orizontal), țeavă și cot cu flanșe.
- Structuri: profil Z și omega, placă de bază pentru stâlp cu rigidizări, guseu, fermă cu zăbrele, eclisă, consolă, cadru sudat din țeavă (opțional cu picioare), bară de cupru.
- Arcuri, amortizare și ridicare: arc lamelar, arc disc (Belleville), arc de torsiune, amortizor (opțional cu arc), tampon de cauciuc, carabină, cheie de tachelaj, lanț cu zale, lanț cu role, cârlig de macara după sarcină, scripete, macara simplă, troliu, clemă de cablu, presetupă.
- Organe de asamblare: șaibă grower, dințată și de etanșare, contrapiuliță, piuliță autoblocantă, crenelată, sudabilă și cu flanșă, șurub cu umăr, autofiletant, fluture și prizonier, nit plin și pop, bolț cu cap, splint, mâner cu bilă, simering.
- Scule și forme de bază: burghiu, freză, tarod, filieră, cuțit de strung, plăcuță (CNMG, DNMG, VNMG…), mandrină, vârf de centrare, menghină, ciocan, șurubelniță, cheie tubulară, echer, dorn; sferă, con, tor, piramidă, prismă; rotor Pelton, roată hidraulică.
- Lista „Example parts” are 3 grupe noi (141 de cereri gata scrise).
- Motorul CAD: tăierile cu mai multe unelte suprapuse (de exemplu crucea șurubelniței PH) se fac acum pe rând; OpenCascade le refuza sau se bloca.
- Reparat: „arbore cu canal de pană și filet” nu mai dă eroare de program, iar „tambur 100x200” citește Ø100 × 200.
- Limite: piesele sunt simplificate pentru vizualizare și dimensiuni de gabarit: fără elice reală la burghie și freze, fără bile în piulița cu bile, fără garnituri și canale interne la cilindri și valve, fără sudură. Recipientele și cârligele nu sunt dimensionate la presiune sau sarcină.

## 1.0.0 RC36 — 46 de piese noi și lista „Example parts”
- Piese noi din text, fără AI: pinion conic, roată melcată, roată dințată elicoidală și interioară, reductor planetar, roată cu clichet, arbore cotit, elice, ventilator, rotor de pompă, turbină, inel și piuliță de ridicare, cârlig, cuier, piuliță fluture / înfundată / T, distanțier hexagonal și rotund, bucșă filetată, profile de aluminiu 2020–4080, suport motor NEMA, suport servo, guler de arbore (cu știft sau cu strângere), lagăr liniar LMxUU, piuliță de șurub trapezoidal, cuplaj flexibil, radiator cu aripioare, cheie fixă / combinată / imbus, buton stea, manetă, manivelă, o-ring, garnitură de flanșă, rolă, furcă, cap de bară, supapă, dop filetat, niplu, racord Y și cruce, flanșă ovală, șină DIN, suport de telefon, picior reglabil, butuc de roată.
- Lista „Example parts” sub câmpul de text: 84 de cereri gata scrise în 9 grupe; alegi una și se construiește.
- Repetarea circulară cu mai mult de 12 copii nu mai dublează copii (afecta și roțile de lanț și roțile dințate din RC35).
- Motorul CAD: când tăierea unui filet interior nu e acceptată de OpenCascade la o anumită lungime (de exemplu M8 cu lungimea 10), se reîncearcă filetul puțin mai scurt; dacă tot nu merge, gaura rămâne la diametrul de burghiu, iar mesajul spune asta.
- Limite: dinții pinionului conic, ai roții melcate și ai celei elicoidale sunt aproximați (fără evolventă exactă); paletele elicei, ventilatorului și turbinei sunt plăci înclinate, nu profile aerodinamice.

## 1.0.0 RC35 — Flanșă reală și 20 de piese de mașini noi
- Flanșa nu mai e un disc cu găuri: are butuc, alezaj, cerc de găuri și teșituri. Variante: cu butuc (implicit), plată, cu gât de sudură, oarbă, pătrată, plus DN15–DN200 PN16 (D, cerc de găuri și găuri după EN 1092-1; grosimea și butucul aproximative). Diametrul, alezajul, grosimea, numărul și diametrul găurilor și cercul de găuri se citesc din text, inclusiv „flanșă plată 150”.
- Piese noi din text, fără AI: roată de lanț (ISO 606, 08B implicit), cremalieră, melc, pană paralelă, știft cilindric / conic / elastic, inel de siguranță (arbore / alezaj, formă simplificată), cot, teu și reducție de țeavă, cuplaj rigid / cu flanșe / cu gheare, lagăr cu talpă și lagăr cu flanșă (după rulment), mâner, balama, colier, capac, volant / roată cu spițe, roată, disc, camă și excentric, piston, bielă.
- Mesajul pentru un obiect necunoscut listează piesele noi.
- Limite spuse în aplicație: profilul dinților la roata de lanț e aproximat, melcul folosește profilul de 60° al motorului, cuplajul cu gheare nu are steaua elastică, balamaua are cel mult 3 noduri când 5 nu încap în 40 de pași.

## 1.0.0 RC34 — Scalare din text și export verificat în mm
- Comandă nouă de scalare uniformă a modelului de pe ecran: „scalează 150%”, „scale 2”, „de 2 ori mai mare”, „fă-l de 2 ori mai mic”, „mărește cu 20%”, „dublează”, „fă-l lung de 120 mm”, „scalează la înălțimea 100”.
- Planurile CAD primesc un singur pas „Uniform scale” la final (operație nouă `scale[factor]`, 0,05–20), editabil și reversibil; scalările repetate se combină. Piesele parametrice (roată dințată, placă, flanșă…) și modelele din corpuri simple își înmulțesc lungimile; numărul de dinți, de găuri și unghiurile rămân.
- Comanda trebuie să fie tot mesajul; fără model, cu factor în afara limitelor sau cu mărime curentă necunoscută aplicația întreabă. Modelele din desen se dimensionează în continuare cu „Apply scale”.
- Avertisment: o piesă standard scalată (șurub, rulment) nu mai respectă dimensiunile din standard.
- Verificat în auditul din browser: fișierul STEP declară milimetri (SI_UNIT .MILLI. .METRE.) și are dimensiunea scalată. STL și OBJ nu au unități în format; valorile sunt în mm.

## 1.0.0 RC33 — Filete reale implicit și referințe pe model
- Filetul real (elice, profil 60°) e acum implicit la șuruburi, piulițe, tije filetate/prezoane și la găurile filetate din piesele compuse (cel mult 4 găuri filetate pe piesă). „fără filet” dă varianta rapidă, netedă.
- Șuruburi: lungime de filet standard (2d+6 / 2d+12 / 2d+25), tijă netedă deasupra, vârf teșit, față de șaibă sub capul hexagonal, cap imbus teșit. Piulițe: filet interior cu teșituri la ambele capete.
- Piesă nouă: tijă filetată / prezon („tijă filetată M8 x 50”). Filet complet până la 58 de spire; peste, filet la ambele capete (limită a motorului, spusă în mesaj).
- Referințe: pașii pot avea nume („Head”, „Thread ridge”, „Hole tool Ø5”), fiecare pas arată din ce pași e făcut („Cut: s1 − s8”), iar butonul „Show” evidențiază pasul cu portocaliu pe model.
- Buton nou „RESET” lângă ISO/TOP/FRONT/FIT/WIRE: readuce vederea implicită, încadrează modelul, oprește wireframe și evidențierea.
- Limită: construirea cu filet durează mai mult (secunde până la zeci de secunde) și modelul are mult mai multe triunghiuri.

## 1.0.0 RC32 — Mai multe forme de bază și operații din text
- Baze noi pentru compunerea din text: piese în L, T și U („piesă în L 80x60x10 braț 20”), plăci cu colțuri rotunjite, țevi („țeavă exterior 50 interior 40 lungime 100”).
- Operații noi: găuri laterale și frontale (pe X sau Y, la o înălțime dată; radiale la cilindri și țevi), poziții exacte („la x 20 y -10” față de centru sau „la 20 de stânga și 15 de jos”), rânduri la pas fix, grile („grilă 4x3 găuri de 5 pas 20”), scobire cu perete dat, decupaje la margine sau la colț.
- Pe piesele în L/T/U găurile fără poziție se pun în centrul brațelor; dacă sunt mai multe decât brațele, aplicația cere pozițiile. Pozițiile în afara piesei și modelele care nu încap sunt refuzate cu mesaj.

## 1.0.0 RC31 — Arcuri și filete reale (elice)
- Două operații noi în programul CAD, validate în `program-090.mjs` și construite în `kernel-100.mjs` cu elicea și sweep-ul din replicad: `spring[Ø mediu, Ø sârmă, pas, înălțime]` și `thread[Ø nominal, pas, lungime]` (creastă la 60°). Limită: 60 de spire.
- Arcuri de compresie și de tracțiune din text („arc de compresie diametru 20 sârmă 2 pas 5 lungime 40”, „arc de tracțiune 15x1.5x50”). Capete deschise, fără cârlige; mesajul spune asta.
- Filet real la cerere pe șuruburi și piulițe („șurub M8 x 40 cu filet”, „piuliță M10 cu filet”): miez la diametrul interior plus creasta elicoidală, respectiv canal tăiat în piuliță. Vârfuri ascuțite, fără ieșire de filet. Implicit filetul rămâne nemodelat, pentru că cel real se construiește mult mai lent (≈10 s pentru M8 x 40 în audit).
- Găurile filetate din piesele compuse rămân la diametrul de burghiu.

## 1.0.0 RC30 — Piese industriale din text, fără AI
- `industrial-100.mjs`, apelat din `parseLocal` înaintea parserului vechi:
  - Piese standard cu dimensiuni de catalog: șuruburi hexagonale (ISO 4017), cu cap cilindric imbus (ISO 4762) și cu cap înecat, M3–M24; piulițe (ISO 4032); șaibe (ISO 7089); rulmenți 623–6304 (d, D, B din tabel); bucșe, cu sau fără guler; colțare în L, cu găuri și nervură; profile L, U, T, I și țeavă rectangulară; fulii trapezoidale și GT2; carcase cu pereți, colțuri rotunjite, stâlpi pentru șuruburi și capac; arbori în trepte cu canal de pană (DIN 6885).
  - Compunere din text: o bază (bloc, placă, cub, cilindru, disc) plus operațiile scrise în cuvinte: găuri (număr, Ø, la colțuri, pe cerc, în centru, distanța de la margine), găuri filetate M (Ø de burghiu), înfundate (adâncime), lamate; buzunare dreptunghiulare sau rotunde; canale cu capete rotunde; bosaje deasupra; teșituri și rotunjiri pe toate muchiile.
  - Filetele nu sunt modelate geometric (se spune în mesaj). Arcurile elicoidale nu se pot face în acest kernel (fără sweep pe elice) și mesajul spune asta.
- Cererile care mergeau înainte (placă cu găuri, flanșă, roată dințată, tub, cub, figurine, robot) dau același rezultat; cererile fără bază recunoscută merg tot la AI.

## 1.0.0 RC29 — Obiect necunoscut: mesaj clar în loc de AI-ul local care pică
- Bug raportat: „vreau un stitch” pornea AI-ul local (descărcare mare), care pe Windows a picat cu „requestDevice … DXGI_ERROR_DEVICE_REMOVED” (placa video), iar utilizatorul vedea doar o eroare tehnică.
- Acum o cerere scurtă, fără cifre, pentru un obiect pe care aplicația nu-l are nu mai pornește singură AI-ul: mesajul spune ce modele gata există (robot, braț robotic, gripper, figurină, mașină, cană, scaun, masă, casă, rachetă, copac), sugerează „figurine <nume>” pentru o figurină generică și cum se descrie o piesă tehnică; butonul „Try local AI” rămâne la alegere (acum chiar sare peste parserul local).
- Cererile cunoscute (robot, roată dințată, placă, cub, cererile cu dimensiuni, editările) merg ca înainte.
- Mesajul pentru un obiect necunoscut indică drumul gratuit pentru generare de la zero: „Import AI plan” (promptul se copiază într-un chat AI gratuit, răspunsul se lipește înapoi și se construiește local ca CAD editabil).
- Figurina refăcută: patru tipuri de corp alese din descriere (umanoid implicit, musculos, rotund, animal) și detalii la cerere (urechi, coadă, aripi, coarne, antene). Urechile nu mai sunt conuri uriașe orizontale. Un nume („figurina hulk”) e recunoscut ca nume, iar mesajul spune că aplicația nu știe cum arată personajul.

## 1.0.0 RC28 — Scanarea 3D din browser e ascunsă
- Decizie (utilizator): tabul „Scan 3D” nu mai apare pe site, pentru că pe poze reale reconstrucția din browser nu dă rezultate bune. Scannerul demonstrat live este aplicația nativă de iPhone (ramura `ios-scanner-v1`, ARKit + Vision, totul pe telefon).
- Pe site rămân tabul Text (descriere → model CAD) și tabul Image (desen 2D → plan CAD).
- Codul scanării din browser rămâne și se deschide cu `?scan` (sau `?allscans` pentru toate metodele); smoke-ul îl testează în continuare așa și verifică în plus că tabul e ascuns implicit.
- Biblioteca de piese din stânga (startere parametrice și exemple de planuri CAD) e strânsă implicit într-un panou „Part library”, ca pagina să nu se mai lungească; se deschide cu un clic.
- Text → CAD mai larg: pe lângă piesele tehnice, briefuri ca „vreau un robot”, „fă un gripper de robot”, „braț robotic”, „figurină”, „cană”, „scaun”, „masă”, „casă”, „rachetă”, „copac” construiesc un model conceptual din forme CAD simple (cutii, cilindri, sfere, conuri), editabil pas cu pas (`concept-100.mjs`). Bazat pe reguli, nu pe AI; mărimea se poate da în brief („robot de 30 cm”).
- Un personaj cu nume („vreau să-l faci pe X”) primește o figurină generică (cap mare, urechi mari) și mesajul spune clar că nu e designul acelui personaj.
- Briefurile pentru piese tehnice (plăci, roți dințate, găuri, flanșe etc.) merg ca înainte la parserul de piese; mașina conceptuală nu s-a schimbat.

## 1.0.0 RC27 — Scanarea nu mai închide pagina pe telefon
- Bug raportat (Chrome pe iPhone): după construirea modelului pagina se reîncărca și ajungea în tabul Text. Cauză: memoria. Măsurat local, reconstrucția din 80 de poze depășea 1 GB (și ~8 minute pe PC), iar browserul de pe telefon închidea pagina.
- Reconstrucția folosește acum cel mult 40 de poze distribuite uniform din scanare (măsurat: ~0,67 GB în Node, față de 1,07 GB la 80 de poze); reîncercarea cu alte lentile (care repeta tot calculul de 4 ori) rămâne doar în modul cu rotire.
- Dacă browserul totuși închide pagina în timpul construirii, după reîncărcare aplicația deschide tabul Scanare 3D și explică ce s-a întâmplat (pozele nu se pot recupera).
- Versiunea apare și în subsolul paginii, vizibilă pe telefon.

## 1.0.0 RC26 — Scanare mergând în jurul obiectului, cu poze automate
- Decizie: scanarea rămâne integral în browser; modul principal devine „mă mișc eu în jurul obiectului” (cu birourile lângă perete, obiectul se pune pe un scaun/taburet în mijlocul camerei).
- Captură automată, fără unghiuri de atins (ca aplicațiile comerciale de scanare): cât timp utilizatorul merge încet în jurul obiectului, se face o poză când imaginea e clară și s-a schimbat suficient, cel mult una la 0,45 s, până la 150; cercul arată acoperirea după busolă (sau după numărul de poze fără busolă). Pozele se păstrează la 1280 px.
- Reconstrucția folosește cel mult 80 de poze distribuite uniform dintr-o scanare lungă (memorie și timp pe telefon).
- Modul „rotesc obiectul” rămâne disponibil în listă.
- Nu e încă implementat: culoare pe model și decuparea obiectului din fundal (urmează); calitatea pe poze reale mergând în jur nu a fost încă verificată.
- Include modificările RC25 (nepublicat separat) de mai jos.

## 1.0.0 RC25 — Lista de poze: o scanare nouă le înlocuiește pe cele vechi (nepublicat separat, inclus în RC26)
- Bug raportat pe iPhone: după o a doua scanare apăreau 50 de poze și eroarea Safari „The object can not be found here”. Cauze: scanarea ghidată adăuga pozele peste cele vechi (amestecate apoi după nume, guided-0001…), iar iOS șterge după un timp fișierele temporare ale pozelor alese, deci citirea lor pica.
- Acum „Use photos” din scanarea ghidată înlocuiește pozele anterioare; fiecare poză se copiază în memorie când e adăugată; o poză care nu mai poate fi citită e sărită cu un mesaj clar.
- Smoke: 3 poze adăugate, apoi o scanare ghidată cu o poză → lista are 1 poză.
- Modul „mă mișc eu în jurul obiectului” e din nou vizibil în tabul Scanare 3D (alegere între cele două moduri; implicit rotirea obiectului). Ghidul de mers nu se mai blochează: dispare fereastra îngustă de ±5° în jurul fiecărei poziții (busola telefonului oscilează mai mult), toleranța la înclinare e 12° în loc de 8°, iar o poză se face doar dacă imaginea s-a schimbat față de cea anterioară.
- Când prea puține poze pot fi plasate, reconstrucția încearcă automat și alte distanțe focale tipice de telefon (pozele fără EXIF nu spun lentila).
- Pe 11 poze reale (cana, telefon fix, pași ~15–25°) reconstrucția plasa doar 2 poze. Trei cauze găsite și corectate în modul cu rotire:
  1. potriviri pe puncte nemișcate de lângă obiect (marginea foii, umbra, luminițe din brad), care fac geometria degenerată: acum orice potrivire sau urmă care stă pe loc față de fundal e eliminată;
  2. urmărirea punctelor nu ține pasul cu rotirile reale: lanțurile de puncte se construiesc acum și din potrivirile verificate pe perechi (union-find);
  3. pozele din aplicație (canvas) și cele HEIC nu au EXIF, iar distanța focală implicită era 0,8; în modul cu rotire implicitul e acum 0,72 (camera principală a telefoanelor, ~26 mm echivalent).
  Rezultat pe pozele reale: 10 din 11 poze plasate (înainte 2). **Forma 3D încă nu iese corect** pe aceste poze (puține puncte 3D, model turtit); lucrul continuă. Pozele nu sunt în repository.
- Analiză pe 7 poze reale trimise de utilizator (cana, telefon fix): fundalul stă pe loc (sub 1 px), dar cana e rotită 45–60° între poze, iar foaia de sub ea se deformează; reconstrucția are nevoie de pași de ~15°. Pozele nu sunt în repository.

## 1.0.0 RC24 — Declanșare automată corectă cu telefonul în mână
- Bug raportat pe iPhone: în modul cu rotire, pozele se făceau în continuu, fără ca obiectul să fie rotit și cu mâna în cadru; din 24 de poze aproape identice s-au plasat doar 7.
- Cauza: schimbarea se măsura pe toată imaginea, iar tremuratul mâinii mișca fundalul texturat (monitor, perete, tastatură).
- Acum (`alignedChange`, capture-guide-100): fundalul (marginea cadrului) și obiectul (mijlocul) se aliniază fiecare cu deplasarea lor cea mai bună; în mijloc contează doar pixelii texturați care s-au schimbat de fapt. Poza se face când mijlocul s-a schimbat peste prag (minim 6,5 %, ridicat automat după tremuratul măsurat în secunda de după fiecare poză) și marginea a rămas neschimbată. Mâna în cadru (marginea schimbată) blochează poza, cu mesaj.
- Test nou pe cadre generate la rezoluția de previzualizare: tremurat ±6 mm sub prag, rotire de 15° peste prag, mână la margine blochează.
- Limită: pragurile sunt verificate pe cadre generate, nu încă pe telefon.

## 1.0.0 RC23 — Fix: fila Scan 3D folosește mereu modul cu rotirea obiectului
- Bug raportat pe iPhone (Safari): „Start scan” pornea ghidarea veche („Low round”, „Walk slowly to your left”) în loc de „Turn the object about 15°”. Cauza: modul era citit dintr-o listă ascunsă, iar browserul restaurase valoarea veche „walk”. Fila simplă forțează acum modul cu rotire; lista contează doar cu `?allscans`. Lista are și `autocomplete="off"`.
- Smoke nou: valoarea „walk” e impusă în listă înainte de pornire, iar ghidarea trebuie să rămână în modul cu rotire.

## 1.0.0 RC22 — Scanare cu telefonul în mână, obiectul rotit; fila Scan 3D simplificată
- Cerință: telefonul ținut în mână (fără suport), obiectul rotit pe loc cu cealaltă mână pe biroul obișnuit.
- Fiecare poză se aliniază la prima printr-o omografie potrivită (RANSAC) pe punctele din marginea cadrului, unde e fundalul (`stabilize`, sfm-100). Fundalul nemișcat se caută pe pozele aliniate, cu toleranță de ±2 px, iar dungile subțiri (marginea birou–perete) se elimină. Masca se proiectează înapoi pe fiecare poză originală; reconstrucția folosește pozele neschimbate.
- Ghidarea acceptă tremuratul mâinii și refuză doar un telefon îndreptat în altă parte.
- Fila Scan 3D arată doar: Start scan (camera), Take photo / Add from gallery, lungimea reală, Build 3D, Export STL. Celelalte metode (mers în jurul obiectului, 3 poze, covoraș printat, încărcare mesh, scalare din puncte) nu mai apar în interfață; codul și testele lor rămân, accesibile pentru audit cu `?allscans`.
- Teste: nou, tremurat de ±6 mm cu perete texturat în spate → 60 × 40 × 30 mm reconstruit (volum în 10 %); testul ghidării actualizat pentru telefonul ținut în mână (un decalaj mic de fundal e acceptat, unul mare refuzat). Smoke: rotire cu tremurat → 60 × 41,81 × 29,37 mm; fila implicită arată doar scanarea cu obiectul rotit. 282/282.
- Limite neschimbate: obiectul trebuie să aibă textură; sticla, oglinzile, obiectele lucioase sau negre uni pe birou negru nu pot fi reconstruite din poze.

## 1.0.0 RC21 — Scanare cu obiectul rotit (telefon fix)
- Nou în Scan 3D: „How you take the photos” → „I turn the object · phone still”. Telefonul stă pe un suport sau pe cărți, obiectul se rotește pe loc cu ~15° între poze (24 de poze), pe orice birou simplu, inclusiv lângă perete.
- Fundalul nemișcat (birou, perete) se detectează pixel cu pixel din variația pe toată secvența și se ignoră la detectarea și urmărirea punctelor (`staticMask`, sfm-100). Urmărirea compensează și schimbarea de luminozitate a fețelor care se întorc spre lumină sau dinspre ea (câștig fotometric în LK afin).
- Sistemul de coordonate al obiectului vine din cercul descris de camere în jurul axei de rotație, nu din planul mesei (`turntableFrame`, mvs-100). Silueta față de biroul simplu taie volumul (`deskSilhouettes`), cu golurile închise ca părțile întunecate ale obiectului să nu fie confundate cu biroul.
- Captura ghidată în acest mod: nu folosește busola, așteaptă rotirea, cere ca mâna să iasă din cadru, refuză poza dacă telefonul s-a mișcat (marginea cadrului se compară cu prima poză) și umple 24 de poziții.
- Limite: obiectul trebuie să aibă textură vizibilă (imprimeu, etichete, autocolante); unul complet uni e refuzat cu explicație. Baza pe care stă obiectul nu se vede, deci e închisă plat. Scara se dă din lungimea reală.
- 4 teste noi și audit în browser: 24 de poze generate cu obiectul rotit, cameră fixă, birou închis la culoare și perete texturat în spate → 60 × 41,7 × 28,6 mm (adevărat 60 × 40 × 30); în testul unitar volumul diferă cu mai puțin de 10 % (59,4 față de 61,2 cm³).

## 1.0.0 RC20 — Desen izometric → 3D (semi-automat)
- Butonul „Isometric drawing → 3D” din fila Image deschide desenul pe tot ecranul. Utilizatorul marchează originea și câte o muchie pe X, Y, Z (lungimea X obligatorie; Y/Z goale = aceeași scară, desen izometric). Orice proiecție paralelă e acceptată (izometric, dimetric, oblic).
- O proiecție paralelă duce fiecare plan al piesei afin pe desen, deci click-urile pe o față cu plan cunoscut (z = h, y = c, x = c) se transformă înapoi în mm reali (`isometric-100.mjs`). Elemente: corp cu contur pe o față orizontală, frontală (XZ) sau laterală (YZ), cu segmente drepte și arce din 3 puncte, între „from” și „to”; gaură verticală din 3 click-uri pe elipsa marginii (centru și diametru reale).
- Fiecare element apare imediat ca schelet 3D peste desen, pentru verificare. „Build 3D” generează un plan CAD obișnuit (extrudare, rotire, translație, unire, decupare cilindru) construit de motorul existent; poate fi editat apoi din „Advanced CAD plan”.
- Limite: nu recunoaște automat fețele; dimensiunile provin din muchiile marcate și din valorile introduse (eroare de ordinul unui pixel de click, ~0,1–0,2 mm în test); doar găuri verticale; fețe înclinate față de toate cele trei plane nu sunt încă suportate.
- 3 teste noi (transformare plan↔desen, cerc/arc din 3 puncte, plan CAD valid) + audit Playwright: desen izometric generat, 4 elemente marcate prin click, model 100,06 × 50,19 × 40,11 mm față de 100 × 50 × 40.

## 1.0.0 RC19 — Cote separate de piesă fără să depindă de grosimea liniei
- Culoare: dacă desenul are mai multe culori de cerneală, piesa se conturează doar din cerneala neagră/cea mai închisă (cotele albastre, roșii, magenta etc. sunt ignorate). Selectorul „Part ink” apare automat și permite altă culoare sau toate.
- Structură (`annotation-filter-100.mjs`): săgețile pline sunt găsite prin deschidere morfologică; direcția se fixează după linia de cotă care pleacă din bază; se resping penele de la liniile tangente la cercuri (două trasee divergente în spatele bazei) și „săgețile” a căror linie se continuă ca muchie curbă. Se șterg săgeata, linia de cotă/indicație, liniile ajutătoare (capătul scurt liber + partea lungă până la muchia piesei) și cifrele de lângă linie (și restul etichetei aliniate). Liniile subțiri gri (anti-aliasing) sunt urmărite pe o mască mai slabă.
- Siguranță: conturul fără cote e folosit doar dacă stă în interiorul celui original, nu e mai mare și păstrează fiecare gaură/canal recunoscut (o gaură poate dispărea doar dacă filtrul i-a șters cerneala, de ex. cifra „0”); altfel rămâne alternativă. Varianta originală e mereu în lista de variante.
- Audit pe 7 desene reale (folosite doar local, nu sunt în repository): un desen care înainte eșua („closed region much smaller…”, 120 s) iese acum corect în 11 s, cu cota 80 și indicațiile R36/R54/R64/R9 eliminate; la un desen cu cote încrucișate filtrul găsește cotele, dar varianta curățată nu trece verificarea, deci rezultatul rămâne cel vechi; la un desen cu linie tangentă la cerc filtrul nu mai strică muchia. Celelalte 4 neschimbate (fără săgeți pline sau cote deja separate).
- Limite: săgeți deschise (în V), cote cu bife sau puncte, linii de axă și cote unghiulare cu arc nu sunt încă eliminate; liniile ajutătoare care se încrucișează între ele pot rămâne.
- 5 teste noi (cote de aceeași grosime la 2/3/5 px, indicație pe gaură, cote colorate, desen fără săgeți, linie tangentă).

## 1.0.0 RC18 — Interfață simplificată în Image și Scan 3D
- Textele explicative din filele Image și Scan 3D au fost mutate sub câte un buton discret „How to” (închis implicit); pe ecran rămân butoanele, câmpurile și mesajele de stare.
- Titluri de secțiune scurtate (3D SCAN · 20–40 PHOTOS, QUICK SCAN · 3 PHOTOS, SCAN WITH PRINTED MAT, LOAD A MESH) și etichete de câmp mai scurte. Limitele declarate au rămas, doar ascunse sub „How to”.
- Funcționalitatea nu s-a schimbat; teste și audit Playwright neschimbate, trecute.

## 1.0.0 RC17 — Captură ghidată pentru fotogrammetrie
- Butonul „Guided capture (live camera)” deschide camera telefonului cu ghidare, ca la aplicațiile de scanare: săgeți și text („Raise the phone and tilt it down…”, „Walk slowly to your right…”, „Hold still…”, „Image blurry…”), un inel care se umple pe măsură ce fiecare unghi e acoperit și declanșare automată când imaginea e clară și stabilă.
- Plan: cercul de jos la ~35° deasupra mesei, o poză la 15° (24); cercul de sus la ~60°, o poză la 30° (12, opțional). Unghiul din busola telefonului (deviceorientation), înclinarea din senzorul de orientare; claritatea din varianța laplacianului, mișcarea din diferența între cadre.
- Fără busolă (laptop, permisiune refuzată): face poza când imaginea s-a schimbat suficient față de ultima, iar utilizatorul e rugat să facă pași de ~15°. Pe iOS se cere permisiunea senzorilor la apăsare.
- Pozele ghidate intră în ordinea capturii în lista de fotogrammetrie; nimic nu e încărcat pe server.
- Limite: busola telefonului poate devia câteva grade lângă metal sau magneți (doar ghidarea e afectată, reconstrucția își calculează singură camerele); nu detectează automat obiectul în cadru — utilizatorul îl ține în cercul punctat.
- 2 teste noi pentru logica ghidării + audit Playwright cu camera falsă Chromium și senzori simulați.

## 1.0.0 RC16 — Fotogrammetrie în browser, fără covoraș (beta)
- Fila Scan 3D are acum o reconstrucție de tip „photo mode” ca la aplicațiile de scanare, calculată local (Web Worker), din 20–40 de poze obișnuite făcute pe rând în jurul obiectului; fără markere, fără server, fără cost.
- `sfm-100.mjs` (structure from motion): colțuri multi-scală + descriptori binari rotiți, potrivire reciprocă cu test de raport, matrice esențială prin RANSAC (8 puncte + plan-și-paralaxă pentru mese texturate), urmărire KLT afină sub-pixel prin secvență (cu verificare înapoi și închiderea buclei), înregistrare incrementală (poză relativă + rezecție robustă cu poartă descrescătoare), triangulare multi-vedere, bundle adjustment Levenberg-Marquardt cu complement Schur și focală comună.
- `mvs-100.mjs` (multi-view stereo): planul mesei (RANSAC), cadrul obiectului, hărți de adâncime NCC de-a lungul razei fiecărui pixel în cutia obiectului, filtru de consistență între vederi, sculptare volumetrică după adâncime (un voxel e gol dacă pozele văd dincolo de el), rețea închisă (surface nets), orientare pe dreptunghiul minim.
- Focală din EXIF (FocalLengthIn35mmFilm) când există; altfel ghicită și rafinată în bundle adjustment. Scara: lungimea reală introdusă sau uneltele REAL SIZE.
- Rezultate verificate pe 24 de poze ray-traced cu adevăr cunoscut (cutie 60×40×30 cu buzunar 30×20×18, textură pe obiect și pe masă): 24/24 poze plasate, reproiecție 0,08 px, focală regăsită din ghicire greșită cu 12 % (eroare < 3 %), camere la < 0,5 mm; model 60 × 40,9 × 29 mm, volum −8 %, buzunarul (concavitate) refăcut. În browser: 60 × 41 × 28,8 mm în ~65 s.
- Limite declarate: pozele trebuie făcute în ordine, cu suprapunere mare; masa trebuie să aibă model (ziar, față de masă imprimată); suprafețele fără textură, lucioase sau transparente ies doar ca siluetă față de masă (în test, o cutie netexturată 50×30×30 → 50×34×33); fără LiDAR (o pagină web nu are acces); netestat încă pe poze reale de telefon.
- 4 teste noi (poze, focală, dimensiuni, buzunar, refuz, EXIF) + audit Playwright care încarcă 24 de PNG-uri și reconstruiește în worker.

## 1.0.0 RC15 — Quick scan: a 3-a poză (din față) măsoară secțiunea
- Quick scan acceptă opțional o poză din față (telefonul pe masă): profilul frontal, normalizat la înălțimea din profilul lateral, intră în intersecție, deci secțiunea transversală este măsurată, nu presupusă.
- Rotunjire implicită „auto”: 0 cu poză frontală, 0,3 fără (în RC14 era 0,6, prea bombat pe un mouse real).
- Avertisment dacă proporția înălțime/lățime din poza frontală nu se potrivește cu sus + lateral (poză nefăcută de la nivelul mesei).
- Limită declarată în interfață: adânciturile de pe suprafața de sus (butoane, șanțuri) nu se văd în siluete.
- Test nou (cutie cu profil frontal în două ape: volum ±8 %, înălțime, fără rotunjire presupusă); auditul Playwright încarcă și poza frontală.

## 1.0.0 RC14 — Quick scan: 3D din 2 poze, fără covoraș (beta)
- În fila Scan 3D: o poză de sus + o poză din profil (telefon la nivelul mesei) ale unui obiect închis la culoare pe fundal deschis → solid închis, gata de STL, în ~1 s, în browser.
- Metodă: mască obiect (prag Otsu ajustat spre fundal, blobul central care nu atinge marginea, umplere goluri), axa lungă din PCA, intersecția conturului de sus cu profilul lateral pe grilă voxel, orientarea profilului aleasă automat (sau manual), rotunjire opțională a muchiilor, surface nets + netezire.
- Fără scară absolută: modelul iese la lungimea introdusă (implicit 100 mm) și se scalează apoi cu uneltele REAL SIZE.
- Limite declarate: secțiunea transversală e plină, baza e plată, rotunjirea muchiilor e presupusă, nu măsurată; poza laterală trebuie să fie profil adevărat (altfel înălțimea iese mai mare).
- 3 teste noi (cutie 80×40×30 cu umbră: dimensiuni ±2 mm, volum ±8 %; pană cu orientare automată; refuz fără obiect) + audit Playwright (poze desenate în canvas → 80×40×30 mm, rețea închisă).

## 1.0.0 RC13 — Photo scan: 3D din pozele telefonului (beta)
- Reconstrucție proprie, integral în browser, din poze obișnuite: covoraș A4 tipăribil cu 8 markere codate (distanță Hamming ≥ 5 inclusiv la rotații), detecție markere cu colțuri sub-pixel, omografie DLT normalizată, focală comună estimată din constrângerile de ortonormalitate, poză cameră per fotografie (cu eliminarea markerelor inconsistente), siluetă față de hârtia albă, sculptare voxeli (visual hull), umplerea contactelor diagonale (rețea manifold), surface nets + netezire Taubin, scară reală în mm din covoraș (corectabilă prin bara de 100 mm).
- Limite declarate: concavitățile se umplu (visual hull); obiectele albe ca hârtia nu se pot separa; partea de sus devine exactă doar cu poze joase pe fundal deschis.
- Teste noi pe poze sintetice ray-traced cu adevăr cunoscut (cilindru 50×40, cutie 40×30×30): focală < 3 %, poză cameră < 3 %, rețea închisă, dimensiuni +2…+18 %; audit Playwright cu încărcarea a 16 PNG și reconstrucție în pagină.

## 1.0.0 RC12 — Scan to print (beta)
- Fila nouă **Scan 3D**: se încarcă o rețea scanată cu telefonul (OBJ, PLY ascii/binar, STL ascii/binar, GLB necomprimat), se verifică (triunghiuri, muchii deschise/ne-manifold, volum dacă e închisă), se scalează la dimensiunea reală (2 puncte + distanța măsurată, sau o cotă de gabarit), se convertește Y-sus → Z-sus, se așază pe platou și se exportă STL binar în mm.
- Reconstrucția 3D din poze NU se face în pagină: o face aplicația de scanare (gratuită). Rezultatul este rețea, nu solid CAD editabil.
- `scan-mesh-100.mjs` (nucleu pur, 7 teste noi) + `scan-ui-100.mjs`; audit Playwright nou (încărcare OBJ, scalare 40 mm, STL închis 64 cm³).

## 1.0.0 RC11 — chenar de planșă
- Chenarul planșei și indicatorul (cartușul) nu mai sunt luate drept piesă: profilul exterior dreptunghiular aproape de marginile imaginii este eliminat (și cartușul atașat, ca gol sau ca decupaj), apoi piesa este retrasată în interior, cu avertisment explicit.
- Limită cunoscută (BUG-017): liniile ajutătoare de cotă care ating conturul închid zone false lipite de piesă.

## 1.0.0 RC10
- Import imagini `.jfif` / `.jpe` (JPEG salvat de Windows/browser cu altă extensie) și MIME `image/pjpeg`.

## 1.0.0 RC9 — racordări tangente
- `tangentize` (engineering-fit-100.mjs): racordarea linie–arc–linie și linie–arc reconstruită cu tangență exactă când joncțiunea e aproape tangentă (< 20°); fiecare modificare e validată (contur simplu, arie, abatere bidirecțională în limita RC5).
- Testul secvențelor de reziduuri respinge modelele cu eroare sistematică (ex. un arc turtit care înlocuiește o latură și colțurile ei).
- Desenul autorului: colțuri aproape tangente 17 → 4 (max 19,5° → 18,4°, rămase doar unde validarea refuză); golul triunghiular 0 colțuri.

## 1.0.0 RC8 — Image-to-CAD: contururi interioare și fante de cotă
- Contur interior (buzunar/treaptă) detectat ca o curbă închisă chiar când axele și cotele îl taie în mai multe zone albe: clasificare pe niveluri de imbricare (bandă / fund de buzunar / gol) (BUG-012).
- Zonele de fund de buzunar nu mai sunt raportate drept goluri false (BUG-014).
- Fantele mai înguste decât grosimea liniei, lăsate de o cotă sau o linie de indicație care atinge conturul, sunt eliminate (BUG-013).
- Un contur văzut ca gol la alt prag contează ca dovadă că există; conturul interior nu mai dublează un gol deja detectat.
- Fixture procedural nou `nested-annotated-fixture-100.mjs` și 9 teste RC8.

## 1.0.0 RC7 — publicat 2026-12-03 (PR #22, merge `81f1044`)
- Istoric limitat la 100 de revizii; editările live consecutive devin o singură revizie anulabilă (BUG-002).
- Salvare JSON compactă, limita de deschidere de 8 MB, omiterea automată a reviziilor vechi: fișierul salvat se poate redeschide mereu (BUG-001).
- Repornirea automată a motorului CAD după timeout sau crash (BUG-005).
- `version-100.mjs` este sursa unică a versiunii, cu test de concordanță (BUG-006).
- Corecturi mici: Undo configurat o singură dată, titlul README, verificarea sintaxei noilor module în CI.
- Documente de continuitate: AGENTS, PROJECT, HANDOFF, DECISIONS, ROADMAP, BUGS, RESEARCH, TESTING, CHANGELOG.

## 1.0.0 RC6 — publicat 2026-12-03 (PR #20 + PR #21)
- Scanner semantic după grosimea liniilor (deschidere morfologică), material-region IoU, revenire la interpretarea originală.
- PR #21: testul eșuat reparat (cauza: poziția de măsurare) și eliminarea punctelor izolate de la intersecțiile liniilor subțiri.

## 1.0.0 RC5
- Reconstrucție robustă linii și arce (`engineering-fit-100.mjs`), actualizare live a dimensiunilor (debounce 450 ms).

Istoricul anterior (v0.7–RC4): vezi README.md.
