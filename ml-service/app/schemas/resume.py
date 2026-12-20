from typing import List, Optional
from pydantic import BaseModel, Field


class ParseResumeRequest(BaseModel):
    filename: str = Field(default="resume.pdf", max_length=255)
    mime_type: str = Field(..., max_length=120)
    content_base64: str = Field(..., min_length=4)
    enable_ocr: bool = Field(default=True)


class ExperienceItem(BaseModel):
    title: str = ""
    company: str = ""
    period: str = ""
    highlights: List[str] = Field(default_factory=list)


class ProjectItem(BaseModel):
    name: str = ""
    description: str = ""
    technologies: List[str] = Field(default_factory=list)


class EducationItem(BaseModel):
    institution: str = ""
    degree: str = ""
    period: str = ""
    details: str = ""


class ExtractedResumeData(BaseModel):
    word_count: int = 0
    character_count: int = 0
    skills: List[str] = Field(default_factory=list)
    experience: List[ExperienceItem] = Field(default_factory=list)
    projects: List[ProjectItem] = Field(default_factory=list)
    education: List[EducationItem] = Field(default_factory=list)
    certifications: List[str] = Field(default_factory=list)
    achievements: List[str] = Field(default_factory=list)


class ParseResumeResponse(BaseModel):
    extracted_data: ExtractedResumeData
    warnings: List[str] = Field(default_factory=list)
    parser_source: str = "ml_service"
    ocr_attempted: bool = False
    ocr_available: Optional[bool] = None


class MatchRequest(BaseModel):
    resume_text: str = Field(..., min_length=1)
    job_text: str = Field(..., min_length=1)
    required_skills: List[str] = Field(default_factory=list)
    preferred_skills: List[str] = Field(default_factory=list)


class MatchResponse(BaseModel):
    tfidf_cosine_similarity: float
    matched_skills: List[str]
    missing_required_skills: List[str]
    missing_preferred_skills: List[str]
    explanation: str
    disclaimer: Optional[str] = (
        "Resume-text similarity and keyword overlap only; unmentioned skills do not confirm lack of knowledge."
    )
