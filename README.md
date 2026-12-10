# AI CAD Studio — 1.0.0 RC20 (release candidate)

> Current state: see HANDOFF.md, BUGS.md and CHANGELOG.md. The sections below are the historical per-version log; the active modules are those imported from app-100.mjs (see AGENTS.md).
Free browser-based parametric CAD research prototype. https://zafa77.github.io/AI-CAD-STUDIO/

## Local AI — no paid API or account
Auto mode uses deterministic parsing for supported commands and invokes Qwen2.5-0.5B-Instruct for other requests. AI setup can select always-local-AI mode. Qwen uses WebGPU when supported, otherwise WASM CPU. SmolVLM-500M-Instruct processes reference images locally with WebGPU; review the image observation, enter known dimensions, then request a CAD proposal. No input is sent to an inference API. First use downloads model files from Hugging Face and JavaScript from CDN; bandwidth/storage and compatible hardware are needed. Models may be slow or inaccurate, especially for complex prompts or Romanian. Free hosting and public model distribution are subject to service limits and terms. No API billing configured.
- Text model: https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct
- Image model: https://huggingface.co/HuggingFaceTB/SmolVLM-500M-Instruct
- Runtime: Transformers.js 3.7.2, Replicad/OpenCascade WASM, Three.js.
- Legacy paid API worker remains in repository for historical research, not used by v0.7 frontend.

## CAD
Nine primitive/specialized templates (gear, plate, cylinder, washer, flange, block, cone, truncated cone, sphere) and a feature model. Custom features combine boxes, cylinders, cones, frustums and spheres via base/add/cut/intersect with translations. Edit every feature's dimensions and position in the parameter panel. STEP, STL and OBJ export reuse the actual CAD kernel. AI output is validated and presented for explicit acceptance before geometry generation. Never executes arbitrary AI code. Not a general free-form CAD system; rotations, arbitrary sketches, threading and fillets are not yet supported. Gear profile approximate educational use.
Example: "vreu un con" creates example diameter 50 mm and height 60 mm, clearly labeled as assumed. "con diametru 80 inaltime 120" uses explicit values. Use Local AI mode for complex combinations.
## Audit and research
Run node test.mjs and npm install / npx playwright install chromium / node smoke.mjs. See AUDIT.md. Local AI downloads/inference and new CAD operations require live browser checks; no completed live inference test here. Independent STEP import and image accuracy validation are required. Compare manual CAD vs AI-assisted time, dimensional errors and failed attempts using experiment logs.

## v0.7.1
Version-specific module filenames and worker protocol handshake prevent mixed cached releases. Status footer identifies CAD 0.7.1. Browser smoke checks this handshake.

## v0.7.2
Fast CAD first; unsupported text requests offer an explicit local AI button. Adds smooth educational ovoid and ellipsoid (revolved Bézier profiles) and centered through-hole parser. Viewer renders on demand at capped pixel ratio. Local AI progress throttled, WASM single-threaded, worker released after 45s idle; one repair attempt for invalid output. Audit workflow now manual or PR-triggered to avoid email spam on each push. Real inference/STEP and performance still need browser checks.

## v0.7.3
Always parse known geometry before neural inference, independent of AI mode. New prompts are isolated from previous models; only recognized edits use previous parameters. Cube has one edge parameter. Explicit shape/parameter intent guard rejects conflicting AI proposals before preview or acceptance. Optional stronger local Qwen2.5 1.5B model (WebGPU only; 1.79 GB q4 weights); not independently benchmarked. Complex unknown requests still require AI review and are not guaranteed. No paid services.

## v0.7.4
Independent bodies use a CAD compound, not a boolean union. Quantity parser supports Romanian and English repeated primitive names, 1–12 instances, uniform dimensions, default 10 mm gap or explicit gap; editable individual dimensions and translations. More elaborate layouts need a feature proposal and review. Does not implement assembly mating constraints. Browser compound and STEP reimport still require verification.

