# AI CAD Studio — v0.6 preview
A browser-based, multimodal, parametric CAD research prototype for a master's dissertation. Original Design Lab interface with student challenges, geometry viewport, editable dimensions, revision history and experiment logs.

## Publish the web app (no installation)
1. Open https://github.com/zafa77/AI-CAD-STUDIO/settings/pages
2. Under Build and deployment select Deploy from a branch, main, / (root), Save.
3. After GitHub reports deployment complete, use https://zafa77.github.io/AI-CAD-STUDIO/ and share the link. The app uses pinned external CDN dependencies and WebGL; use a recent desktop browser and an internet connection.
4. Check the Actions tab for the CAD audit workflow if present. A successful Pages deployment does not establish CAD correctness.

## Included
Six parametric templates: spur gear, plate, cylinder/shaft, washer, flange, block. Local deterministic RO/EN parser (not an LLM), actual AI integration adapter, image attachment, parameter validation, CAD worker using Replicad/OpenCascade WASM, Three.js viewport, STEP/OBJ/STL downloads, JSON project history, student lab and experiment log. The gear's involute flank is sampled and root/tip are approximate; not a certified manufacturing gear. No arbitrary geometry generation, imported STEP editing or general free-form 3D reconstruction yet.

## Connect real multimodal AI
The Pages frontend has no secrets or backend. Deploy ai/worker.mjs with a Cloudflare Workers account using the included Wrangler config (from the repo root, after npm install):
- npx wrangler secret put OPENAI_API_KEY
- npx wrangler secret put TESTER_TOKEN
- Set OPENAI_MODEL in wrangler.toml to an available vision-capable OpenAI chat-completions model supporting JSON output. Set ALLOWED_ORIGIN to your Pages origin (no trailing slash).
- npx wrangler deploy
- In the app, select AI setup and enter the deployed HTTPS endpoint and the tester token. Share the token privately with authorized testers. The provider key stays server-side. Do not share production secrets. Configure provider spend limits and rate limits before wider testing; tokens can incur costs and should be rotated. The worker is a reference implementation, not a hardened public SaaS backend. It is not deployed or tested against a live provider yet.
- For Image mode, attach a JPEG/PNG/WebP under 5 MB. Only send non-sensitive images. For an unscaled image or hidden geometry the assistant should ask for measurements. A model is generated only for one of the six supported types with validated parameters.

## Run locally
Serve this directory over HTTP (e.g. python -m http.server 8000). Open http://localhost:8000. Do not open index.html via file://.
Run node test.mjs. For browser tests run npm install, npx playwright install chromium, node smoke.mjs. The smoke test uses a mock AI response; live multimodal accuracy requires real provider evaluation.

## Dissertation evaluation
Compare traditional CATIA modeling with this tool on the same held-out mechanical parts. Record time to acceptable model, dimensional error against independently measured reference dimensions, solid/export success and independent STEP import, clarification count, correction count, and image reconstruction accuracy separated by image type. Save experiment logs with consent; logs contain prompts and dimensions, not image bytes. Report failures as well as successes. Verify gear geometry, material, tolerance and engineering suitability independently. Do not treat mesh extents as a certified dimensional inspection.

## Status
Code preview, not a verified production release. See AUDIT.md for executed checks and outstanding validations. The browser test is supplied but was not executed in the development environment; network access to npm/CDNs was unavailable. No claim that STEP imported successfully in CATIA, AI provider requests succeed, or Pages is live.

## Dependencies
Replicad and OpenCascade.js: https://replicad.pages.dev/docs/use-as-a-library/ — Replicad MIT, replicad-opencascadejs LGPL-2.1-only (OCCT exception applies to OCCT).
Three.js: https://threejs.org/ — MIT.
External dependencies are loaded from their pinned CDN packages; review upstream license notices before redistribution. Playwright and Wrangler are development tools.
