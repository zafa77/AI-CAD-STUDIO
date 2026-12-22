# HANDOFF — ultimul stadiu verificat

Actualizat: 2026-12-22 (RC41).

## Publicat
- `main` = RC39 (piese din text cu dinți în evolventă, set planetar, piuliță cu bile, cilindri și robinete cu interior),
  live pe https://zafa77.github.io/AI-CAD-STUDIO/ (subsol „1.0.0 RC39”).
- RC40 (`v100-rc40-strength`): verificarea de rezistență „Strength check”, publicată.
- RC41 (`v100-rc41-strengthen`): „Strengthen / lighten”, optimizare topologică în browser, vezi CHANGELOG.md.
  Stadiul (commit / audit / publicat) se vede în `git log origin/main` și în `version-100.mjs` de pe site.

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
1. Mecanisme care se mișcă: roțile dințate și setul planetar se rotesc cu raportul real, cu verificare de interferență.
2. BUG-021: multigridul din RC41 folosit și în Strength check (piese lungi și subțiri).
3. Strengthen: mai multe cazuri de încărcare și limită de tensiune; export ca solid CAD.
4. Piese noi propuse anterior pentru RC40 (amânate): diferențial, piese de bicicletă, clește, șubler, șenilă, pedală,
   bază magnetică; realism: dinți de roată melcată frezați, subtăiere sub 17 dinți, filet de țeavă pe robinete.
5. Scannerul nativ iPhone (ramura `ios-scanner-v1`) așteaptă o nouă scanare de vază și capturi de la autor.
