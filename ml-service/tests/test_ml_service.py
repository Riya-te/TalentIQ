import base64
import io
import os

from docx import Document
from fastapi.testclient import TestClient

from app.main import app
from app.schemas.resume import MAX_BASE64_CHARS, MatchRequest
from app.services.matcher import compute_tfidf_match
from app.services.parser import extract_text_from_docx, parse_resume_bytes
from app.services.skills import canonicalize_skill, extract_skills

client = TestClient(app)


def _build_minimal_pdf(text: str) -> bytes:
    safe = text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    stream = f"BT /F1 12 Tf 72 720 Td ({safe}) Tj ET".encode("latin1")
    return (
        b"%PDF-1.4\n"
        b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n"
        b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n"
        b"3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
        b"/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj\n"
        b"4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n"
        + f"5 0 obj << /Length {len(stream)} >>\nstream\n".encode("latin1")
        + stream
        + b"\nendstream\nendobj\n"
        b"xref\n0 6\n"
        b"0000000000 65535 f \n"
        b"0000000009 00000 n \n"
        b"0000000058 00000 n \n"
        b"0000000115 00000 n \n"
        b"0000000241 00000 n \n"
        b"0000000309 00000 n \n"
        b"trailer << /Size 6 /Root 1 0 R >>\nstartxref\n400\n%%EOF\n"
    )


def _build_rich_docx() -> bytes:
    doc = Document()
    section = doc.sections[0]
    section.header.paragraphs[0].text = "Header Contact | AWS EC2 Engineer"
    section.footer.paragraphs[0].text = "Footer | Terraform & Ansible"

    doc.add_paragraph("Skills")
    doc.add_paragraph("NodeJS, C++, C#, .NET, Continuous Integration and Continuous Delivery")

    table = doc.add_table(rows=2, cols=2)
    table.cell(0, 0).text = "Containerization"
    table.cell(0, 1).text = "Docker, K8s"
    table.cell(1, 0).text = "Observability"
    table.cell(1, 1).text = "Prometheus, Grafana"

    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def test_shared_taxonomy_aliases():
    assert canonicalize_skill("K8s") == "Kubernetes"
    assert canonicalize_skill("AWS EC2") == "AWS"
    assert canonicalize_skill("NodeJS") == "Node.js"
    assert canonicalize_skill("Continuous Integration and Continuous Delivery") == "CI/CD"

    extracted = extract_skills("Built services in C++, C#, .NET, NodeJS, K8s, and AWS EC2")
    for expected in ["C++", "C#", ".NET", "Node.js", "Kubernetes", "AWS"]:
        assert expected in extracted


def test_matcher_handles_empty_and_stopword_only_input():
    empty_res = compute_tfidf_match(MatchRequest(resume_text="", job_text=""))
    assert empty_res.lexical_similarity == 0.0
    assert empty_res.is_calibrated_percentage is False
    assert len(empty_res.warnings) > 0

    stop_res = compute_tfidf_match(
        MatchRequest(resume_text="the and or of in", job_text="to be is are was")
    )
    assert stop_res.lexical_similarity == 0.0
    assert stop_res.warnings


def test_matcher_canonicalizes_aliases_and_deduplicates_case_insensitively():
    res = compute_tfidf_match(
        MatchRequest(
            resume_text="Experienced with K8s, NodeJS, C++, C#, .NET, and AWS EC2.",
            job_text="Looking for Kubernetes, Node.js, C++, C#, .NET, and AWS engineer.",
            required_skills=["k8s", "Kubernetes", "nodejs", "AWS EC2", "aws"],
            preferred_skills=["KUBERNETES", "Terraform", "terraform"],
        )
    )
    assert res.required_skill_coverage.total == 3
    assert res.required_skill_coverage.matched == 3
    assert res.required_skill_coverage.percentage == 100
    assert res.preferred_skill_coverage.total == 1
    assert res.missing_preferred_skills == ["Terraform"]
    assert res.is_calibrated_percentage is False
    assert res.lexical_similarity > 0


def test_docx_extracts_paragraphs_tables_headers_and_footers():
    docx_bytes = _build_rich_docx()
    text, warnings = extract_text_from_docx(docx_bytes)
    assert warnings == []
    assert "Header Contact" in text
    assert "Footer" in text
    assert "Docker" in text
    assert "Prometheus" in text

    extracted, _, source, ocr_attempted, _ = parse_resume_bytes(
        docx_bytes,
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        enable_ocr=False,
    )
    assert source == "ml_service"
    assert ocr_attempted is False
    for expected in ["AWS", "Terraform", "Ansible", "Node.js", "C++", "C#", ".NET", "CI/CD", "Docker", "Kubernetes", "Prometheus", "Grafana"]:
        assert expected in extracted.skills


def test_pdf_parsing_and_enable_ocr_flag():
    pdf_bytes = _build_minimal_pdf("DevOps engineer experienced in Docker, Kubernetes, Jenkins, and Linux")
    extracted, _, source, ocr_attempted, _ = parse_resume_bytes(
        pdf_bytes, "application/pdf", enable_ocr=False
    )
    assert source == "ml_service"
    assert ocr_attempted is False
    assert extracted.word_count > 0
    assert "Docker" in extracted.skills
    assert "Kubernetes" in extracted.skills


def test_internal_api_auth_enforcement(monkeypatch):
    # Non-test environment without INTERNAL_API_KEY must fail closed (503)
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.delenv("INTERNAL_API_KEY", raising=False)
    res_503 = client.post("/internal/v1/match", json={"resume_text": "Python", "job_text": "Python"})
    assert res_503.status_code == 503

    # Missing or wrong key must return 401
    monkeypatch.setenv("INTERNAL_API_KEY", "test-secret-key")
    res_401 = client.post("/internal/v1/match", json={"resume_text": "Python", "job_text": "Python"})
    assert res_401.status_code == 401

    res_wrong = client.post(
        "/internal/v1/match",
        headers={"X-Internal-API-Key": "wrong-key"},
        json={"resume_text": "Python", "job_text": "Python"},
    )
    assert res_wrong.status_code == 401

    # Valid key succeeds
    res_ok = client.post(
        "/internal/v1/match",
        headers={"X-Internal-API-Key": "test-secret-key"},
        json={"resume_text": "Python FastAPI", "job_text": "Python FastAPI"},
    )
    assert res_ok.status_code == 200
    assert res_ok.json()["is_calibrated_percentage"] is False

    # Health check stays accessible
    health = client.get("/health")
    assert health.status_code == 200


def test_invalid_and_oversized_payloads(monkeypatch):
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("INTERNAL_API_KEY", "test-secret-key")
    headers = {"X-Internal-API-Key": "test-secret-key"}

    bad_b64 = client.post(
        "/internal/v1/resumes/parse",
        headers=headers,
        json={"mime_type": "application/pdf", "content_base64": "not!!!base64"},
    )
    assert bad_b64.status_code == 400

    bad_mime = client.post(
        "/internal/v1/resumes/parse",
        headers=headers,
        json={
            "mime_type": "text/plain",
            "content_base64": base64.b64encode(b"hello").decode("ascii"),
        },
    )
    assert bad_mime.status_code == 400

    too_big = client.post(
        "/internal/v1/resumes/parse",
        headers=headers,
        json={"mime_type": "application/pdf", "content_base64": "A" * (MAX_BASE64_CHARS + 10)},
    )
    assert too_big.status_code == 422
