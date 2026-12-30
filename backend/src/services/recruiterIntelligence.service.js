const { Job } = require("../models/Job");
const { Application } = require("../models/Application");
const { CandidateProfile } = require("../models/CandidateProfile");
const { ResumeAnalysis } = require("../models/ResumeAnalysis");
const { computeSkillGapAnalysis, uniqueCanonicalSkills } = require("./skillGap.service");
const mlClient = require("./mlClient.service");
const { canonicalizeSkill } = require("../data/targetRoles");
const { scopeToOrganization, requireOrganizationId } = require("../utils/tenant");
const AppError = require("../utils/AppError");

const STATUS_KEYS = [
    "submitted",
    "under_review",
    "shortlisted",
    "interview",
    "hired",
    "rejected",
    "withdrawn"
];

/**
 * Computes total verified years of work experience from valid CandidateProfile.workExperience
 * date ranges. Merges overlapping ranges so concurrent roles are not double-counted.
 * Returns null if no valid start date is recorded (never invents experience).
 */
function calculateExperienceYears(workExperience = []) {
    if (!Array.isArray(workExperience) || workExperience.length === 0) return null;

    const nowMs = Date.now();
    const intervals = [];

    for (const role of workExperience) {
        if (!role || !role.startDate) continue;
        const startMs = new Date(role.startDate).getTime();
        if (!Number.isFinite(startMs) || startMs > nowMs) continue;

        let endMs = nowMs;
        if (!role.isCurrent && role.endDate) {
            const parsedEnd = new Date(role.endDate).getTime();
            if (!Number.isFinite(parsedEnd) || parsedEnd < startMs) continue;
            endMs = Math.min(parsedEnd, nowMs);
        }

        intervals.push([startMs, endMs]);
    }

    if (intervals.length === 0) return null;

    intervals.sort((a, b) => a[0] - b[0]);
    const merged = [intervals[0]];
    for (let i = 1; i < intervals.length; i += 1) {
        const last = merged[merged.length - 1];
        const curr = intervals[i];
        if (curr[0] <= last[1]) {
            last[1] = Math.max(last[1], curr[1]);
        } else {
            merged.push(curr);
        }
    }

    const totalMs = merged.reduce((sum, [s, e]) => sum + (e - s), 0);
    const msPerYear = 1000 * 60 * 60 * 24 * 365.25;
    const years = totalMs / msPerYear;
    return Number(years.toFixed(1));
}

function buildJobSummaryText(job) {
    return [
        job.title || "",
        job.description || "",
        ...(job.responsibilities || []),
        ...(job.requirements || []),
        ...(job.requiredSkills || []),
        ...(job.preferredSkills || [])
    ]
        .join(" ")
        .trim();
}

function buildCandidateEvidenceText(profile, analysis) {
    const parts = [];
    if (profile) {
        if (profile.headline) parts.push(profile.headline);
        if (profile.professionalSummary) parts.push(profile.professionalSummary);
        if (Array.isArray(profile.skills)) parts.push(...profile.skills);
        if (Array.isArray(profile.workExperience)) {
            for (const exp of profile.workExperience) {
                parts.push(exp.title || "", exp.description || "");
            }
        }
        if (Array.isArray(profile.projects)) {
            for (const p of profile.projects) {
                parts.push(p.name || "", p.description || "", ...(p.technologies || []));
            }
        }
    }

    if (analysis && analysis.extractedData) {
        const ext = analysis.extractedData;
        if (Array.isArray(ext.skills)) parts.push(...ext.skills);
        if (Array.isArray(ext.experience)) {
            for (const exp of ext.experience) {
                parts.push(exp.title || "", ...(exp.highlights || []));
            }
        }
        if (Array.isArray(ext.projects)) {
            for (const proj of ext.projects) {
                parts.push(proj.name || "", proj.description || "", ...(proj.technologies || []));
            }
        }
        if (Array.isArray(ext.certifications)) parts.push(...ext.certifications);
    }

    return parts.filter(Boolean).join(" ").trim();
}

