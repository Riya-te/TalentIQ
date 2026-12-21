import io
import re
from typing import Dict, List, Optional, Tuple

from docx import Document
from pypdf import PdfReader

from app.schemas.resume import (
    EducationItem,
    ExperienceItem,
    ExtractedResumeData,
    ProjectItem,
)
from app.services.ocr import run_ocr_on_pdf_bytes
from app.services.skills import extract_skills

OCR_MIN_WORDS = 15

SECTION_PATTERNS = [
    ("skills", re.compile(r"^(?:technical\s+)?(?:skills|technologies|tech\s+stack|tools(?:\s*&\s*technologies)?)\s*:?$", re.I)),
    ("experience", re.compile(r"^(?:work\s+|professional\s+)?(?:experience|internships?)\s*:?$", re.I)),
    ("projects", re.compile(r"^(?:selected\s+|personal\s+|academic\s+)?projects?\s*:?$", re.I)),
    ("education", re.compile(r"^(?:education|academics|qualifications)\s*:?$", re.I)),
    ("certifications", re.compile(r"^(?:certifications?|licenses?|courses?)\s*:?$", re.I)),
    ("achievements", re.compile(r"^(?:achievements?|awards?|honors?)\s*:?$", re.I)),
]


def _extract_table_lines(tables) -> List[str]:
    lines: List[str] = []
    for table in tables:
        for row in table.rows:
            seen_cells = set()
            row_values: List[str] = []
            for cell in row.cells:
                # Merged Word cells share the same underlying _tc XML element
                if cell._tc in seen_cells:
                    continue
                seen_cells.add(cell._tc)
                cell_text = " ".join(p.text.strip() for p in cell.paragraphs if p.text and p.text.strip())
                if cell_text:
                    row_values.append(cell_text)
                if cell.tables:
                    lines.extend(_extract_table_lines(cell.tables))
            if row_values:
                lines.append(" | ".join(row_values))
    return lines


def extract_text_from_pdf(content: bytes) -> Tuple[str, List[str]]:
    warnings: List[str] = []
    try:
        reader = PdfReader(io.BytesIO(content))
        if reader.is_encrypted:
            return "", ["PDF is encrypted and cannot be parsed without a password."]
        pages_text: List[str] = []
        for page in reader.pages:
            pages_text.append(page.extract_text() or "")
        text = "\n".join(pages_text).strip()
    except Exception:
        return "", ["Could not read PDF text layer directly."]

    if not text:
        warnings.append("PDF contained no extractable text layer.")
    return text, warnings


def extract_text_from_docx(content: bytes) -> Tuple[str, List[str]]:
    """Extracts text from DOCX paragraphs, tables (including nested), headers, and footers."""
    warnings: List[str] = []
    try:
        doc = Document(io.BytesIO(content))
    except Exception as exc:
        raise ValueError("Invalid or corrupted DOCX file.") from exc

    parts: List[str] = []

    # Headers across all document sections
    for section in doc.sections:
        for header_part in (section.header, section.first_page_header, section.even_page_header):
            if header_part is None:
                continue
            for p in header_part.paragraphs:
                if p.text and p.text.strip():
                    parts.append(p.text.strip())
            if header_part.tables:
                parts.extend(_extract_table_lines(header_part.tables))

    # Body paragraphs
    for p in doc.paragraphs:
        if p.text and p.text.strip():
            parts.append(p.text.strip())

    # Body tables (skills grids, experience columns, etc.)
    if doc.tables:
        parts.extend(_extract_table_lines(doc.tables))

    # Footers across all document sections
    for section in doc.sections:
        for footer_part in (section.footer, section.first_page_footer, section.even_page_footer):
            if footer_part is None:
                continue
            for p in footer_part.paragraphs:
                if p.text and p.text.strip():
                    parts.append(p.text.strip())
            if footer_part.tables:
                parts.extend(_extract_table_lines(footer_part.tables))

    text = "\n".join(parts).strip()
    if not text:
        warnings.append("DOCX contained no extractable text.")
    return text, warnings


def parse_resume_bytes(
    content: bytes,
    mime_type: str,
    enable_ocr: bool = False,
) -> Tuple[ExtractedResumeData, List[str], str, bool, Optional[bool]]:
    parser_source = "ml_service"
    ocr_attempted = False
    ocr_available: Optional[bool] = None

    if mime_type == "application/pdf":
        text, warnings = extract_text_from_pdf(content)
        if enable_ocr and len(text.split()) < OCR_MIN_WORDS:
            ocr_attempted = True
            ocr_text, ocr_warnings, ocr_available = run_ocr_on_pdf_bytes(content)
            if len(ocr_text.split()) > len(text.split()):
                text = ocr_text
                parser_source = "ocr_parser"
                warnings = ocr_warnings
            else:
                warnings.extend(ocr_warnings)
    elif mime_type == "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
        text, warnings = extract_text_from_docx(content)
    else:
        raise ValueError("Unsupported resume MIME type")

    sections: Dict[str, List[str]] = {
        "general": [],
        "skills": [],
        "experience": [],
        "projects": [],
        "education": [],
        "certifications": [],
        "achievements": [],
    }

    current = "general"
    for raw_line in text.splitlines():
        line = re.sub(r"^[•●▪◦\-*]\s*", "", raw_line).strip()
        if not line:
            continue
        matched = False
        if len(line) <= 42:
            for key, pattern in SECTION_PATTERNS:
                if pattern.match(line):
                    current = key
                    matched = True
                    break
        if not matched:
            sections[current].append(line)

    experience = [ExperienceItem(title=line[:140]) for line in sections["experience"][:8]]
    projects = [
        ProjectItem(name=line.split(":", 1)[0][:120], technologies=extract_skills(line))
        for line in sections["projects"][:8]
    ]
    education = [EducationItem(degree=line[:140]) for line in sections["education"][:6]]

    extracted = ExtractedResumeData(
        word_count=len(text.split()),
        character_count=len(text),
        skills=extract_skills(text),
        experience=experience,
        projects=projects,
        education=education,
        certifications=sections["certifications"][:10],
        achievements=sections["achievements"][:10],
    )
    return extracted, warnings, parser_source, ocr_attempted, ocr_available
