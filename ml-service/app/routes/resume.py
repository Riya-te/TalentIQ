import base64
from fastapi import APIRouter, HTTPException

from app.schemas.resume import (
    MAX_RESUME_BYTES,
    MatchRequest,
    MatchResponse,
    ParseResumeRequest,
    ParseResumeResponse,
)
from app.services.matcher import compute_tfidf_match
from app.services.parser import parse_resume_bytes

router = APIRouter(prefix="/internal/v1", tags=["internal-ml"])

ALLOWED_MIME_TYPES = {
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}


@router.post("/resumes/parse", response_model=ParseResumeResponse)
def parse_resume(payload: ParseResumeRequest) -> ParseResumeResponse:
    if payload.mime_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(status_code=400, detail="Unsupported resume MIME type")

    # Quick pre-decode bound check (Base64 expands bytes by ~4/3)
    estimated_bytes = (len(payload.content_base64) * 3) // 4
    if estimated_bytes > MAX_RESUME_BYTES + 1024:
        raise HTTPException(status_code=413, detail="Resume exceeds maximum size limit")

    try:
        raw_bytes = base64.b64decode(payload.content_base64, validate=True)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid base64 payload") from exc

    if len(raw_bytes) == 0:
        raise HTTPException(status_code=400, detail="Resume payload is empty")

    if len(raw_bytes) > MAX_RESUME_BYTES:
        raise HTTPException(status_code=413, detail="Resume exceeds maximum size limit")

    try:
        extracted, warnings, parser_source, ocr_attempted, ocr_available = parse_resume_bytes(
            raw_bytes,
            payload.mime_type,
            enable_ocr=payload.enable_ocr,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return ParseResumeResponse(
        extracted_data=extracted,
        warnings=warnings,
        parser_source=parser_source,
        ocr_attempted=ocr_attempted,
        ocr_available=ocr_available,
    )


@router.post("/match", response_model=MatchResponse)
def match_resume_to_job(payload: MatchRequest) -> MatchResponse:
    return compute_tfidf_match(payload)
