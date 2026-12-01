# Development audit

## v0.1–0.2 — parameter model
14 deterministic assertions executed in the assistant's JS runtime; all passed. Covers six defaults, range and overlap rejection, sampled gear profile, Romanian prompt, incomplete prompt, edit and diameter conversion. This is not a CAD-kernel or browser test.

## v0.3–0.5 — interface, kernel and export
Static inspection: unique HTML IDs, all literal JS element references resolve, all three export controls are wired. JavaScript syntax checked in isolated runtime if supported. Geometry API reviewed against Replicad docs. Worker, CDN, WebGL, actual solid validity and STEP import not executed in this environment (network disabled). No claim of browser or manufacturing validation.

## v0.6 — AI adapter, project history and release audit
8 additional isolated JS assertions executed and passed: negative values, unsupported operations, unsupported edits, unsupported plate hole count, Romanian prompt, dimension edit, gear diameter conversion and sampled polygon area/radii. The local parser is explicitly labeled rule-based.
Static source inspection: token kept in session memory, server-side API key, exact allowed origin, bounded prompt/image sizes, no executable AI output, allowlisted specification and server/client validation, user-initiated image sending. This is not a security penetration test.
Added project history restoration, AI disconnect and status feedback, dirty-state save guard, student exercises, experiment log, and reference AI worker. The AI backend requires separate deployment and secrets. Real model/vision accuracy is not tested.
Added executable Playwright smoke test for six shapes, editing, exports, undo/redo, image upload and mocked AI response. NOT RUN here: npm DNS unavailable; browser runtime, CDN loading and WebGL must be checked. Independent CATIA/FreeCAD STEP import and dimensional comparison are still required.
Release gate: publish Pages via Settings; verify browser smoke and live AI; test with at least two independent users; independently import STEP and measure. Do not label v0.6 as fully validated until these checks pass.

## Final re-read and mocked service audit
Re-fetched committed files from main. All 19 persisted deterministic tests passed, and app/kernel/backend parsed successfully. Seven mocked backend checks: reject unauthorized: PASS; reject unrelated origin: PASS; CORS preflight: PASS; image data delivered to mock provider: PASS; invalid geometry rejected: PASS; model clarification passed through: PASS; reject arbitrary output keys: PASS. These use no real AI provider or network; the browser smoke workflow is committed but no completed run was available from the connector. Pages settings must be enabled manually.

## v0.7 — free local inference and composable features
32/32 deterministic assertions passed in JS runtime; 4/4 additional AI JSON parsing checks passed (cone, question, custom features, invalid dimensions). Static syntax and HTML ID checks passed. Added actual local Qwen text and SmolVLM vision adapters, not a remote paid service; first-run model download, WebGPU/CPU compatibility and inference quality not executed here. Image observations require user review, explicit dimensions and proposal acceptance. Added cone/frustum via XZ profile revolution, sphere and sequential boolean features; new kernel geometry and STEP exports need real browser testing. Updated smoke harness. No claim of arbitrary geometry or fully accurate image reconstruction.

Final pass: 34/34 deterministic assertions passed, including composite prompts routed away from simple parser; locked mode/template controls during inference; static app syntax passed. AI model download/inference and actual cone/boolean solid construction still not independently tested. No paid API in active client.

## v0.7.1 — cache isolation
User screenshot reported 'No shape generated' after a cone command. Current v0.7 source routes cone to revolve, while the older kernel returns that generic error for unsupported shapes. Mixed cached modules or partially published commits are plausible; exact deployed response not independently retrieved. Published versioned module graph atomically with version handshake. All 34 deterministic tests and 11 mocked CAD dispatch checks passed; syntax and version graph checked. Mock CAD dispatch tests do not establish true solid construction or STEP validity. Browser test still needed; CDN DNS unavailable in local environment.

## v0.7.2 — responsiveness and unsupported AI output
User screenshot independently demonstrates cone built in 16 ms, and local AI model download followed by invalid specification on egg prompt. Added ovoid/ellipsoid via two cubic Bézier segments and revolve; profiles are approximate organic geometry, not reconstruction. 42/42 deterministic assertions passed; 5/5 AI parser checks passed. Static syntax, HTML IDs and removal of perpetual render loop verified. Actual ovoid CAD construction, GPU/CPU performance and live AI repair not run here. On-demand rendering, explicit opt-in for AI download in Auto mode, 45-second idle worker release, throttled progress and single-threaded CPU added. No paid API. Audit workflow retains manual and PR triggers; push trigger removed to reduce unwanted notification email.

