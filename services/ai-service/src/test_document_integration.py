import json
import io
import subprocess
import sys
import unittest
import zipfile
from pathlib import Path

worker = Path(__file__).with_name("document_worker.py")

def tiny_pdf():
    stream = b"BT /F1 18 Tf 30 100 Td (SNAP KNOWLEDGE) Tj ET"
    objects = [b"<< /Type /Catalog /Pages 2 0 R >>",
               b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
               b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 150] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
               b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
               b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream"]
    out = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for i, obj in enumerate(objects, 1):
        offsets.append(len(out))
        out.extend(str(i).encode() + b" 0 obj\n" + obj + b"\nendobj\n")
    xref = len(out)
    out.extend(b"xref\n0 6\n0000000000 65535 f \n")
    for offset in offsets[1:]:
        out.extend(f"{offset:010d} 00000 n \n".encode())
    out.extend(f"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode())
    return bytes(out)

class WorkerIntegration(unittest.TestCase):
    def test_real_pdf(self):
        r = subprocess.run([sys.executable, str(worker), "pdf"], input=tiny_pdf(), capture_output=True, check=True)
        self.assertIn("SNAP KNOWLEDGE", json.loads(r.stdout)["text"])

    def test_real_docx_archive(self):
        out = io.BytesIO()
        with zipfile.ZipFile(out, "w") as archive:
            archive.writestr("word/document.xml", '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>SNAP KNOWLEDGE</w:t></w:r></w:p></w:body></w:document>')
        r = subprocess.run([sys.executable, str(worker), "docx"], input=out.getvalue(), capture_output=True, check=True)
        self.assertEqual(json.loads(r.stdout)["text"], "SNAP KNOWLEDGE")

if __name__ == "__main__":
    unittest.main()
