const { Resume } = require("../models/Resume");
const { CandidateProfile } = require("../models/CandidateProfile");
const { Job } = require("../models/Job");
const { ResumeAnalysis } = require("../models/ResumeAnalysis");
const { LearningRoadmap } = require("../models/LearningRoadmap");
const { TARGET_ROLES, getTargetRoleByKey, canonicalizeSkill } = require("../data/targetRoles");
const { getStorageProvider } = require("./storage.service");
const { parseResumeBuffer } = require("./resumeParser.service");
const { computeSkillGapAnalysis } = require("./skillGap.service");
const mlClient = require("./mlClient.service");
const { searchLearningVideos, buildSearchUrl } = require("./youtube.service");
const AppError = require("../utils/AppError");
const { parsePagination } = require("../utils/pagination");

/**
 * Returns curated target roles plus active published TalentIQ job listings
 * so candidates can run skill-gap analysis against either source.
 */
async function listTargetRoles() {
    let publishedJobs = [];
    try {
        publishedJobs = await Job.find({ status: "published" })
            .select("_id title location employmentType workplaceType experienceLevel requiredSkills preferredSkills")
            .sort({ publishedAt: -1, createdAt: -1 })
            .limit(40)
            .lean();
    } catch {
        publishedJobs = [];
    }

    return {
        presetRoles: TARGET_ROLES,
        jobListings: publishedJobs
    };
}

/**
 * Resolves and authorizes a candidate's owned resume and parses its binary content.
 */
async function resolveAndParseOwnedResume(actor, resumeId, { forceOcr = false } = {}) {
    let resume;
    if (resumeId) {
        resume = await Resume.findById(resumeId).select("+storageKey");
        if (!resume || String(resume.userId) !== String(actor._id)) {
            throw AppError.notFound("Resume not found", "RESUME_NOT_FOUND");
        }
    } else {
        resume = await Resume.findOne({ userId: actor._id, isCurrent: true })
            .sort({ uploadedAt: -1 })
            .select("+storageKey");
        if (!resume) {
            throw AppError.notFound(
                "No resume uploaded yet. Please upload a PDF or DOCX resume first.",
                "RESUME_NOT_FOUND"
            );
        }
    }

    const provider = getStorageProvider(resume.storageProvider);
    const buffer = await provider.getBuffer(resume.storageKey);

    const parsed = await parseResumeBuffer(buffer, {
        mimeType: resume.mimeType,
        originalFilename: resume.originalFilename,
        forceOcr,
        meta: {
            feature: "resume_intelligence",
            userId: actor?._id || null,
            organizationId: actor?.organizationId || null
        }
    });

    return { resume, parsed };
}

async function parseCandidateResume(actor, resumeId, options = {}) {
    const { resume, parsed } = await resolveAndParseOwnedResume(actor, resumeId, options);

    const analysis = await ResumeAnalysis.create({
        userId: actor._id,
        resumeId: resume._id,
        originalFilename: resume.originalFilename,
        analysisMode: "parsed_only",
        processingStatus: parsed.processingStatus,
        parserSource: parsed.parserSource,
        ocrAttempted: Boolean(parsed.ocrAttempted),
        ocrAvailable: parsed.ocrAvailable ?? null,
        parserWarnings: parsed.warnings,
        extractedData: parsed.extractedData
    });

    return analysis;
}

