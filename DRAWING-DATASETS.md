# Drawing reconstruction data sources

Reviewed public dataset descriptions, not downloaded or trained on them in this release.

- SketchGraphs (15M sketches): https://princetonlips.github.io/SketchGraphs/ . Underlying Onshape terms need review.
- DeepCAD (178,238 sequences): https://github.com/rundiwu/DeepCAD . Upstream rights need review.
- Drawing2CAD (paired engineering SVG and CAD sequences from DeepCAD): https://github.com/lllssc/Drawing2CAD . Multi-view source.
- Autodesk Zero-to-CAD 1M (synthetic executable CAD, Apache 2.0, roughly 349 GB): https://huggingface.co/datasets/ADSKAILab/Zero-To-CAD-1m . 100K subset: https://huggingface.co/datasets/ADSKAILab/Zero-To-CAD-100k . Pretrained visual model: https://huggingface.co/ADSKAILab/Zero-To-CAD-Qwen3-VL-2B . Browser conversion/inference untested.

Current release calibrates a lightweight arc acceptance rule on procedural, labelled segments only. Separate random seeds for training and held-out examples. Not full drawing-level ML. Run `node curve-calibration-run-0910.mjs` to reproduce. No user images or downloaded third-party data committed.
