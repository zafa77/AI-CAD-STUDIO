# ROADMAP

1. **RC7 — stabilitate** (în lucru): istoric, salvare, repornirea workerului, versiune unică.
2. **RC8 — reconstrucție geometrică:** racordări tangente arc–dreaptă, ridicarea limitei de 124 de puncte, constrângeri simple (orizontal, vertical, concentric, rază egală).
3. **RC9 — straturi semantice:** clasificarea liniilor (contur, axă întreruptă, cotă, linie ajutătoare, săgeată, text) din mai multe caracteristici, nu doar grosime; scanner pe imagini micșorate.
4. **RC10 — cote:** OCR cu poziții, asocierea cotă–entitate (Ø, R, n×Ø, toleranțe), confirmarea utilizatorului la ambiguitate.
5. **Benchmark:** set sintetic generat din geometrii cunoscute (măști pentru material, goluri, text, axe), set real cu drepturi de utilizare, metrici IoU, F1 pe goluri, Hausdorff, erori de rază și centru.
6. **Vector și multi-view:** SVG path, DXF, corespondența între vederi.
7. **V1.0:** doar când criteriile din RELEASE-GATES-1.0.md sunt îndeplinite și măsurate.

## Scan to print (din RC12)
- [x] Faza 1: import rețea scanată (OBJ/PLY/STL/GLB), verificare, scalare reală (2 puncte / cotă de gabarit), așezare pe platou, export STL.
- [ ] Faza 2: marker tipărit (ArUco/tablă de șah) pentru scară automată; tăierea planului de bază; închiderea găurilor mici.
- [x] Faza 3a (RC13): reconstrucție proprie din poze cu covoraș cu markere (calibrare + visual hull), în browser.
- [x] Faza 3c (RC14): scanare rapidă din 2 poze fără covoraș (contur de sus + profil lateral), scalare ulterioară.
- [x] Faza 4 (RC16): fotogrammetrie fără covoraș (SfM + MVS + sculptare după adâncime) în Web Worker.
- [x] Faza 4b (RC17): captură ghidată live (unghi, înclinare, claritate, declanșare automată).
- [ ] Faza 3b: rafinare foto-consistentă (space carving pe culoare) pentru concavități; optimizare comună a pozelor (bundle adjustment); texturi.
