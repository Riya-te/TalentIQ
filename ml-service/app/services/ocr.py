import os
import shutil
import tempfile
from typing import List, Tuple

MAX_OCR_PAGES = int(os.getenv("MAX_OCR_PAGES", "10"))
MAX_OCR_FILE_BYTES = int(os.getenv("MAX_OCR_FILE_MB", "5")) * 1024 * 1024
OCR_TIMEOUT_SECONDS = int(os.getenv("OCR_TIMEOUT_SECONDS", "30"))
OCR_DPI = 200


def is_ocr_available() -> bool:
    """Checks that both Tesseract and Poppler (pdftoppm) binaries and Python wrappers exist."""
    if not shutil.which("tesseract") or not shutil.which("pdftoppm"):
        return False
    try:
        import pdf2image  # noqa: F401
        import pytesseract  # noqa: F401
        return True
    except ImportError:
        return False


def run_ocr_on_pdf_bytes(content: bytes) -> Tuple[str, List[str], bool]:
    """
    Runs English Tesseract OCR on a scanned/image-only PDF using strict page, size,
    DPI, and timeout limits inside an automatically cleaned temporary directory.
    Returns (extracted_text, warnings, ocr_available).
    """
    if len(content) > MAX_OCR_FILE_BYTES:
        return "", ["PDF exceeds the OCR file-size limit."], True

    if not is_ocr_available():
        return (
            "",
            [
                "OCR dependencies (tesseract-ocr, poppler-utils, pytesseract, pdf2image) "
                "are not installed in the ML service environment."
            ],
            False,
        )

    from pdf2image import convert_from_path
    import pytesseract

    warnings: List[str] = []
    texts: List[str] = []

    with tempfile.TemporaryDirectory(prefix="talentiq-ocr-") as temp_dir:
        pdf_path = os.path.join(temp_dir, "resume.pdf")
        with open(pdf_path, "wb") as handle:
            handle.write(content)

        try:
            images = convert_from_path(
                pdf_path,
                dpi=OCR_DPI,
                first_page=1,
                last_page=MAX_OCR_PAGES,
                output_folder=temp_dir,
            )
        except Exception:
            return (
                "",
                ["OCR failed to render pages from this PDF. The file may be corrupted or encrypted."],
                True,
            )

        if not images:
            return "", ["OCR found no renderable pages in this PDF."], True

        for page_img in images[:MAX_OCR_PAGES]:
            try:
                page_text = pytesseract.image_to_string(
                    page_img,
                    lang="eng",
                    config="--psm 3",
                    timeout=OCR_TIMEOUT_SECONDS,
                )
                if page_text and page_text.strip():
                    texts.append(page_text.strip())
            except RuntimeError:
                warnings.append("OCR timed out on one or more PDF pages.")
            except Exception:
                warnings.append("OCR encountered an error reading one or more PDF pages.")
            finally:
                page_img.close()

    combined = "\n".join(texts).strip()
    words = combined.split()
    if len(words) == 0:
        warnings.append("OCR completed but detected no readable English text.")
    elif len(words) < 25:
        warnings.append("OCR extracted very few words; low scan resolution may reduce accuracy.")

    return combined, warnings, True