function parseSkillFilterList(skillsParam) {
    if (!skillsParam) return [];
    return uniqueCanonicalSkills(
        String(skillsParam)
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
    );
}

/**
 * Evaluates a single authorized application strictly using verified profile & parsed resume evidence.
 * Clearly separates rule-based skill coverage (%) from uncalibrated TF-IDF lexical similarity (0-1).
 */
async function evaluateApplicationForJob({ application, job, profile, analysis, jobText }) {
    const candidateUser =
        application.candidateId && typeof application.candidateId === "object"
            ? application.candidateId
            : null;
    const candidateIdStr = candidateUser ? String(candidateUser._id) : String(application.candidateId);

    const resumeSkills = Array.isArray(analysis?.extractedData?.skills)
        ? analysis.extractedData.skills
        : [];
    const profileSkills = Array.isArray(profile?.skills) ? profile.skills : [];
    const candidateAllSkills = uniqueCanonicalSkills([...resumeSkills, ...profileSkills]);

    const evidenceText = buildCandidateEvidenceText(profile, analysis);
    const hasResumeAnalysis = Boolean(analysis && analysis.processingStatus === "completed");
    const hasProfileSkills = profileSkills.length > 0;
    const hasEvidence = candidateAllSkills.length > 0 || evidenceText.length > 0;

    const requiredSkills = Array.isArray(job.requiredSkills) ? job.requiredSkills : [];
    const preferredSkills = Array.isArray(job.preferredSkills) ? job.preferredSkills : [];

    const hasJobSkills = requiredSkills.length > 0 || preferredSkills.length > 0;
    const skillGap =
        hasEvidence && hasJobSkills
            ? computeSkillGapAnalysis({
                  extractedSkills: resumeSkills,
                  profileSkills,
                  requiredSkills,
                  preferredSkills,
                  roleTitle: job.title
              })
            : {
                  matchScore: null,
                  requiredCoverage: { matched: 0, total: requiredSkills.length, percentage: requiredSkills.length > 0 ? 0 : 100 },
                  preferredCoverage: { matched: 0, total: preferredSkills.length, percentage: preferredSkills.length > 0 ? 0 : 100 },
                  matchedSkills: [],
                  missingRequiredSkills: requiredSkills.map((s) => ({
                      skill: canonicalizeSkill(s),
                      type: "required",
                      evidenceStatus: "not_found_in_resume"
                  })),
                  missingPreferredSkills: preferredSkills.map((s) => ({
                      skill: canonicalizeSkill(s),
                      type: "preferred",
                      evidenceStatus: "not_found_in_resume"
                  }))
              };

    // FastAPI TF-IDF lexical similarity (uncalibrated 0-1 score, never presented as hiring %)
    let lexicalAnalysis = {
        lexicalSimilarity: null,
        isCalibratedPercentage: false,
        topOverlappingTerms: [],
        matcherSource: "rule_based_fallback",
        explanation: hasEvidence
            ? "Rule-based canonical skill coverage used (internal ML service unavailable or not configured)."
            : "Insufficient resume or profile text available for lexical similarity scoring."
    };

    if (hasEvidence && evidenceText && jobText && mlClient.isConfigured()) {
        const mlMatch = await mlClient.matchResumeToJob({
            resumeText: evidenceText,
            jobText,
            requiredSkills,
            preferredSkills,
            meta: {
                feature: "recruiter_ranking",
                organizationId: job?.organizationId || null
            }
        });

        if (mlMatch.ok && mlMatch.data) {
            const rawSim =
                mlMatch.data.lexical_similarity ?? mlMatch.data.tfidf_cosine_similarity ?? null;
            lexicalAnalysis = {
                lexicalSimilarity:
                    typeof rawSim === "number" && Number.isFinite(rawSim)
                        ? Number(rawSim.toFixed(4))
                        : null,
                isCalibratedPercentage: false,
                topOverlappingTerms: Array.isArray(mlMatch.data.top_overlapping_terms)
                    ? mlMatch.data.top_overlapping_terms
                    : [],
                matcherSource: "ml_service_tfidf",
                explanation: String(
                    mlMatch.data.explanation ||
                        "TF-IDF cosine similarity measures lexical term overlap only (not a hiring probability or calibrated percentage)."
                )
            };
        }
    }

    const experienceYears = calculateExperienceYears(profile?.workExperience || []);
    const educationSummary =
        Array.isArray(profile?.education) && profile.education.length > 0
            ? `${profile.education[0].degree || ""}${
                  profile.education[0].institution ? ` · ${profile.education[0].institution}` : ""
              }`.trim()
            : null;

    return {
        applicationId: String(application._id),
        candidateId: candidateIdStr,
        candidate: {
            fullName: profile?.fullName || candidateUser?.fullName || "Candidate",
            headline: profile?.headline || "",
            location: profile?.location || "",
            experienceYears,
            educationSummary,
            profileCompletionPercentage: profile?.profileCompletionPercentage ?? null
        },
        application: {
            status: application.status,
            appliedAt: application.appliedAt,
            hasResumeAttached: Boolean(application.resumeId),
            resumeFilename:
                application.resumeId && typeof application.resumeId === "object"
                    ? application.resumeId.originalFilename || null
                    : null
        },
        evidence: {
            hasEvidence,
            hasResumeAnalysis,
            hasProfileSkills,
            parserSource: analysis?.parserSource || null,
            extractedSkills: candidateAllSkills
        },
        matching: {
            skillCoverageScore: skillGap.matchScore,
            requiredCoverage: skillGap.requiredCoverage,
            preferredCoverage: skillGap.preferredCoverage,
            matchedSkills: skillGap.matchedSkills.map((m) => ({
                skill: m.skill,
                type: m.type,
                evidenceSource: m.evidenceSource
            })),
            missingRequiredSkills: skillGap.missingRequiredSkills.map((m) => m.skill),
            missingPreferredSkills: skillGap.missingPreferredSkills.map((m) => m.skill),
            explanation: hasEvidence
                ? hasJobSkills
                    ? "Skill coverage weighs required skills at 75% and preferred skills at 25% using the shared canonical taxonomy. Missing skills indicate no detected evidence, not confirmed lack of knowledge."
                    : "This job listing has no structured required or preferred skills defined yet."
                : "No parsed resume or profile skills are available yet for this candidate."
        },
        lexicalAnalysis
    };
}

