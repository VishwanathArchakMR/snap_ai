"""Bounded text extraction for trusted local documents. No remote calls."""
import json
import subprocess
import sys

MAX_BYTES = 2 * 1024 * 1024
MAX_CHARS = 60000

def extract_pdf(data):
    # A bounded page range; no password, URL or user-controlled command arguments.
    result = subprocess.run(["pdftotext", "-f", "1", "-l", "30", "-enc", "UTF-8", "-layout", "-", "-"],
                            input=data, capture_output=True, timeout=12, check=True)
    return result.stdout.decode("utf-8", errors="strict"), "PDF pages 1–30 only; scanned pages require OCR."

def main():
    data = sys.stdin.buffer.read(MAX_BYTES + 1)
    if not data or len(data) > MAX_BYTES:
        raise ValueError("document limit")
    if sys.argv[1] != "pdf" or not data.startswith(b"%PDF-"):
        raise ValueError("unsupported document")
    text, notice = extract_pdf(data)
    text = text.replace("\x0c", "\n\n").replace("\x00", "").strip()
    if not text or len(text.encode("utf-16-le")) // 2 > MAX_CHARS:
        raise ValueError("extracted text limit")
    print(json.dumps({"text": text, "notice": notice}, ensure_ascii=True))

if __name__ == "__main__":
    try:
        main()
    except Exception:
        sys.exit(1)
