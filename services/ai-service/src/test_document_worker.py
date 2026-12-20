import io
import unittest
import zipfile
from document_worker import extract_docx

def fixture(xml):
    target = io.BytesIO()
    with zipfile.ZipFile(target, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("word/document.xml", xml)
    return target.getvalue()

class DocxTests(unittest.TestCase):
    def test_extract_paragraphs(self):
        text, _ = extract_docx(fixture('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>TCP</w:t></w:r></w:p><w:p><w:r><w:t>Reliable</w:t></w:r></w:p></w:body></w:document>'))
        self.assertEqual(text, "TCP\nReliable")

    def test_reject_dtd_and_excessive_xml(self):
        for xml in ['<!DOCTYPE doc><doc/>', '<doc>' + 'x' * (1024 * 1024) + '</doc>']:
            with self.assertRaises(ValueError):
                extract_docx(fixture(xml))

if __name__ == "__main__":
    unittest.main()