async function loadAuthorizedJobAndContext(actor, jobId, applicationIds = null) {
    const organizationId = requireOrganizationId(actor);
    const job = await Job.findOne(scopeToOrganization(actor, { _id: jobId })).lean();

    if (!job) {
        throw AppError.notFound("Job not found", "JOB_NOT_FOUND");
    }

    const appFilter = { jobId: job._id, organizationId };
    if (Array.isArray(applicationIds)) {
        appFilter._id = { $in: applicationIds };
    }

    const applications = await Application.find(appFilter)
        .populate("candidateId", "fullName")
        .populate("resumeId", "originalFilename mimeType fileSize uploadedAt")
        .sort({ appliedAt: -1 })
        .lean();

    if (Array.isArray(applicationIds) && applications.length !== applicationIds.length) {
        throw AppError.notFound(
            "One or more selected applications were not found for this job in your organization",
            "APPLICATION_NOT_FOUND"
        );
    }

    if (applications.length === 0) {
        return { job, applications: [], profileMap: new Map(), analysisMap: new Map() };
    }

    const candidateUserIds = Array.from(
        new Set(
            applications.map((a) =>
                String(a.candidateId && typeof a.candidateId === "object" ? a.candidateId._id : a.candidateId)
            )
        )
    );

    const [profiles, analyses] = await Promise.all([
        CandidateProfile.find({ userId: { $in: candidateUserIds } })
            .select("userId fullName headline location skills workExperience education profileCompletionPercentage")
            .lean(),
        ResumeAnalysis.find({
            userId: { $in: candidateUserIds },
            processingStatus: "completed"
        })
            .select("userId resumeId processingStatus parserSource extractedData createdAt")
            .sort({ createdAt: -1 })
            .lean()
    ]);

    const profileMap = new Map(profiles.map((p) => [String(p.userId), p]));
    // Prefer an analysis matching the application's attached resumeId, else latest completed for that user
    const analysesByUser = new Map();
    for (const analysis of analyses) {
        const key = String(analysis.userId);
        if (!analysesByUser.has(key)) analysesByUser.set(key, []);
        analysesByUser.get(key).push(analysis);
    }

    const analysisMap = new Map();
    for (const app of applications) {
        const uid = String(
            app.candidateId && typeof app.candidateId === "object" ? app.candidateId._id : app.candidateId
        );
        const userAnalyses = analysesByUser.get(uid) || [];
        const attachedResumeId =
            app.resumeId && typeof app.resumeId === "object"
                ? String(app.resumeId._id)
                : app.resumeId
                  ? String(app.resumeId)
                  : null;

        const exactMatch = attachedResumeId
            ? userAnalyses.find((an) => String(an.resumeId) === attachedResumeId)
            : null;
        analysisMap.set(String(app._id), exactMatch || userAnalyses[0] || null);
    }

    return { job, applications, profileMap, analysisMap };
}

