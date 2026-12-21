import re
from typing import List, Tuple

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.schemas.resume import MatchRequest, MatchResponse, SkillCoverage
from app.services.skills import extract_skills, unique_canonical_skills

# Preserves tech tokens such as C++, C#, .NET, Node.js, Next.js, CI/CD
TECH_TOKEN_PATTERN = r"(?i)(?:\.net|c\+\+|c#|ci/cd|[a-z0-9]+(?:[.\-+#][a-z0-9]+)*)"


def _preprocess_text(text: str) -> str:
    cleaned = str(text or "").replace("\x00", " ")
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def _compute_lexical_tfidf(resume_text: str, job_text: str) -> Tuple[float, List[str], List[str]]:
    """
    Computes uncalibrated TF-IDF cosine similarity (0..1) and extracts top
    overlapping terms. Never raises ValueError on empty or stopword-only input.
    """
    r_clean = _preprocess_text(resume_text)
    j_clean = _preprocess_text(job_text)
    if not r_clean or not j_clean:
        return 0.0, [], ["Empty resume or job text provided; lexical similarity set to 0.0."]

    vectorizer = TfidfVectorizer(
        stop_words="english",
        ngram_range=(1, 2),
        sublinear_tf=True,
        token_pattern=TECH_TOKEN_PATTERN,
        min_df=1,
    )

    try:
        matrix = vectorizer.fit_transform([r_clean, j_clean])
    except ValueError:
        return 0.0, [], ["Insufficient non-stopword vocabulary to compute TF-IDF similarity."]

    if matrix.shape[1] == 0:
        return 0.0, [], ["Insufficient non-stopword vocabulary to compute TF-IDF similarity."]

    resume_vec = matrix[0:1]
    job_vec = matrix[1:2]
    if resume_vec.nnz == 0 or job_vec.nnz == 0:
        return 0.0, [], ["One or both documents contain only stop words after preprocessing."]

    score = float(cosine_similarity(resume_vec, job_vec)[0][0])
    # Clamp tiny floating-point overshoot
    score = max(0.0, min(1.0, score))

    # Extract top overlapping terms for explainability
    overlap = resume_vec.multiply(job_vec).toarray().ravel()
    feature_names = vectorizer.get_feature_names_out()
    top_indices = overlap.argsort()[::-1]
    top_terms = [
        str(feature_names[idx])
        for idx in top_indices[:10]
        if overlap[idx] > 0
    ]

    return round(score, 4), top_terms, []


def compute_tfidf_match(payload: MatchRequest) -> MatchResponse:
    lexical_similarity, top_terms, warnings = _compute_lexical_tfidf(
        payload.resume_text,
        payload.job_text,
    )

    # Canonicalize & deduplicate resume, required, and preferred skills case-insensitively
    resume_skills_list = unique_canonical_skills(extract_skills(payload.resume_text))
    resume_skills_lower = {s.lower() for s in resume_skills_list}

    required_skills = unique_canonical_skills(payload.required_skills)
    required_lower = {s.lower() for s in required_skills}
    preferred_skills = [
        s for s in unique_canonical_skills(payload.preferred_skills)
        if s.lower() not in required_lower
    ]

    matched_required: List[str] = []
    missing_required: List[str] = []
    for skill in required_skills:
        if skill.lower() in resume_skills_lower:
            matched_required.append(skill)
        else:
            missing_required.append(skill)

    matched_preferred: List[str] = []
    missing_preferred: List[str] = []
    for skill in preferred_skills:
        if skill.lower() in resume_skills_lower:
            matched_preferred.append(skill)
        else:
            missing_preferred.append(skill)

    req_total = len(required_skills)
    pref_total = len(preferred_skills)
    req_pct = round((len(matched_required) / req_total) * 100) if req_total > 0 else 100
    pref_pct = round((len(matched_preferred) / pref_total) * 100) if pref_total > 0 else 100

    matched_all = [*matched_required, *matched_preferred]

    explanation = (
        f"Uncalibrated lexical TF-IDF cosine similarity is {lexical_similarity:.4f} (0-1 scale; not a calibrated hiring percentage). "
        f"Required skill evidence: {len(matched_required)}/{req_total} ({req_pct}%). "
        f"Preferred skill evidence: {len(matched_preferred)}/{pref_total} ({pref_pct}%)."
    )

    return MatchResponse(
        lexical_similarity=lexical_similarity,
        tfidf_cosine_similarity=lexical_similarity,
        is_calibrated_percentage=False,
        required_skill_coverage=SkillCoverage(
            matched=len(matched_required),
            total=req_total,
            percentage=req_pct,
        ),
        preferred_skill_coverage=SkillCoverage(
            matched=len(matched_preferred),
            total=pref_total,
            percentage=pref_pct,
        ),
        matched_skills=matched_all,
        missing_required_skills=missing_required,
        missing_preferred_skills=missing_preferred,
        top_overlapping_terms=top_terms,
        warnings=warnings,
        explanation=explanation,
    )
