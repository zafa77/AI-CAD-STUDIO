# DECISIONS — decizii tehnice

| Data | Decizie | Justificare |
|---|---|---|
| RC6 | Separarea liniilor după grosime în JavaScript pur, fără OpenCV.js | Evită o dependență WASM de ~8–10 MB până când comparația de timp și acuratețe o justifică |
| 2026-12-03 | Testul RC6 corectat prin măsurarea față de ground truth, nu prin slăbirea pragului | Un singur pixel la o joncțiune nu e o măsură validă; criteriile noi sunt mai stricte |
| 2026-12-03 | Eliminarea componentelor izolate mici după deschidere | Elementul cu rază 1 („+”) lasă să treacă intersecțiile liniilor subțiri |
| 2026-12-03 | Istoric: limită 100 și comasarea editărilor live sub 4 s | Undo util (revine la starea dinaintea tastării) și memorie mărginită |
| 2026-12-03 | Salvarea omite revizii vechi în loc să refuze | Utilizatorul nu trebuie să obțină niciodată un fișier care nu se mai deschide |
| 2026-12-03 | Workerul CAD se repornește de maximum 3 ori per pagină | Recuperare automată fără bucle infinite la un model care blochează mereu motorul |
| 2026-12-03 | Versiune unică în `version-100.mjs` | Testele pică acum doar la neconcordanță reală, nu la un șir uitat |
| 2026-12-03 | PR-urile sunt deschise și integrate prin API-ul GitHub cu accesul git salvat local | Extensia Chrome nu era instalată; autorul a aprobat explicit această metodă |