function compareNullableNumbers(a, b, order = "desc") {
    const aValid = typeof a === "number" && Number.isFinite(a);
    const bValid = typeof b === "number" && Number.isFinite(b);
    if (!aValid && !bValid) return 0;
    if (!aValid) return 1; // Always push missing/null values to the bottom
    if (!bValid) return -1;
    return order === "asc" ? a - b : b - a;
}

async function rankJobCandidates(actor, jobId, query = {}) {
    const { job, applications, profileMap, analysisMap } = await loadAuthorizedJobAndContext(
        actor,
        jobId
    );
    const jobText = buildJobSummaryText(job);

    const evaluated = await Promise.all(
        applications.map((app) => {
            const uid = String(
                app.candidateId && typeof app.candidateId === "object" ? app.candidateId._id : app.candidateId
            );
            return evaluateApplicationForJob({
                application: app,
                job,
                profile: profileMap.get(uid) || null,
                analysis: analysisMap.get(String(app._id)) || null,
                jobText
            });
        })
    );

    const skillFilters = parseSkillFilterList(query.skills);

    const filtered = evaluated.filter((entry) => {
        if (query.status && entry.application.status !== query.status) return false;

        // Skills filter uses AND semantics: every requested skill (after whitespace trimming,
        // case-folding, and shared-taxonomy alias canonicalization) must be present in the
        // candidate's verified evidence or matched skills.
        if (skillFilters.length > 0) {
            const candSkillSet = new Set(
                [
                    ...(entry.evidence.extractedSkills || []),
                    ...(entry.matching.matchedSkills || []).map((m) => m.skill)
                ]
                    .map((s) => canonicalizeSkill(s).toLowerCase())
                    .filter(Boolean)
            );
            const hasAllSkills = skillFilters.every((s) => candSkillSet.has(s.toLowerCase()));
            if (!hasAllSkills) return false;
        }

        // A threshold of 0 means "no minimum restriction" — do not drop candidates whose
        // experience dates, coverage, or lexical similarity are null/unavailable.
        if (query.minExperience !== undefined && query.minExperience > 0) {
            if (
                typeof entry.candidate.experienceYears !== "number" ||
                entry.candidate.experienceYears < query.minExperience
            ) {
                return false;
            }
        }

        if (query.minCoverage !== undefined && query.minCoverage > 0) {
            if (
                typeof entry.matching.skillCoverageScore !== "number" ||
                entry.matching.skillCoverageScore < query.minCoverage
            ) {
                return false;
            }
        }

        if (query.minSimilarity !== undefined && query.minSimilarity > 0) {
            if (
                typeof entry.lexicalAnalysis.lexicalSimilarity !== "number" ||
                entry.lexicalAnalysis.lexicalSimilarity < query.minSimilarity
            ) {
                return false;
            }
        }

        return true;
    });

    const sortBy = query.sortBy || "skill_coverage";
    const sortOrder = query.sortOrder === "asc" ? "asc" : "desc";

    filtered.sort((a, b) => {
        if (sortBy === "lexical_similarity") {
            const primary = compareNullableNumbers(
                a.lexicalAnalysis.lexicalSimilarity,
                b.lexicalAnalysis.lexicalSimilarity,
                sortOrder
            );
            if (primary !== 0) return primary;
        } else if (sortBy === "experience") {
            const primary = compareNullableNumbers(
                a.candidate.experienceYears,
                b.candidate.experienceYears,
                sortOrder
            );
            if (primary !== 0) return primary;
        } else if (sortBy === "applied_at") {
            const primary = compareNullableNumbers(
                new Date(a.application.appliedAt).getTime(),
                new Date(b.application.appliedAt).getTime(),
                sortOrder
            );
            if (primary !== 0) return primary;
        } else {
            const primary = compareNullableNumbers(
                a.matching.skillCoverageScore,
                b.matching.skillCoverageScore,
                sortOrder
            );
            if (primary !== 0) return primary;
            const tieSim = compareNullableNumbers(
                a.lexicalAnalysis.lexicalSimilarity,
                b.lexicalAnalysis.lexicalSimilarity,
                "desc"
            );
            if (tieSim !== 0) return tieSim;
        }

        return new Date(b.application.appliedAt).getTime() - new Date(a.application.appliedAt).getTime();
    });

    const ranked = filtered.map((item, idx) => ({
        rank: idx + 1,
        ...item
    }));

    const mlMatchedCount = evaluated.filter(
        (e) => e.lexicalAnalysis.matcherSource === "ml_service_tfidf"
    ).length;

    return {
        job: {
            _id: String(job._id),
            title: job.title,
            status: job.status,
            location: job.location,
            experienceLevel: job.experienceLevel,
            minimumExperience: job.minimumExperience ?? 0,
            requiredSkills: job.requiredSkills || [],
            preferredSkills: job.preferredSkills || []
        },
        summary: {
            totalApplicants: evaluated.length,
            filteredApplicants: ranked.length,
            evaluatedWithEvidence: evaluated.filter((e) => e.evidence.hasEvidence).length,
            mlEngineSource:
                mlMatchedCount > 0 ? "ml_service_tfidf" : "rule_based_fallback",
            mlMatchedCount
        },
        methodologyNote:
            "Skill Coverage Score (%) reflects canonical required (75%) and preferred (25%) skill overlap. " +
            "TF-IDF Lexical Similarity (0–1) measures raw text overlap from FastAPI and is NOT a calibrated hiring percentage.",
        candidates: ranked
    };
}