async function resolveTargetRoleSpec(payload) {
    if (payload.jobId) {
        const job = await Job.findOne({ _id: payload.jobId, status: "published" })
            .select("title requiredSkills preferredSkills")
            .lean();
        if (!job) {
            throw AppError.notFound("Published job listing not found", "JOB_NOT_FOUND");
        }
        return {
            type: "job_listing",
            key: null,
            title: job.title,
            jobId: job._id,
            requiredSkills: job.requiredSkills || [],
            preferredSkills: job.preferredSkills || []
        };
    }

    if (payload.targetRoleKey) {
        const preset = getTargetRoleByKey(payload.targetRoleKey);
        if (!preset) {
            throw AppError.badRequest("Unknown target role selection", undefined, "INVALID_TARGET_ROLE");
        }
        return {
            type: "preset",
            key: preset.key,
            title: preset.title,
            jobId: null,
            requiredSkills: preset.requiredSkills,
            preferredSkills: preset.preferredSkills
        };
    }

    if (payload.customRole && payload.customRole.title) {
        const reqSkills = Array.from(
            new Set((payload.customRole.requiredSkills || []).map(canonicalizeSkill).filter(Boolean))
        );
        const prefSkills = Array.from(
            new Set((payload.customRole.preferredSkills || []).map(canonicalizeSkill).filter(Boolean))
        );
        if (reqSkills.length === 0 && prefSkills.length === 0) {
            throw AppError.badRequest(
                "Please specify at least one required or preferred skill for a custom target role.",
                undefined,
                "SKILLS_REQUIRED"
            );
        }
        return {
            type: "custom",
            key: null,
            title: payload.customRole.title.trim(),
            jobId: null,
            requiredSkills: reqSkills,
            preferredSkills: prefSkills
        };
    }

    throw AppError.badRequest(
        "Provide either a targetRoleKey, a published jobId, or a customRole specification.",
        undefined,
        "TARGET_ROLE_REQUIRED"
    );
}

async function analyzeSkillGap(actor, payload) {
    const targetRole = await resolveTargetRoleSpec(payload);
    const { resume, parsed } = await resolveAndParseOwnedResume(actor, payload.resumeId);

    let profileSkills = [];
    if (payload.includeProfileSkills !== false) {
        try {
            const profile = await CandidateProfile.findOne({ userId: actor._id })
                .select("skills")
                .lean();
            profileSkills = Array.isArray(profile?.skills) ? profile.skills : [];
        } catch {
            profileSkills = [];
        }
    }

    // Do not produce a misleading 0% evidence score when no readable text was extracted
    if ((parsed.extractedData?.wordCount || 0) === 0 && profileSkills.length === 0) {
        const failedAnalysis = await ResumeAnalysis.create({
            userId: actor._id,
            resumeId: resume._id,
            originalFilename: resume.originalFilename,
            analysisMode: "parsed_only",
            processingStatus: parsed.processingStatus === "ocr_required" ? "ocr_required" : "failed",
            parserSource: parsed.parserSource,
            ocrAttempted: Boolean(parsed.ocrAttempted),
            ocrAvailable: parsed.ocrAvailable ?? null,
            parserWarnings: [
                ...parsed.warnings,
                "Skill gap analysis was not scored because no readable text could be extracted from this resume. Upload a text-based PDF/DOCX or enable OCR."
            ],
            extractedData: parsed.extractedData,
            targetRole
        });
        return failedAnalysis;
    }

    const skillGapAnalysis = computeSkillGapAnalysis({
        extractedSkills: parsed.extractedData.skills,
        profileSkills,
        requiredSkills: targetRole.requiredSkills,
        preferredSkills: targetRole.preferredSkills,
        roleTitle: targetRole.title
    });

    // Optional FastAPI lexical TF-IDF signal (falls back gracefully to rule-based matcher)
    let lexicalAnalysis = {
        lexicalSimilarity: null,
        isCalibratedPercentage: false,
        topOverlappingTerms: [],
        matcherSource: "rule_based_fallback",
        explanation: "Rule-based canonical skill coverage used (internal ML service not configured or unavailable)."
    };

    if (mlClient.isConfigured()) {
        const resumeSummaryText = [
            ...(parsed.extractedData.skills || []),
            ...(parsed.extractedData.experience || []).map((e) => `${e.title || ""} ${(e.highlights || []).join(" ")}`),
            ...(parsed.extractedData.projects || []).map((p) => `${p.name || ""} ${p.description || ""}`),
            ...(parsed.extractedData.certifications || [])
        ].join(" ").trim();

        const jobSummaryText = [
            targetRole.title || "",
            ...(targetRole.requiredSkills || []),
            ...(targetRole.preferredSkills || [])
        ].join(" ").trim();

        const mlMatch = await mlClient.matchResumeToJob({
            resumeText: resumeSummaryText,
            jobText: jobSummaryText,
            requiredSkills: targetRole.requiredSkills || [],
            preferredSkills: targetRole.preferredSkills || [],
            meta: {
                feature: "resume_intelligence",
                userId: actor?._id || null,
                organizationId: actor?.organizationId || null
            }
        });

        if (mlMatch.ok && mlMatch.data) {
            lexicalAnalysis = {
                lexicalSimilarity: mlMatch.data.lexical_similarity ?? mlMatch.data.tfidf_cosine_similarity ?? null,
                isCalibratedPercentage: false,
                topOverlappingTerms: Array.isArray(mlMatch.data.top_overlapping_terms)
                    ? mlMatch.data.top_overlapping_terms
                    : [],
                matcherSource: "ml_service_tfidf",
                explanation: String(mlMatch.data.explanation || "")
            };
        }
    }

    const analysis = await ResumeAnalysis.create({
        userId: actor._id,
        resumeId: resume._id,
        originalFilename: resume.originalFilename,
        analysisMode: "role_comparison",
        processingStatus: parsed.processingStatus,
        parserSource: parsed.parserSource,
        ocrAttempted: Boolean(parsed.ocrAttempted),
        ocrAvailable: parsed.ocrAvailable ?? null,
        parserWarnings: parsed.warnings,
        extractedData: parsed.extractedData,
        targetRole,
        skillGapAnalysis,
        lexicalAnalysis
    });

    return analysis;
}

