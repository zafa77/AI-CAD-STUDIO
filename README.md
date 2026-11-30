# AI CAD Studio

Browser-based multimodal parametric CAD research prototype for a master's dissertation.

## Goal
Convert Romanian or English natural-language requests and reference images into editable, dimensioned mechanical CAD solids. Use a deterministic geometry kernel, not AI-generated mesh geometry, for the engineering CAD workflow.

## Architecture
- Web UI: 3D viewport, prompt panel, image attachment, parameter editor, feature history.
- Multimodal AI adapter: text and image interpretation into a versioned, validated CAD specification. No arbitrary AI-generated code execution.
- Validation: units in mm, explicit missing/assumed values, dimensional and topology constraints.
- Geometry kernel: Replicad / OpenCascade.js (WebAssembly); use a web worker for expensive operations.
- Viewer: Three.js; tessellation is only for visualization and mesh exports.
- Exports: STEP for B-rep solids, OBJ/STL for tessellated meshes, JSON for editable project parameters.
- Hosting: GitHub Pages for the static research frontend; AI requests require a separate protected service or supported local model. Never commit API keys.

## Research scope
1. Establish a CAD kernel and manual parametric editor; test cylinders, washers, plates and spur gears.
2. Integrate real text-to-CAD via structured model output. Ask for clarification if required parameters are missing.
3. Integrate image-to-CAD: prioritize dimensioned technical drawings and then photographs with a scale reference or multiple views. Mark unknown or occluded geometry. A single unscaled photograph cannot establish true dimensions.
4. Add constrained AI-assisted edits and model history.
5. Evaluate with a held-out test set of mechanical components.

For gears, distinguish pitch and outside diameters; validate module, tooth count, pressure angle and bore. A standard unshifted external spur gear uses d=m*z and da=m*(z+2). An approximate tooth outline is not a validated manufacturing profile.

## Evaluation
Compare manual modeling and AI-assisted modeling on the same specified parts:
- generation time and time to an acceptable model;
- dimensional error in mm against reference measurements;
- valid solid/export success and independent STEP import in CATIA or FreeCAD;
- clarification count and correction count;
- image-based reconstruction accuracy, separating dimensioned drawings from unscaled photographs.

Record prompt, input type, ground truth, model/provider version, parameters, assumptions, validation result, elapsed time and export result. Report failures as well as successes. Do not claim manufacturing suitability without engineering verification.

## Status
Project initialization. The application, AI integration, deployment and empirical validation are not yet completed.

## Technical references
- https://replicad.pages.dev/docs/use-as-a-library/
- https://replicad.pages.dev/docs/api/classes/3DShape/
- https://ocjs.org/docs/about