async function compareJobCandidates(actor, jobId, applicationIds) {
    const { job, applications, profileMap, analysisMap } = await loadAuthorizedJobAndContext(
        actor,
        jobId,
        applicationIds
    );
    const jobText = buildJobSummaryText(job);

    const candidates = await Promise.all(
        applications.map((app) => {
            const uid = String(
                app.candidateId && typeof app.candidateId === "object" ? app.candidateId._id : app.candidateId
            );
            return evaluateApplicationForJob({
                application: app,
                job,
                profile: profileMap.get(uid) || null,
                analysis: analysisMap.get(String(app._id)) || null,
                jobText
            });
        })
    );

    // Keep caller-requested ordering
    const orderMap = new Map(applicationIds.map((id, idx) => [String(id), idx]));
    candidates.sort(
        (a, b) => (orderMap.get(a.applicationId) ?? 99) - (orderMap.get(b.applicationId) ?? 99)
    );

    const skillSets = candidates.map(
        (c) => new Set(c.evidence.extractedSkills.map((s) => s.toLowerCase()))
    );
    const allLower = new Set();
    for (const sSet of skillSets) {
        for (const s of sSet) allLower.add(s);
    }

    const labelLookup = new Map();
    for (const c of candidates) {
        for (const s of c.evidence.extractedSkills) {
            if (!labelLookup.has(s.toLowerCase())) labelLookup.set(s.toLowerCase(), s);
        }
    }

    const sharedSkills = Array.from(allLower)
        .filter((s) => skillSets.every((set) => set.has(s)))
        .map((s) => labelLookup.get(s));

    const uniqueSkillsByApplicationId = {};
    candidates.forEach((cand, idx) => {
        uniqueSkillsByApplicationId[cand.applicationId] = cand.evidence.extractedSkills.filter(
            (s) => {
                const lower = s.toLowerCase();
                return skillSets.every((other, oIdx) => oIdx === idx || !other.has(lower));
            }
        );
    });

    return {
        job: {
            _id: String(job._id),
            title: job.title,
            requiredSkills: job.requiredSkills || [],
            preferredSkills: job.preferredSkills || []
        },
        sharedSkills,
        uniqueSkillsByApplicationId,
        candidates
    };
}

