from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.schemas.resume import MatchRequest, MatchResponse
from app.services.skills import extract_skills


def compute_tfidf_match(payload: MatchRequest) -> MatchResponse:
    vectorizer = TfidfVectorizer(stop_words="english", ngram_range=(1, 2))
    matrix = vectorizer.fit_transform([payload.resume_text, payload.job_text])
    score = float(cosine_similarity(matrix[0:1], matrix[1:2])[0][0])

    resume_skills = {s.lower() for s in extract_skills(payload.resume_text)}

    matched = []
    missing_req = []
    missing_pref = []

    for skill in payload.required_skills:
        if skill.lower() in resume_skills:
            matched.append(skill)
        else:
            missing_req.append(skill)

    for skill in payload.preferred_skills:
        if skill.lower() in resume_skills:
            matched.append(skill)
        elif skill not in missing_req:
            missing_pref.append(skill)

    explanation = (
        f"TF-IDF cosine similarity between resume text and job description is {round(score * 100, 1)}%. "
        f"Matched {len(matched)} listed skills; {len(missing_req)} required and {len(missing_pref)} "
        f"preferred skills were not found in resume text."
    )

    return MatchResponse(
        tfidf_cosine_similarity=round(score, 4),
        matched_skills=matched,
        missing_required_skills=missing_req,
        missing_preferred_skills=missing_pref,
        explanation=explanation,
    )
