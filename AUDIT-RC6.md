# RC6 scanner research and audit (2026-12-01)
## Findings
- Earlier releases converted enclosed white regions into holes; annotation strokes can split genuine holes, create false closed cells and introduce notches at junctions.
- Bounding-box agreement and pixel ink coverage alone are not geometric fidelity.
- A single view cannot determine hidden surfaces, depth or blind/through status.
- Native refinement has a conservative fallback; the current scanner stage is limited to native images at or below 1 MP. No automatic claim for larger images.
- OCR parses numbers but does not ground labels to geometry; no automatic scale without confirmed endpoints.
- Existing CAD kernel is Replicad/OpenCascade WASM in a worker. It validates CAD plans, cuts and mesh data, not independent source correctness.
- Main RC5 audit passed, including live parametric update. This is not industrial accuracy evidence.
## External references
- McGill Engineering Design, Principles of Dimensioning: https://www.mcgill.ca/engineeringdesign/step-step-design-process/basics-graphics-communication/principles-dimensioning
- OpenCV Hough lines: https://docs.opencv.org/4.x/d9/db0/tutorial_hough_lines.html
- OpenCV circles: https://docs.opencv.org/4.x/d4/d70/tutorial_hough_circle.html
- OpenCV.js thresholding: https://docs.opencv.org/4.5.5/d7/dd0/tutorial_js_thresholding.html
- 2D-to-3D review: https://www.mdpi.com/2673-4117/5/2/42
- Engineering drawing semantic segmentation: https://www.sciencedirect.com/science/article/pii/S0166361523000350
- Dimension recognition: https://researchportal.hkust.edu.hk/en/publications/dimension-recognition-and-geometry-reconstruction-in-vectorizatio/
- Drawing2CAD: https://arxiv.org/abs/2508.18733
- Drawing-Recode (annotation grounding): https://arxiv.org/abs/2607.27558
- SketchGraphs: https://princetonlips.github.io/SketchGraphs/
- Replicad: https://replicad.pages.dev/docs/use-as-a-library/
## Decision
Implement bounded line-weight opening in pure JS, avoiding a new CDN/WASM dependency until comparative timing and accuracy tests justify it. Treat thin-stroke segmentation as a candidate, not an unconditional deletion. Preserve original trace and real openings; do not infer dimensions from stroke weight. Test synthetic known geometry and material IoU. External libraries/models reviewed, not integrated/trained.
## Remaining gates
Original user source image (screenshots alone insufficient); annotated industrial holdout; independent source contour distance and dimension errors; OCR box-to-entity grounding and geometric constraint solver; dashed/hidden line/section classification; multiview; independent STEP reimport and memory/performance profiling; security/dependency audit. Do not mark production V1.0 complete.