async function getLatestAnalysis(actor) {
    const analysis = await ResumeAnalysis.findOne({ userId: actor._id })
        .sort({ createdAt: -1 });
    if (!analysis) {
        throw AppError.notFound("No resume analysis found yet", "ANALYSIS_NOT_FOUND");
    }
    return analysis;
}

async function listMyAnalyses(actor, query = {}) {
    const { page, limit, skip } = parsePagination(query, { defaultLimit: 10, maxLimit: 30 });
    const filter = { userId: actor._id };

    const [items, total] = await Promise.all([
        ResumeAnalysis.find(filter)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit),
        ResumeAnalysis.countDocuments(filter)
    ]);

    return { items, page, limit, total };
}

async function getAnalysisById(actor, analysisId) {
    const analysis = await ResumeAnalysis.findById(analysisId);
    if (!analysis || String(analysis.userId) !== String(actor._id)) {
        throw AppError.notFound("Resume analysis not found", "ANALYSIS_NOT_FOUND");
    }
    return analysis;
}

async function createOrRefreshRoadmap(actor, { analysisId, maxVideosPerSkill = 3, level = "beginner" }) {
    const analysis = await ResumeAnalysis.findById(analysisId);
    if (!analysis || String(analysis.userId) !== String(actor._id)) {
        throw AppError.notFound("Resume analysis not found", "ANALYSIS_NOT_FOUND");
    }

    if (
        analysis.analysisMode !== "role_comparison" ||
        analysis.processingStatus === "failed" ||
        analysis.processingStatus === "ocr_required" ||
        (analysis.extractedData?.wordCount || 0) === 0
    ) {
        throw AppError.badRequest(
            "Cannot generate a learning roadmap from an unreadable or empty resume analysis. Parse a readable resume and run skill gap analysis first.",
            undefined,
            "ROLE_COMPARISON_REQUIRED"
        );
    }

    const existingRoadmap = await LearningRoadmap.findOne({
        userId: actor._id,
        analysisId: analysis._id
    });

    const previousStateBySkill = new Map();
    if (existingRoadmap && Array.isArray(existingRoadmap.items)) {
        for (const item of existingRoadmap.items) {
            previousStateBySkill.set(item.normalizedSkill, {
                status: item.status,
                notes: item.notes
            });
        }
    }

    const gapItems = [
        ...(analysis.skillGapAnalysis?.missingRequiredSkills || []).map((g) => ({
            skill: g.skill,
            category: "required",
            priority: g.priority || "high",
            learningObjective: g.learningObjective
        })),
        ...(analysis.skillGapAnalysis?.missingPreferredSkills || []).map((g) => ({
            skill: g.skill,
            category: "preferred",
            priority: g.priority || "medium",
            learningObjective: g.learningObjective
        }))
    ].slice(0, 12); // Cap per-roadmap YouTube lookups to protect API quota

    const enrichedItems = [];
    for (const gap of gapItems) {
        const normalizedSkill = gap.skill.toLowerCase();
        const prev = previousStateBySkill.get(normalizedSkill);

        let videoResult;
        try {
            videoResult = await searchLearningVideos({
                skill: gap.skill,
                level,
                maxResults: maxVideosPerSkill
            });
        } catch {
            videoResult = {
                source: "search_link_fallback",
                reason: "TOPIC_SKIPPED",
                videos: [],
                fallbackSearchUrl: buildSearchUrl(gap.skill, level)
            };
        }

        enrichedItems.push({
            skill: gap.skill,
            normalizedSkill,
            category: gap.category,
            learningObjective: gap.learningObjective,
            priority: gap.priority,
            status: prev?.status || "not_started",
            notes: prev?.notes || "",
            recommendedVideos: videoResult.videos || [],
            fallbackSearchUrl: videoResult.fallbackSearchUrl || buildSearchUrl(gap.skill, level),
            videoSource: videoResult.source || "search_link_fallback",
            videoStatusReason: videoResult.reason || "",
            updatedAt: new Date()
        });
    }

    const targetRoleTitle = analysis.targetRole?.title || "Target Role";

    if (existingRoadmap) {
        existingRoadmap.targetRoleTitle = targetRoleTitle;
        existingRoadmap.items = enrichedItems;
        await existingRoadmap.save();
        return existingRoadmap;
    }

    const roadmap = await LearningRoadmap.create({
        userId: actor._id,
        analysisId: analysis._id,
        targetRoleTitle,
        items: enrichedItems
    });

    return roadmap;
}

