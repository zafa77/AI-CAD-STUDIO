# RESEARCH — surse și biblioteci evaluate

Referințele RC6 sunt în AUDIT-RC6.md (OpenCV Hough, segmentare semantică a desenelor tehnice, Drawing2CAD, Drawing-Recode, SketchGraphs, Replicad).

| Bibliotecă / model | Stare | Notă |
|---|---|---|
| Replicad + OpenCascade WASM | Integrat | Nucleu B-rep real, export STEP |
| Three.js 0.180 | Integrat | Vizualizare |
| Tesseract.js | Integrat (OCR candidat) | Fără asocierea cotelor cu geometria |
| Transformers.js / Qwen2.5 local | Integrat opțional | Doar pentru cereri text complexe; nu e în fluxul obligatoriu |
| OpenCV.js | Evaluat, neintegrat | ~8–10 MB WASM; de comparat cu implementarea JS proprie înainte de adoptare |
| Drawing2CAD, DeepCAD, Zero-to-CAD | Cercetate, neintegrate | Modele sau dataseturi mari; nerulabile direct în browser fără dovezi |

Niciun model nu a fost antrenat în acest proiect până acum.