async function getRecruiterAnalytics(actor) {
    const organizationId = requireOrganizationId(actor);

    const [jobs, applications] = await Promise.all([
        Job.find({ organizationId })
            .select("_id title status location experienceLevel requiredSkills preferredSkills createdAt")
            .sort({ createdAt: -1 })
            .lean(),
        Application.find({ organizationId })
            .select("_id jobId status appliedAt updatedAt")
            .sort({ updatedAt: -1, appliedAt: -1 })
            .lean()
    ]);

    const jobStats = {
        total: jobs.length,
        draft: 0,
        published: 0,
        closed: 0,
        archived: 0
    };

    const jobLookup = new Map();
    for (const job of jobs) {
        if (job.status in jobStats) jobStats[job.status] += 1;
        jobLookup.set(String(job._id), {
            jobId: String(job._id),
            title: job.title,
            status: job.status,
            location: job.location,
            requiredSkillsCount: Array.isArray(job.requiredSkills) ? job.requiredSkills.length : 0,
            preferredSkillsCount: Array.isArray(job.preferredSkills) ? job.preferredSkills.length : 0,
            applicants: 0,
            shortlisted: 0,
            interview: 0,
            selected: 0,
            rejected: 0
        });
    }

    const byStatus = Object.fromEntries(STATUS_KEYS.map((k) => [k, 0]));
    for (const app of applications) {
        if (app.status in byStatus) byStatus[app.status] += 1;

        const bucket = jobLookup.get(String(app.jobId));
        if (bucket) {
            bucket.applicants += 1;
            if (app.status === "shortlisted") bucket.shortlisted += 1;
            if (app.status === "interview") bucket.interview += 1;
            if (app.status === "hired") bucket.selected += 1;
            if (app.status === "rejected") bucket.rejected += 1;
        }
    }

    const totalApplications = applications.length;
    const activeNonWithdrawn = totalApplications - byStatus.withdrawn;
    const rate = (num, denom) => (denom > 0 ? Math.round((num / denom) * 100) : 0);

    const recentActivity = applications.slice(0, 8).map((app) => {
        const jobInfo = jobLookup.get(String(app.jobId));
        return {
            applicationId: String(app._id),
            jobId: String(app.jobId),
            jobTitle: jobInfo?.title || "Job Listing",
            status: app.status,
            appliedAt: app.appliedAt,
            updatedAt: app.updatedAt || app.appliedAt
        };
    });

    return {
        jobs: jobStats,
        applications: {
            total: totalApplications,
            active: activeNonWithdrawn,
            byStatus: {
                applied: byStatus.submitted,
                underReview: byStatus.under_review,
                shortlisted: byStatus.shortlisted,
                interview: byStatus.interview,
                selected: byStatus.hired,
                rejected: byStatus.rejected,
                withdrawn: byStatus.withdrawn
            },
            rates: {
                shortlistRate: rate(
                    byStatus.shortlisted + byStatus.interview + byStatus.hired,
                    activeNonWithdrawn
                ),
                interviewRate: rate(byStatus.interview + byStatus.hired, activeNonWithdrawn),
                selectionRate: rate(byStatus.hired, activeNonWithdrawn)
            }
        },
        jobBreakdown: Array.from(jobLookup.values()).sort((a, b) => b.applicants - a.applicants),
        recentActivity
    };
}

module.exports = {
    calculateExperienceYears,
    rankJobCandidates,
    compareJobCandidates,
    getRecruiterAnalytics
};