## v0.8.0 Generative CAD Engine
New declarative CAD graph (not a template list): arbitrary closed polygon extrusion/revolution, circular-section loft, primitives, translation/rotation, boolean features, all-edge fillet/chamfer, independent compounds and patterns. A constrained JSON response from WebLLM Qwen3 4B or 1.7B produces a plan; up to 3 attempts pass program/intent validation and actual kernel preflight before review. Local WebGPU required; multi-GB weights, no paid API. Older fast parser still handles recognized simple prompts. Reference examples are authored manually for kernel regression, not AI output. Edit program JSON or original parametric starters. Volume/mesh checks and optional topology analyzer; unavailable topology explicitly labeled. Not a complete CAD system: no arbitrary sweep, shell, selective edge operations or general surface modeling yet. AI intent beyond recognized constraints requires human review. Live WebLLM inference and real advanced CAD operations not tested in this environment (CDN DNS unavailable). Docs: https://webllm.mlc.ai/docs/user/api_reference.html and https://replicad.pages.dev/docs/api/

## v0.9 release candidate (not deployed)
Fast/Smart route handles bare gear and incomplete known dimensions, generic concentric tube, no unnecessary AI download. Local AI defaults to smaller WebGPU model; explicit model selection and one recovery reload, optional Cloud endpoint (not deployed). To use Cloud, deploy ai/gemini-worker.mjs with ALLOWED_ORIGIN, TESTER_TOKEN, GEMINI_API_KEY, GEMINI_MODEL; choose a current free-tier supported model in an unbilled project, enforce quotas. Never put API key in frontend. Cloud images/prompts leave device. No account or payment configured by this change. Browser smoke saves screenshots. Release only after real browser and actual AI tests; separate native OpenCascade reference test is not a browser test.

## v0.9.1 — Direct manipulation
Select a solid by click or body selector; Move (G) uses XYZ arrows, Rotate (R) uses rings. Snap 1 mm / 15°, precise world center coordinates and Euler XYZ degrees, reset pose, color. Independent custom bodies selectable separately; fused/program geometry treated as one body. Rigid transforms committed to CAD shape for STEP/OBJ/STL. Appearance retained in project JSON, not in current export formats. No AI changes. Real browser and export tests gate promotion.

## v0.9.2
Compact model output with implicit sequential IDs, explicit completion length/JSON detection and bounded retry token budget. Context 4096, initial 1600 tokens, 2400 on truncation. No partial plan accepted. A deliberately labeled deterministic conceptual car uses a chassis, cabin and four cylinders on the Y axis; exact simple Romanian/English briefs only. Detailed requests remain AI-dependent. Live local inference remains unverified.

## v0.9.3
Direct display of text AI results after CAD preflight, with image proposal review retained. Old geometry visibly labeled during generation/clarification/failure. Deterministic polygon prisms (including rhombus with diagonal dimensions, regular polygons and trapezoid), explicit demo dimensions for missing values. Text AI prompted to use demo dimensions when appropriate; vague restatements trigger repair. No live LLM validation.

## v0.9.4
Select a body and press Delete or use the Delete toolbar button. Undo/redo restore deleted objects; empty project supported. Fused/program geometry deletes as one solid. No Delete shortcuts while typing in fields.

## v0.9.5
Demo-first text generation. Bare prism defaults to equilateral triangular base, side 30 mm, height 50 mm. Missing supported template dimensions use declared defaults. Automatic AI for complex prompts (may download model); retry clarification instead of requiring dimensions, fail honestly if no valid result. Linked profile and tube dimensions; named operation fields and editable profile points, JSON under Advanced. Image review unchanged.

## v0.9.6
Text-only structured CAD contract removes the question field. Optional Import AI plan accepts JSON from an external AI, validates CAD operations and builds actual geometry locally. No executable code accepted, no API key required for manual import. Local model remains experimental; configured cloud service needs provider credentials, quota and compliance with service terms. No new shape-specific templates.

