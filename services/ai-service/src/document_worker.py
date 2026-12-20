"""Bounded text extraction for trusted local documents. No remote calls."""
import json
import io
import zipfile
import xml.etree.ElementTree as ET
import subprocess
import sys

MAX_BYTES = 2 * 1024 * 1024
MAX_CHARS = 60000

def extract_pdf(data):
    # A bounded page range; no password, URL or user-controlled command arguments.
    # Limit parser address space and CPU on supported POSIX hosts.
    if sys.platform.startswith('linux'):
        import resource
        resource.setrlimit(resource.RLIMIT_AS, (256 * 1024 * 1024, 256 * 1024 * 1024))
        resource.setrlimit(resource.RLIMIT_CPU, (10, 12))
    result = subprocess.run(["pdftotext", "-f", "1", "-l", "30", "-enc", "UTF-8", "-layout", "-", "-"],
                            input=data, capture_output=True, timeout=12, check=True)
    if len(result.stdout) > MAX_CHARS * 4:
        raise ValueError('PDF output limit')
    return result.stdout.decode("utf-8", errors="strict"), "PDF pages 1–30 only; scanned pages require OCR."

def extract_docx(data):
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        entries = archive.infolist()
        if len(entries) > 200 or sum(x.file_size for x in entries) > 12 * 1024 * 1024:
            raise ValueError("archive expansion limit")
        if len({x.filename for x in entries}) != len(entries):
            raise ValueError("duplicate archive names")
        info = archive.getinfo("word/document.xml")
        if info.file_size > 1024 * 1024 or info.flag_bits & 1:
            raise ValueError("XML limit")
        with archive.open(info) as stream:
            xml = stream.read(1024 * 1024 + 1)
        # Only UTF-8 XML, never resolve DTDs/entities, never extract archive paths.
        if len(xml) > 1024 * 1024:
            raise ValueError('XML output limit')
        decoded = xml.decode("utf-8-sig")
        if "\x00" in decoded or "<!DOCTYPE" in decoded.upper() or "<!ENTITY" in decoded.upper():
            raise ValueError("unsupported XML")
        root = ET.fromstring(decoded)
        ns = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
        paragraphs = []
        for paragraph in root.iter(ns + "p"):
            paragraphs.append("".join(node.text or "" for node in paragraph.iter(ns + "t")))
        return "\n".join(paragraphs), "DOCX main document paragraphs only; formatting, images and attachments are omitted."

def main():
    data = sys.stdin.buffer.read(MAX_BYTES + 1)
    if not data or len(data) > MAX_BYTES:
        raise ValueError("document limit")
    if sys.argv[1] == "pdf" and data.startswith(b"%PDF-"):
        text, notice = extract_pdf(data)
    elif sys.argv[1] == "docx" and data.startswith(b"PK\x03\x04"):
        text, notice = extract_docx(data)
    else:
        raise ValueError("unsupported document")
    text = text.replace("\x0c", "\n\n").replace("\x00", "").strip()
    if not text or len(text.encode("utf-16-le")) // 2 > MAX_CHARS:
        raise ValueError("extracted text limit")
    print(json.dumps({"text": text, "notice": notice}, ensure_ascii=True))

if __name__ == "__main__":
    try:
        main()
    except Exception:
        sys.exit(1)
