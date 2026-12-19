"""Explicit provisioning only; no automatic downloads during inference."""
import hashlib
import pathlib
import re
import urllib.request
import sys
from local_worker import SHA256

root = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ".snap-models")
root.mkdir(parents=True, exist_ok=True)
def download(url, name, limit, validate):
    dest = root / name
    if dest.exists():
        validate(dest.read_bytes())
        print("Verified existing", name)
        return
    with urllib.request.urlopen(url, timeout=60) as response:
        data = response.read(limit + 1)
    if len(data) > limit:
        raise ValueError("Download exceeds expected size")
    validate(data)
    temp = dest.with_suffix(dest.suffix + ".part")
    temp.write_bytes(data)
    temp.replace(dest)
    print("Installed", name)
def model(data):
    if hashlib.sha256(data).hexdigest() != SHA256:
        raise ValueError("MobileNetV2 checksum mismatch")
def labels(data):
    lines = data.decode("utf-8").splitlines()
    if len(lines) != 1000 or any(not re.match(r"^n\d{8} .+", line) for line in lines):
        raise ValueError("Unexpected label format")
download("https://huggingface.co/onnxmodelzoo/mobilenetv2-12/resolve/main/mobilenetv2-12.onnx", "mobilenetv2-12.onnx", 20_000_000, model)
download("https://raw.githubusercontent.com/onnx/models/main/validated/vision/classification/synset.txt", "synset.txt", 200_000, labels)
