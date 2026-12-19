"""Opt-in, CPU-only local image inference. Reads image bytes from stdin."""
import hashlib
import io
import json
import shutil
import subprocess
import sys
import time
from pathlib import Path

SHA256 = "c0c3f76d93fa3fd6580652a45618618a220fced18babf65774ed169de0432ad5"

def decode(raw):
    from PIL import Image, ImageOps
    Image.MAX_IMAGE_PIXELS = 16_000_000
    with Image.open(io.BytesIO(raw), formats=["PNG", "JPEG"]) as im:
        if im.width * im.height > 16_000_000 or getattr(im, "n_frames", 1) != 1:
            raise ValueError("unsupported image")
        im.load()
        return ImageOps.exif_transpose(im).convert("RGB")

def ocr(image):
    executable = shutil.which("tesseract")
    if not executable:
        raise RuntimeError("missing tesseract")
    image.thumbnail((2400, 2400))
    buf = io.BytesIO()
    image.save(buf, format="PNG")
    result = subprocess.run([executable, "stdin", "stdout", "-l", "eng", "--psm", "3"],
                            input=buf.getvalue(), capture_output=True, timeout=15, check=True)
    return {"text": result.stdout.decode("utf-8", errors="replace").strip()[:8000]}

def classify(image, root):
    import numpy as np
    import onnxruntime as ort
    from PIL import ImageOps, Image
    path = root / "mobilenetv2-12.onnx"
    if path.stat().st_size > 20_000_000 or hashlib.sha256(path.read_bytes()).hexdigest() != SHA256:
        raise RuntimeError("unexpected model digest")
    label_path = root / "synset.txt"
    if label_path.stat().st_size > 200_000:
        raise RuntimeError("invalid labels")
    labels = [line.strip().split(" ", 1)[1] for line in label_path.read_text(encoding="utf-8").splitlines() if line.strip()]
    if len(labels) != 1000 or any(len(x) > 250 for x in labels):
        raise RuntimeError("invalid labels")
    resized = ImageOps.fit(image, (224, 224), method=Image.Resampling.BILINEAR)
    x = np.asarray(resized, dtype=np.float32) / 255.0
    x = (x - np.array([0.485, 0.456, 0.406], dtype=np.float32)) / np.array([0.229, 0.224, 0.225], dtype=np.float32)
    x = np.ascontiguousarray(x.transpose(2, 0, 1)[None, ...])
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 2
    opts.inter_op_num_threads = 1
    session = ort.InferenceSession(str(path), sess_options=opts, providers=["CPUExecutionProvider"])
    scores = np.asarray(session.run(None, {session.get_inputs()[0].name: x})[0]).reshape(-1)
    if scores.size != 1000 or not np.isfinite(scores).all():
        raise RuntimeError("invalid model output")
    exp = np.exp(scores - scores.max())
    probabilities = exp / exp.sum()
    top = np.argsort(-probabilities)[:5]
    return {"predictions": [{"label": labels[i], "score": float(probabilities[i])} for i in top]}

def main():
    start = time.perf_counter()
    raw = sys.stdin.buffer.read(5 * 1024 * 1024 + 1)
    if len(raw) > 5 * 1024 * 1024:
        print(json.dumps({"error": "invalid_image"}))
        return 1
    try:
        image = decode(raw)
    except ImportError:
        print(json.dumps({"error": "unavailable"}))
        return 1
    except Exception:
        print(json.dumps({"error": "invalid_image"}))
        return 1
    try:
        engine = sys.argv[1]
        if engine == "ocr":
            output = ocr(image)
        elif engine == "classification":
            output = classify(image, Path(sys.argv[2]))
        else:
            raise ValueError("unknown engine")
        output["elapsedMs"] = round((time.perf_counter() - start) * 1000)
        print(json.dumps(output, ensure_ascii=True))
        return 0
    except Exception:
        print(json.dumps({"error": "unavailable"}))
        return 1

if __name__ == "__main__":
    sys.exit(main())