## v0.9.7
Free local ensemble (Qwen2.5-Coder 3B, Qwen3 4B and 1.7B) sequentially loads browser-compatible weights and compares CAD-validated proposals; users can choose alternatives or a single model in AI setup. First use may download multiple GB. No paid services are required. Scoring checks positive geometry and explicit overall XYZ dimensions, not object recognition or certified engineering. Text2CAD, CAD-Coder and FutureCAD require conversion and execution adapters; they are not integrated. No live model benchmark has been run.

## v0.9.8 Image to Drawing
Upload a clear single-view line drawing, click Trace 2D drawing, inspect green outer boundary and red candidate openings, disable false openings, set outer width and thickness, then Build 3D. Use two known dimension endpoints to calibrate (mm/inch). Optional local OCR reads labels without automatically associating them. No GPU or API required for raster tracing. Closed circular holes become cylinders; other outlines are simplified polylines, not exact tangent arcs. Concentric outer lines may be boss/recess outlines and are not inferred as separate height features. Multiple views, photographs, hidden lines, tolerances, thickness and unknown depth are not automatically reconstructed. Dimensions and openings remain editable in the right panel. User-provided image is not committed.

## v0.9.9
Adaptive tracing compares up to 16 local CPU passes at different line darkness and gap repair settings. Prefers coherent outlines and stable openings without maximizing false annotation regions. Review contour alternatives before building. Manual threshold remains available. Not a guarantee of correct topology; use clean single-view drawings, especially when annotations overlap. No new API or model weights.

## v0.9.10
Analytic curve reconstruction of traced drawings. Fit full circles and bounded circular arcs; simplify near-collinear segments. Geometry uses Replicad circular arcs and exact cylinder cuts, with polygon fallback for unsupported fitting. User can disable arc fitting in trace and model parameters. Old saved projects without the curved flag retain polygon behavior. Fitted radii are estimates, not dimension constraints; tangency and multi-view depth remain unsupported. Synthetic rule calibration and held-out report in curve-calibration-report-0910.json; external dataset research in DRAWING-DATASETS.md.

## v0.9.11
Tangent straight-slot recognition uses full raster boundary samples, fits orientation and linked length/width/angle. Mathematical circles and capsules use analytic CAD curves. Manual recovery of missed openings with two/three clicks. No neural model training. Ambiguous annotations and unseen depth remain unresolved.

Precision drawing adds an exact capsule cut from linked parameters and a calibrated, conservative slot/ellipse comparison. See `drawing-benchmark-report-0911.json` for synthetic test metrics; these do not certify manufacturing accuracy. Manual corrections show live point markers and a cancel action.

## v0.9.12
Annotation-aware trace alternative with source-ink supported recovery of circles split by axes. Compare recognized geometry to legacy region union and allow switching. Conservatively preserve clear diagonal bevels instead of fitting an arc. This is a geometric heuristic, not general semantic segmentation; verify profiles and dimensions. No new API or model weights.

## v0.9.13
Nested interior contours are shown blue and retained as reference features, optionally converted to through cuts or adjustable-depth pockets. Single-view depth is unknown. Robust circle hypotheses require radial consensus, angular coverage and source ink. Small boundary detours are pruned only with source support. These are geometric heuristics, not a complete junction graph or semantic recognition model.

## v0.9.14 image precision
Fast 1000, High 2000 (default), Ultra 4000 maximum long side. Raster images are never enlarged; SVG is rendered as an image at the requested size, not parsed as native vectors. BMP browser decoding supported. 20 MB file limit, 40 MP source guard, 16 MP processing limit. Adaptive search at up to 1000 px, then one native-resolution refinement; fallback disclosed with actual processed size and alternatives. Optional contrast stretching. Logs source/selected/actual resolution and tracing duration. Larger images can still use significant memory and are not guaranteed more accurate; cropped, clear drawings recommended.

## 1.0.0-rc.1
Consolidated reliability candidate: filled silhouettes, polarity, source extent guard, more contours and holes, dimension candidates, independent cut-volume checks. See RELEASE-GATES-1.0.md for limitations.
