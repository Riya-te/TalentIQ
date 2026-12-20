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


def extract_text_from_pdf(content: bytes) -> Tuple[str, List[str]]:
    warnings: List[str] = []
    try:
        reader = PdfReader(io.BytesIO(content))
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
    warnings: List[str] = []
    doc = Document(io.BytesIO(content))
    paragraphs = [p.text.strip() for p in doc.paragraphs if p.text and p.text.strip()]
    text = "\n".join(paragraphs).strip()
    if not text:
        warnings.append("DOCX contained no extractable text.")
    return text, warnings


def parse_resume_bytes(
    content: bytes,
    mime_type: str,
    enable_ocr: bool = True,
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
