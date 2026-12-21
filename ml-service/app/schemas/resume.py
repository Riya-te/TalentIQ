from typing import List, Optional
from pydantic import BaseModel, Field

# 10 MB binary file ~= 13.34M Base64 characters; cap strictly before decoding
MAX_RESUME_BYTES = 10 * 1024 * 1024
MAX_BASE64_CHARS = 14_000_000


class ParseResumeRequest(BaseModel):
    filename: str = Field(default="resume.pdf", max_length=255)
    mime_type: str = Field(..., max_length=120)
    content_base64: str = Field(..., min_length=4, max_length=MAX_BASE64_CHARS)
    enable_ocr: bool = Field(default=False)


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


class SkillCoverage(BaseModel):
    matched: int = 0
    total: int = 0
    percentage: int = 0


class MatchRequest(BaseModel):
    resume_text: str = Field(default="", max_length=200_000)
    job_text: str = Field(default="", max_length=100_000)
    required_skills: List[str] = Field(default_factory=list, max_length=100)
    preferred_skills: List[str] = Field(default_factory=list, max_length=100)


class MatchResponse(BaseModel):
    lexical_similarity: float
    tfidf_cosine_similarity: float
    is_calibrated_percentage: bool = False
    required_skill_coverage: SkillCoverage
    preferred_skill_coverage: SkillCoverage
    matched_skills: List[str]
    missing_required_skills: List[str]
    missing_preferred_skills: List[str]
    top_overlapping_terms: List[str] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)
    explanation: str
    disclaimer: Optional[str] = (
        "Lexical TF-IDF cosine similarity is an uncalibrated 0-1 term-overlap score, "
        "not a hiring probability. Unmentioned skills do not confirm lack of knowledge."
    )
