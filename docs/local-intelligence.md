# Phase 10 — Optional local intelligence

Two host-local CPU engines: Tesseract English OCR and ONNX Model Zoo MobileNetV2 (ImageNet 1,000-category single-image classification). Both execute on the backend computer, not the Android device. The existing browser shape model remains separate. No automatic cloud fallback. No paid API required.

## Install on the host (Python 3.11)
Install Tesseract 5 and English language data using your OS package manager; on Ubuntu/Debian: `sudo apt-get install tesseract-ocr tesseract-ocr-eng`. On Windows install Tesseract and ensure its executable is on PATH. Then from repo root:
```sh
python -m venv .snap-venv
# Activate your virtual environment, then:
python -m pip install -r services/ai-service/src/analysis/local-requirements.txt
python services/ai-service/src/analysis/setup_models.py .snap-models
```
The setup downloads approximately 14 MB of model weights and labels from the official model zoo. The model SHA-256 is verified against the published Hugging Face value; label format and count are validated (labels are not cryptographically pinned). No downloads during inference. OCR alone does not require MobileNet weights.

PowerShell:
```powershell
$env:SNAP_LOCAL_PYTHON = (Resolve-Path .snap-venv/Scripts/python.exe).Path
$env:SNAP_MODEL_DIR = (Resolve-Path .snap-models).Path
node services/ai-service/server.mjs
```
Linux/macOS:
```sh
SNAP_LOCAL_PYTHON="$PWD/.snap-venv/bin/python" SNAP_MODEL_DIR="$PWD/.snap-models" node services/ai-service/server.mjs
```
Start Next.js or Android using existing instructions. Select the processing engine in Vision. The private Docker stack continues to support metadata/cloud vision; optional Python/model dependencies are not included in its image. Health capability flags indicate configuration, not successful engine initialization.

## Behavior
- Metadata: header validation only.
- OCR: English printed text, capped at 8,000 characters. No layout reconstruction, PDFs, translation or handwriting guarantees.
- Classification: 224x224 RGB center crop, normalization, ONNX CPU inference, top five softmax scores. The fixed 35% top-score threshold is an uncalibrated abstention heuristic; this is not object detection or reliable open-world recognition. No custom fine-tuning.
- Cloud: explicit per-request consent and configured provider required. Older clients retain the previous consent-based behavior.
- Worker reads bytes over stdin, restricts dimensions to 16 MP, rejects animated images, decodes locally with Pillow, limits CPU threads, input/output and timeout. No application-level image storage; runtime/OS memory may retain data. Local results can be remembered in session only by opt-in. Questions are used only in cloud mode. OCR text is untrusted data, never executable instructions.

## Verification
Backend tests verify route selection and no automatic cloud calls. CI installs the real runtimes, verifies model weights, generates a printed English fixture and checks OCR character error rate (maximum 10% on one fixture) and actual classification output. This is a smoke test, not a real-world accuracy benchmark. No live provider requests, no native mobile inference or multimodal image chat yet.

## Sources
- https://huggingface.co/onnxmodelzoo/mobilenetv2-12 — Apache-2.0 model, preprocessing and ImageNet classes.
- https://huggingface.co/onnxmodelzoo/mobilenetv2-12/blob/main/mobilenetv2-12.onnx — published SHA-256.
- https://tesseract-ocr.github.io/tessdoc/Command-Line-Usage — OCR command-line interface.