## v0.7.3 — intent isolation and rejection
Screenshots show user asks for cube and Qwen returns a cone 3 × 4 mm. Added explicit cube geometry, always deterministic routing for recognized valid briefs, no prior geometry for new AI requests, typed intent validation before proposal and acceptance, stale proposal invalidation when input changes, shorter AI prompt without cone example. 57/57 deterministic assertions passed including exact user typo, equal edge, contradictory shape/edge and missing cut rejection. Mock CAD dispatch verified cube draws 30 × 30 and extrudes 30. Static source syntax and ID binding checks passed. Optional 1.5B model available without API, not benchmarked and larger download; still experimental. Browser smoke regression added but not executed here. Unknown complex prompts cannot be semantically guaranteed by the guard; no claim of general text-to-CAD quality.

## v0.7.4 — independent bodies
Screenshot confirms single cube now built, but plural request failed. Added repeat intent for multiple primitive types with count and spacing, independent body operations and compound generation, per-body editing. 69/69 deterministic assertions passed; mock compound dispatcher produced two separated 50 mm boxes. Syntax checked. Live Replicad compound geometry, individual position edits and STEP import not executed here. Browser regression supplied. No paid API.

## v0.8.0 — generative graph
88/88 deterministic assertions passed in JS runtime; 4/4 example graph dispatches passed against mocked CAD adapter. Static JS syntax and DOM references passed. Added WebLLM constrained JSON planner and bounded 3-attempt correction loop with non-committing CAD preflight, geometry extents/volume checks and optional BRepCheck analyzer. Reference examples are hand-authored regression inputs. Real Replicad/OCCT advanced operations, topology binding availability, actual WebGPU inference, performance, STEP export/reimport remain unverified: external CDN DNS failed in local container. No paid API. Manual/PR audit trigger retained. Do not treat mock tests as actual solids.

## v0.9 release candidate — release held
96/96 deterministic assertions passed; static syntax and ID checks passed. Native CadQuery/OCCT independently generated 7 solids (cube, two cubes, cone, sampled gear, L bracket, stepped shaft, enclosure); each passed BRepCheck, dimensions within 0.05 mm, expected volume, body count and STEP reimport. Native reference is not the JS implementation. Browser CDN DNS blocked locally; CI screenshots and real browser tests requested before release. Local AI recovery is unverified with live model. Cloud adapter not deployed or live tested. Do not merge until browser checks pass; AI tests still required separately.

CI run 46455071143: 96/96 Node tests and JS syntax passed. Chromium installation failed because Playwright 1.51.1 does not support ubuntu-26.04, so browser test was skipped. Pin runner to ubuntu-24.04; no release.

CI run 46455288785: Chromium successfully executed actual browser CAD regression through gear, simple models, compound of two cubes, edits and STEP/OBJ/STL downloads. Test assertion expected wrong formatting for 100 mm dimension; app reported correct 100 × 50 × 12 mm. Captures inspected; viewport was clipped by long sidebars. Fixed independent desktop sidebar scroll and strengthened browser checks including simulated provider with real CAD preflight (not real inference). Candidate not released.

## v0.9.1 candidate
104/104 deterministic assertions passed; browser tests added for independent selection, color, rigid translation/rotation, actual pointer drag, undo/redo and project/geometry export. Real CI results required before promotion. Local AI live inference and configured Cloud still not validated.

CI run 46460335343 passed all 104 logical tests and Chromium regression with actual click selection, axis drag, numerical rotation, undo/redo, color and project/export. Independently reimported exported placed.step using CadQuery/OCCT: 2 valid solids, total 250000 mm³, second body rotated 45° and centered at (90.58765,15,25) mm; OBJ extents agree within 0.00001 mm. Increased gizmo size after inspecting real screenshots and added actual rotation-ring drag regression. Color is stored in project JSON only.

## v0.9.2 candidate
114/114 deterministic assertions passed including reported car request, compact decoding, incomplete JSON, output truncation, references and retry budget. Actual browser car construction/export test added. Live LLM output not validated; no claim of general generation reliability.

## v0.9.3 candidate
121/121 deterministic assertions passed. Browser audit expanded to verify automatic replacement after text AI preflight with mocked provider, reported rhombus request replacing previous gear, STEP export, and labeled clarification. Live AI inference remains experimental.

## v0.9.4 candidate
Added deletion of selected body or full solid, true empty workspace with kernel clear, history restoration and empty-project persistence. Browser audit required.

