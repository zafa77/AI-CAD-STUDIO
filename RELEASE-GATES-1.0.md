# Image-to-CAD 1.0 release gates

This branch is **1.0.0-rc.1**, not a claim of completed universal reconstruction. No paid API or server required. Release status must follow CI, not version number.

| Workstream | RC1 scope | Remaining |
|---|---|---|
| v0.9.15 input and interpretation | dark background normalization, filled silhouettes, grossly incomplete outline rejection | graph-based junction extraction, robust annotation segmentation |
| v0.9.16 geometry | 120-point contour limit, 24 openings, lower small-region threshold | robust spline/ellipse, subpixel fitting, chamfer/fillet constraints, real validation |
| v0.9.17 dimensions | integer labels, tolerance, thread/chamfer candidates | OCR position mapping and constraint solver |
| v0.9.18 validation | source extent rejection, independent cutter volume comparisons, report skipped overlap checks | local section/mesh validation, STEP round-trip, robust repair |
| v0.9.19 vector import | opt-in native SVG rectangles, circles, polygons; existing raster fallback | full SVG paths/transforms, DXF/PDF |
| v0.9.20 multi-view | no claim | correspondence and 3D feature inference |
| v0.9.21 trained ML | no claim | licensed training corpus, holdout dataset, browser inference |

A single 2D image does not establish hidden geometry, depths, material, or scale. Filled silhouettes are planar projections, not general photograph reconstruction. No automatic 100% accuracy certificate. Independent cut-volume checks certify only material removed by a known cutter, not correctness of the source interpretation. 24 openings remains a bounded limit; disconnected bodies remain review-only. Before final 1.0 require real annotated industrial dataset, native vector and multi-view implementation, cross-browser and hardware performance, independent STEP validation and measured failure rates.

## RC3 increment
Source-supported local collinear continuation suppresses bounded annotation detours with two aligned flanks. Real unsupported notches are retained. This is not a full graph-based arc/junction solver. Test coverage is synthetic and source fidelity still needs original industrial drawings.

RC3 also adds bounded source-supported circular continuation, local contour raster evidence reporting and the matching release handshake. Coverage is not a dimensional-accuracy or completeness score.

## RC4 regression repair
Conservative line threshold ranking (not maximum opening count), annotation micro-cell rejection, simple polygon validation after simplification and each repair, and compile-time preflight of selectable raster variants. Filled silhouette micro-feature handling remains. Unbuildable variants are reported and rejected, not silently accepted. Industrial source fidelity remains unverified.

## RC5 engineering fit
New bounded robust line/arc segmentation shared by review overlay and solid kernel. Accept only fewer primitives with bidirectional deviation, area, extent and simple-loop checks. Fallback to previous fitting when not justified. A local raster estimate is not a dimension solver. Industrial original drawing not yet validated.

RC5 includes opt-out live dimension editing (450 ms debounce), preserves viewport and form during dimension edits, and queues newer edits instead of overwriting them. Invalid inputs retain previous geometry; export remains disabled until a valid rebuild.

## RC6 semantic line-weight scanner
A conservative morphology-derived thick-stroke layer for native raster images <=1 MP. Candidates compared using material-region IoU, analytic opening preservation, outer area/extent, complexity and source line evidence. Original variant remains. No trained neural segmentation; thin genuine features may be ambiguous. Procedural ground truth tests added.

## RC7 stability
Bounded history (100) with live-burst coalescing, compact always-reopenable project files, automatic CAD worker restart (max 3), single release identifier with consistency test. No geometric accuracy change; BUG-003/004/007 remain open (see BUGS.md).