async function listMyRoadmaps(actor) {
    return LearningRoadmap.find({ userId: actor._id }).sort({ createdAt: -1 }).limit(20);
}

async function getRoadmapById(actor, roadmapId) {
    const roadmap = await LearningRoadmap.findById(roadmapId);
    if (!roadmap || String(roadmap.userId) !== String(actor._id)) {
        throw AppError.notFound("Learning roadmap not found", "ROADMAP_NOT_FOUND");
    }
    return roadmap;
}

async function updateRoadmapItemProgress(actor, roadmapId, itemId, payload) {
    const roadmap = await LearningRoadmap.findById(roadmapId);
    if (!roadmap || String(roadmap.userId) !== String(actor._id)) {
        throw AppError.notFound("Learning roadmap not found", "ROADMAP_NOT_FOUND");
    }

    const item = roadmap.items.id(itemId);
    if (!item) {
        throw AppError.notFound("Roadmap item not found", "ROADMAP_ITEM_NOT_FOUND");
    }

    if (payload.status !== undefined) {
        item.status = payload.status;
    }
    if (payload.notes !== undefined) {
        item.notes = payload.notes;
    }
    item.updatedAt = new Date();

    await roadmap.save();
    return roadmap;
}

module.exports = {
    listTargetRoles,
    parseCandidateResume,
    analyzeSkillGap,
    getLatestAnalysis,
    listMyAnalyses,
    getAnalysisById,
    createOrRefreshRoadmap,
    listMyRoadmaps,
    getRoadmapById,
    updateRoadmapItemProgress
};