## v0.9.5 candidate
130/130 deterministic tests passed. Demo-first text flow, default missing supported dimensions, automatic AI for unknown objects, bounded retry of clarification, linked dimensions and collapsed JSON. Browser audit required; live LLM unverified.

## v0.9.6 candidate
Text-only schema forbids clarification and requires nonempty CAD steps. External AI import is an explicit fallback (not local inference); new helmet and spool plans test unseen geometries without new templates. Live neural inference and cloud not verified. Browser audit required.

## v0.9.7 candidate
Flat operation vectors eliminate extraneous `points` fields; fixed Qwen3 extra_body.enable_thinking option; local sequential ensemble of existing WebLLM models, measured geometry checks and candidate inspection. No dedicated CAD-specialist weights or neural inference validated. Browser regression uses mock local worker and actual CAD solids.

## v0.9.8 candidate
Generic closed-region raster tracing, contour simplification, circular cut recognition, optional local Tesseract OCR, manual scale calibration, persistent numerical drawing parameters and STEP build. Browser audit uses a synthetic raster; source user drawing not published. OCR accuracy and non-orthographic photos are not certified.

## v0.9.9 candidate
Adaptive multi-threshold contour tracing, bounded pre-flood gap repair, agreement-based silhouette selection, user-selectable alternatives and manual mode. Tests use synthetic low-contrast drawings; screenshot crop tested locally, not committed. OCR and exact arcs unchanged.

## v0.9.10 candidate
Analytic arc fit calibrated on 100,000 synthetic labelled curve segments, independently evaluated on 20,000 segments. Not full drawing-level ML training. Browser audit checks actual STEP circular outer curves on a capsule without holes. External public datasets reviewed only. Exact dimensions, tangent constraints and arbitrary 3D reconstruction remain out of scope.

## v0.9.11 candidate
Rotated capsule fitting and manual opening recovery. Browser gate includes actual clicking and CAD rebuild. Synthetic reference geometry is not neural training.

### Precision drawing benchmark
Reproducible synthetic benchmark: `node drawing-benchmark-run-0911.mjs`. Measured 48 complete test drawings and 192 classification drawings. Calibration (96) and evaluation (96) use separate index ranges and raster offsets; not an external real-world dataset. See `drawing-benchmark-report-0911.json`. Slot fitting thresholds selected using the calibration set; evaluation is descriptive, not a guarantee of field accuracy. Geometry selection now classifies only selected trace and alternatives, not all contrast passes.

## v0.9.12 candidate
Root cause: unconditional union of enclosed regions turns extension-line cells into material; centerline intersections split round holes into several white components; arc minimization can absorb diagonal bevel edges. Outline-first alternative preserves dominant region plus recognizable adjacent lobes, groups nearby fragments only when circle residual, area and source ink support agree, compares evidence against the previous trace, and retains alternatives. Explicit conservative bevel preservation. Synthetic annotated fixture local logic test: old 8 openings / 0 circles / notch filled; new 2 openings / 2 circles / notch clear. Tests of arbitrary real annotations remain limited; no automatic OCR-to-dimension linking or 3D chamfer inference. User images not committed.

## v0.9.13 candidate
New uploaded 623x465 drawing independently inspected with OpenCV: nested region with triangle, three circular openings and leader intersections; former smallest-enclosed-cell filter discards nested parent. Preserve repeated nested profiles as explicit reference/optional pocket; robust angular/radial circle consensus and conservative source-supported short detour pruning. Depth unknown; no automatic pocket semantics claimed. Synthetic fixture regression and browser CAD pocket export required. User image not committed.

Nested fixture initially exposed a selection regression: the outline-first candidate selected the enclosed pocket instead of the full silhouette. Hierarchy guard prevents substituting an interior boundary for an established outer profile. Retest required.

## v0.9.14 candidate
Resolution modes, explicit effective resolution and latency, safe image-only SVG rasterization, BMP admission, optional contrast normalization, bounded single full-resolution pass after coarse search. Raster upscaling disabled. Browser regression requires actual high/ultra resolution SVG trace and CAD build. No native vector parser, no automatic annotation removal guarantee or device memory benchmark.

## 1.0.0-rc.1
Addresses measured gross failures and cut-volume verification. See RELEASE-GATES-1.0.md; full 1.0 scope is not complete. CI required.

RC1 first audit: 189/190 logic checks; dimension regexp escaped incorrectly, corrected. Added strict opt-in native SVG subset and separate regression; no arbitrary SVG/PDF/DXF claim.
