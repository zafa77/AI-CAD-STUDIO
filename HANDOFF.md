# HANDOFF — ultimul stadiu verificat

Actualizat: 2026-12-24 (RC48).

## Publicat
- Live pe https://zafa77.github.io/AI-CAD-STUDIO/: RC39 piese realiste, RC40 Strength check, RC41 Strengthen / lighten,
  RC42 sertar și piese până la 3000 mm.
- RC43: bibliotecă de 552 de obiecte, limbajul de piese, cardul pentru obiecte necunoscute (BUG-025).
- RC44 (`v100-rc44-find-the-error`): laborator pentru studenți „Prinde greșeala”, unelte Measure și Section (BUG-026).
- RC45 (`v100-rc45-simple-lab`): laboratorul în patru pași cu „De ce este greșit?”, un singur buton pentru test, exersare, test;
  `checkPlan` fără alarme false pe răspunsurile AI păstrate (BUG-027). Verificarea automată nu înlocuiește omul: nu găsește greșelile reale.
- RC46 (`v100-rc46-try-it`): „Make & try” (scrie → încearcă → vezi de ce → repară → compară), cerut de autor ca utilizare practică
  în locul testelor lungi. Fără AI online deocamdată; „AI direct în aplicație” rămâne o decizie a autorului.
- RC47 (`v100-rc47-predict`): „Ghicește: câte kg ține?” (estimare înainte de calcul, 6 piese) și cele 8 cereri pentru studiu.
  Lipsesc răspunsurile de la ChatGPT și Gemini: autorul le strânge din ecranul „Pentru studiu” și trimite fișierele.
- RC48 (`v100-rc48-worker-fallback`): calculul are cale de rezervă când fișierul worker nu se încarcă (BUG-028).
  Stadiul (commit / audit / publicat) se vede în `git log origin/main` și în `version-100.mjs` de pe site.
- Direcția disertației, aleasă cu autorul: ce greșeli ale AI-ului în CAD nu observă studenții și dacă exersarea ajută
  (Test A, exersare, Test B). „Primul studiu” se poate afirma doar după o căutare în Scopus / Google Scholar.
- Decizie a autorului: fără AI online găzduit (Cloudflare); obiectele necunoscute merg prin copiere într-un chat gratuit sau AI local.

## RC40 — Strength check, pe scurt
- `stress-ui-100.mjs` (UI) → `fea-worker-100.mjs` → `fea-100.mjs` (voxelizare, hex8 cu moduri incompatibile,
  gradient conjugat, von Mises la centrul elementului și la fețele expuse).
- Validat în `test.mjs` față de FL/EA, Timoshenko și Mc/I. Este o estimare elastică liniară, nu analiză certificată.
- Smoke: un bloc care face o placă, prinde fața −X, încarcă +X cu 50 N în jos și verifică culorile și „Clear”.

## Mediul cloud
- Aplicația încarcă three.js și replicad de pe `cdn.jsdelivr.net` și `esm.sh`; mediul cloud trebuie să le permită.
- Playwright 1.51.1 caută `chromium_headless_shell-1161`; în container există doar build-ul 1243. Se face o legătură:
  `/opt/pw-browsers/chromium_headless_shell-1161/chrome-linux` → `.../chromium_headless_shell-1243/chrome-headless-shell-linux64`
  și `headless_shell` → `chrome-headless-shell` în acel director. Se pierde la refacerea containerului.

## Reguli de lucru (rezumat; regulile complete în AGENTS.md)
- O ramură pe versiune: `v100-rcN-<subiect>`; nu direct pe `main`, fără force push.
- Publicare: `git fetch`, `git checkout --detach origin/main`, `git merge --no-ff <ramură>`,
  `git push origin HEAD:main <ramură>`, apoi se verifică `version-100.mjs` pe site.
- Înainte de publicare: `node test.mjs`, apoi `node smoke.mjs` (30–45 min).
- Lecții OpenCascade: tăieturile suprapuse într-un singur compus eșuează (tăiem pe rând); elicele de peste ~25 de spire
  se fac din segmente; o extrudare doar îngustată primește o răsucire de 0,01° (BUG-020).

## Pașii următori (prioritate)
-3. RC47: adaugă răspunsurile ChatGPT / Gemini în `try-ai-raw-100.json`, calculează fiecare piesă, compară AI-urile.
-2. „Make & try”: probă cu autorul și 2–3 colegi, răspunsuri reale de la ChatGPT / Gemini, apoi eventual lemn, alte piese și proba cu piese printate.
-1. Laborator: autorul și profesoara verifică cele 22 de piese și motivele lor; probă cu 2–3 colegi, greșeli reale de la ChatGPT și Gemini, apoi studiul pilot; prinderea pe mai multe fețe și lemn în Strength check.
0. RC43 de încercat pe un calculator cu WebGPU: calitatea planurilor de la modelele locale; plus răspunsuri reale de la ChatGPT / Gemini / Claude.
1. Mecanisme care se mișcă: roțile dințate și setul planetar se rotesc cu raportul real, cu verificare de interferență.
2. BUG-021: multigridul din RC41 folosit și în Strength check (piese lungi și subțiri).
3. Strengthen: mai multe cazuri de încărcare și limită de tensiune; export ca solid CAD.
4. Piese noi propuse anterior pentru RC40 (amânate): diferențial, piese de bicicletă, clește, șubler, șenilă, pedală,
   bază magnetică; realism: dinți de roată melcată frezați, subtăiere sub 17 dinți, filet de țeavă pe robinete.
5. Scannerul nativ iPhone (ramura `ios-scanner-v1`) așteaptă o nouă scanare de vază și capturi de la autor.
