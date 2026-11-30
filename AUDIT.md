# Development audit

## v0.1–0.2 — parameter model
14 deterministic assertions executed in the assistant's JS runtime; all passed. Covers six defaults, range and overlap rejection, sampled gear profile, Romanian prompt, incomplete prompt, edit and diameter conversion. This is not a CAD-kernel or browser test.

## v0.3–0.5 — interface, kernel and export
Static inspection: unique HTML IDs, all literal JS element references resolve, all three export controls are wired. JavaScript syntax checked in isolated runtime if supported. Geometry API reviewed against Replicad docs. Worker, CDN, WebGL, actual solid validity and STEP import not executed in this environment (network disabled). No claim of browser or manufacturing validation.
