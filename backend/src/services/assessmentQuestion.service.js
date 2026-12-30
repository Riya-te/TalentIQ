const { AssessmentQuestion } = require("../models/AssessmentQuestion");
const { Assessment } = require("../models/Assessment");
const { AssessmentAttempt } = require("../models/AssessmentAttempt");
const { DiscountCoupon } = require("../models/DiscountCoupon");
const { AssessmentConfiguration } = require("../models/AssessmentConfiguration");
const {
    DEFAULT_DISCOUNT_TIERS,
    getCategoryForSubject,
    getSubjectLabel,
    normalizeQuestionHash
} = require("../config/assessmentCatalog");
const { aiGeneratedBatchSchema } = require("../validators/assessment.validator");
const llmProvider = require("./llmProvider.service");
const { recordAuditLog } = require("./auditLog.service");
const { parsePagination } = require("../utils/pagination");
const AppError = require("../utils/AppError");
const logger = require("../config/logger");

function escapeRegex(value) {
    return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripJsonCodeFences(rawText) {
    const trimmed = String(rawText || "").trim();
    const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    return fenced ? fenced[1].trim() : trimmed;
}

function buildGenerationPrompts({ subject, topic, difficulty, count }) {
    const subjectLabel = getSubjectLabel(subject);
    const systemInstruction = [
        "You are a senior technical assessment author.",
        "Return ONLY valid JSON matching this exact structure (no markdown fences, no commentary):",
        '{"questions":[{"questionText":"...","options":["...","...","...","..."],"correctOptionIndex":0,"explanation":"...","topic":"...","estimatedSeconds":60}]}',
        "Strict rules:",
        "- Every question must be technically accurate, unambiguous, and self-contained.",
        "- Provide EXACTLY 4 distinct, non-empty answer options.",
        "- Exactly ONE option must be unambiguously correct (correctOptionIndex is 0, 1, 2, or 3).",
        "- Do not use trick phrasing, 'All of the above', or 'None of the above'.",
        "- Provide a clear, concise explanation proving why the correct option is right.",
        "- Do not include duplicate questions within the batch."
    ].join("\n");

    const userPrompt = `Generate ${count} unique ${difficulty}-level multiple-choice questions on subject "${subjectLabel}" focused on topic "${topic}".`;
    return { systemInstruction, userPrompt };
}

function parseAndValidateBatch(rawText) {
    const cleaned = stripJsonCodeFences(rawText);
    let parsedJson;
    try {
        parsedJson = JSON.parse(cleaned);
    } catch {
        return { ok: false, error: "AI response was not valid JSON" };
    }

    // Accept either { questions: [...] } or a bare JSON array safely wrapped
    const normalizedInput = Array.isArray(parsedJson) ? { questions: parsedJson } : parsedJson;
    const result = aiGeneratedBatchSchema.safeParse(normalizedInput);
    if (!result.success) {
        return {
            ok: false,
            error: "AI response failed strict MCQ schema validation",
            issues: result.error.issues.slice(0, 5).map((i) => i.message)
        };
    }

    return { ok: true, questions: result.data.questions };
}

/**
 * Generates a batch of technical MCQs via Gemini, validates strictly against Zod,
 * deduplicates against the batch and existing DB records, and ALWAYS saves them as
 * `pending_review` — mandatory Super Admin approval is strictly enforced before publication.
 */
async function generateQuestionsWithAi(actor, { subject, topic, difficulty, count = 5 }, requestId = "") {
    const { systemInstruction, userPrompt } = buildGenerationPrompts({ subject, topic, difficulty, count });
    const category = getCategoryForSubject(subject);
    if (!category) {
        throw AppError.badRequest("Unsupported assessment subject.", undefined, "INVALID_SUBJECT");
    }

    let validated = null;
    let lastError = "";
    let usedModel = "";

    // Allow at most 1 retry when Gemini returns invalid/malformed JSON
    for (let attempt = 0; attempt < 2; attempt += 1) {
        const reply = await llmProvider.generateReply({
            systemInstruction,
            messages: [{ role: "user", content: userPrompt }],
            responseMimeType: "application/json",
            maxOutputTokens: 3500,
            meta: {
                feature: "assessment_generation",
                operation: "generate_questions",
                userId: actor?._id || null
            }
        });
        usedModel = reply.model || "";

        const check = parseAndValidateBatch(reply.text);
        if (check.ok) {
            validated = check.questions;
            break;
        }
        lastError = check.error;
        logger.warn("AI question batch failed validation", {
            subject,
            difficulty,
            attempt: attempt + 1,
            reason: check.error
        });
    }

    if (!validated) {
        throw new AppError(
            lastError || "Unable to generate valid assessment questions right now. Please try again.",
            502,
            "AI_QUESTION_VALIDATION_FAILED"
        );
    }

    // Deduplicate inside batch and against existing question bank
    const candidateHashes = new Map();
    let duplicatesSkipped = 0;
    for (const q of validated) {
        const hash = normalizeQuestionHash(q.questionText);
        if (candidateHashes.has(hash)) {
            duplicatesSkipped += 1;
            continue;
        }
        candidateHashes.set(hash, q);
    }

    const existing = await AssessmentQuestion.find({
        scope: "global",
        subject,
        questionHash: { $in: [...candidateHashes.keys()] }
    })
        .select("questionHash")
        .lean();
    const existingHashes = new Set(existing.map((e) => e.questionHash));

    const created = [];
    for (const [hash, q] of candidateHashes.entries()) {
        if (existingHashes.has(hash)) {
            duplicatesSkipped += 1;
            continue;
        }

        try {
            const doc = await AssessmentQuestion.create({
                scope: "global",
                organizationId: null,
                subject,
                category,
                topic: q.topic || topic,
                difficulty,
                questionText: q.questionText,
                questionHash: hash,
                options: q.options,
                correctOptionIndex: q.correctOptionIndex,
                explanation: q.explanation,
                estimatedSeconds: q.estimatedSeconds || 60,
                source: "ai_gemini",
                // Mandatory review gate: AI-generated questions NEVER auto-publish
                status: "pending_review",
                generationModel: usedModel,
                createdBy: actor._id
            });
            created.push({
                ...doc.toJSON(),
                correctOptionIndex: q.correctOptionIndex,
                explanation: q.explanation
            });
        } catch (err) {
            if (err && err.code === 11000) {
                duplicatesSkipped += 1;
                continue;
            }
            throw err;
        }
    }

    await recordAuditLog({
        actor,
        action: "assessment.questions_generated",
        category: "system",
        targetType: "AssessmentQuestion",
        targetId: `${subject}:${difficulty}`,
        requestId,
        severity: "info",
        result: "success",
        summary: `Generated ${created.length} AI MCQ(s) pending review for ${subject} (${difficulty}); skipped ${duplicatesSkipped} duplicate(s)`,
        metadata: { subject, difficulty, requested: count, createdCount: created.length, duplicatesSkipped, model: usedModel }
    });

    return {
        created,
        createdCount: created.length,
        duplicatesSkipped,
        status: "pending_review",
        reviewRequired: true,
        model: usedModel
    };
}

async function listQuestions(query = {}) {
    const { page, limit, skip } = parsePagination(query, { defaultLimit: 20, maxLimit: 100 });
    const filter = { scope: { $ne: "organization" } };
    if (query.subject) filter.subject = query.subject;
    if (query.category) filter.category = query.category;
    if (query.difficulty) filter.difficulty = query.difficulty;
    if (query.status) filter.status = query.status;
    if (query.source) filter.source = query.source;
    if (query.search) {
        const re = new RegExp(escapeRegex(query.search), "i");
        filter.$or = [{ questionText: re }, { topic: re }];
    }

    // Super Admin question bank explicitly selects answer key & explanation for mandatory review
    const [items, total] = await Promise.all([
        AssessmentQuestion.find(filter)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .select("+correctOptionIndex +explanation")
            .lean(),
        AssessmentQuestion.countDocuments(filter)
    ]);

    return { items, page, limit, total };
}

async function createManualQuestion(actor, data, requestId = "") {
    const category = getCategoryForSubject(data.subject);
    if (!category) {
        throw AppError.badRequest("Unsupported assessment subject.", undefined, "INVALID_SUBJECT");
    }

    const questionHash = normalizeQuestionHash(data.questionText);
    const existing = await AssessmentQuestion.findOne({ subject: data.subject, questionHash }).select("_id").lean();
    if (existing) {
        throw AppError.conflict("A question with the same text already exists for this subject.", "DUPLICATE_QUESTION");
    }

    const initialStatus = data.status === "approved" ? "approved" : "pending_review";
    const doc = await AssessmentQuestion.create({
        scope: "global",
        organizationId: null,
        subject: data.subject,
        category,
        topic: data.topic,
        difficulty: data.difficulty,
        questionText: data.questionText,
        questionHash,
        options: data.options,
        correctOptionIndex: data.correctOptionIndex,
        explanation: data.explanation,
        estimatedSeconds: data.estimatedSeconds || 60,
        source: "manual",
        status: initialStatus,
        createdBy: actor._id,
        ...(initialStatus === "approved" ? { reviewedBy: actor._id, reviewedAt: new Date() } : {})
    });

    await recordAuditLog({
        actor,
        action: "assessment.question_created",
        category: "system",
        targetType: "AssessmentQuestion",
        targetId: doc._id,
        requestId,
        severity: "info",
        result: "success",
        summary: `Created manual ${data.subject} question (${initialStatus})`,
        metadata: { subject: data.subject, difficulty: data.difficulty, status: initialStatus }
    });

    return {
        ...doc.toJSON(),
        correctOptionIndex: data.correctOptionIndex,
        explanation: data.explanation
    };
}

async function updateQuestion(actor, questionId, data, requestId = "") {
    const question = await AssessmentQuestion.findById(questionId).select("+correctOptionIndex +explanation");
    if (!question) {
        throw AppError.notFound("Assessment question not found.", "QUESTION_NOT_FOUND");
    }

    const previousStatus = question.status;
    if (data.questionText !== undefined) {
        const nextHash = normalizeQuestionHash(data.questionText);
        if (nextHash !== question.questionHash) {
            const dup = await AssessmentQuestion.findOne({
                subject: question.subject,
                questionHash: nextHash,
                _id: { $ne: question._id }
            }).select("_id").lean();
            if (dup) {
                throw AppError.conflict("Another question with this text already exists for this subject.", "DUPLICATE_QUESTION");
            }
            question.questionText = data.questionText;
            question.questionHash = nextHash;
        }
    }

    for (const field of ["topic", "difficulty", "options", "correctOptionIndex", "explanation", "estimatedSeconds"]) {
        if (data[field] !== undefined) question[field] = data[field];
    }

    if (data.status !== undefined) {
        question.status = data.status;
        if (["approved", "rejected", "disabled"].includes(data.status)) {
            question.reviewedBy = actor._id;
            question.reviewedAt = new Date();
        }
    }

    await question.save();

    await recordAuditLog({
        actor,
        action: "assessment.question_updated",
        category: "system",
        targetType: "AssessmentQuestion",
        targetId: question._id,
        requestId,
        severity: data.status === "disabled" ? "warning" : "info",
        result: "success",
        summary: `Updated question ${question._id} status ${previousStatus} → ${question.status}`,
        metadata: { previousStatus, nextStatus: question.status, subject: question.subject }
    });

    return {
        ...question.toJSON(),
        correctOptionIndex: question.correctOptionIndex,
        explanation: question.explanation
    };
}

/**
 * Strictly enforces mandatory Super Admin approval:
 * published assessments may ONLY reference questions whose status is `approved`.
 */
async function assertQuestionsApprovedForPublish(questionIds, requiredCount) {
    const uniqueIds = [...new Set((questionIds || []).map(String))];
    if (uniqueIds.length < requiredCount) {
        throw AppError.badRequest(
            `At least ${requiredCount} approved questions are required to publish this assessment (got ${uniqueIds.length}).`,
            undefined,
            "INSUFFICIENT_APPROVED_QUESTIONS"
        );
    }

    const approved = await AssessmentQuestion.find({
        _id: { $in: uniqueIds },
        status: "approved"
    }).select("_id").lean();

    if (approved.length !== uniqueIds.length) {
        throw AppError.badRequest(
            "All questions in a published assessment must be reviewed and approved by Super Admin first.",
            undefined,
            "UNAPPROVED_QUESTIONS"
        );
    }
}

async function listAdminAssessments() {
    const [assessments, questionCounts] = await Promise.all([
        Assessment.find({}).sort({ createdAt: -1 }).lean(),
        AssessmentQuestion.find({}).select("status subject").lean()
    ]);

    const qStats = { total: questionCounts.length, pending_review: 0, approved: 0, rejected: 0, disabled: 0 };
    for (const q of questionCounts) {
        if (qStats[q.status] !== undefined) qStats[q.status] += 1;
    }

    return {
        assessments,
        questionBankStats: qStats
    };
}

async function createAssessment(actor, data, requestId = "") {
    const category = getCategoryForSubject(data.subject);
    if (!category) {
        throw AppError.badRequest("Unsupported assessment subject.", undefined, "INVALID_SUBJECT");
    }

    if (data.status === "published") {
        await assertQuestionsApprovedForPublish(data.questionIds, data.totalQuestions);
    }

    const assessment = await Assessment.create({
        scope: "global",
        organizationId: null,
        createdByRole: "super_admin",
        visibility: "public",
        title: data.title,
        description: data.description || "",
        subject: data.subject,
        category,
        topic: data.topic || "",
        difficulty: data.difficulty,
        durationSeconds: data.durationSeconds,
        totalQuestions: data.totalQuestions,
        passingPercentage: data.passingPercentage ?? 70,
        questionIds: [...new Set((data.questionIds || []).map(String))],
        randomizeQuestions: data.randomizeQuestions !== false,
        randomizeOptions: data.randomizeOptions !== false,
        status: data.status || "draft",
        createdBy: actor._id
    });

    await recordAuditLog({
        actor,
        action: "assessment.created",
        category: "system",
        targetType: "Assessment",
        targetId: assessment._id,
        requestId,
        severity: "info",
        result: "success",
        summary: `Created assessment "${assessment.title}" (${assessment.status})`,
        metadata: { subject: assessment.subject, difficulty: assessment.difficulty, status: assessment.status }
    });

    return assessment;
}

async function updateAssessment(actor, assessmentId, data, requestId = "") {
    const assessment = await Assessment.findById(assessmentId);
    if (!assessment) {
        throw AppError.notFound("Assessment not found.", "ASSESSMENT_NOT_FOUND");
    }

    const nextStatus = data.status !== undefined ? data.status : assessment.status;
    const nextQuestionIds = data.questionIds !== undefined ? data.questionIds : assessment.questionIds;
    const nextTotal = data.totalQuestions !== undefined ? data.totalQuestions : assessment.totalQuestions;

    if (nextStatus === "published") {
        await assertQuestionsApprovedForPublish(nextQuestionIds, nextTotal);
    }

    for (const field of [
        "title",
        "description",
        "topic",
        "difficulty",
        "durationSeconds",
        "totalQuestions",
        "passingPercentage",
        "randomizeQuestions",
        "randomizeOptions",
        "status"
    ]) {
        if (data[field] !== undefined) assessment[field] = data[field];
    }
    if (data.questionIds !== undefined) {
        assessment.questionIds = [...new Set(data.questionIds.map(String))];
    }

    await assessment.save();

    await recordAuditLog({
        actor,
        action: "assessment.updated",
        category: "system",
        targetType: "Assessment",
        targetId: assessment._id,
        requestId,
        severity: "info",
        result: "success",
        summary: `Updated assessment "${assessment.title}" (${assessment.status})`,
        metadata: { status: assessment.status, questionCount: assessment.questionIds.length }
    });

    return assessment;
}

async function deleteGlobalQuestion(actor, questionId, requestId = "") {
    const question = await AssessmentQuestion.findOne({ _id: questionId, scope: { $ne: "organization" } });
    if (!question) {
        throw AppError.notFound("Global assessment question not found.", "QUESTION_NOT_FOUND");
    }

    const usedInAssessment = await Assessment.findOne({ questionIds: question._id }).select("_id").lean();
    if (usedInAssessment) {
        throw AppError.conflict(
            "Cannot delete a question referenced by an existing assessment. Disable it instead to preserve history.",
            "QUESTION_IN_USE"
        );
    }

    await AssessmentQuestion.deleteOne({ _id: question._id });

    await recordAuditLog({
        actor,
        action: "assessment.question_deleted",
        category: "system",
        targetType: "AssessmentQuestion",
        targetId: question._id,
        requestId,
        severity: "warning",
        result: "success",
        summary: `Deleted unused global ${question.subject} question`
    });

    return { deleted: true, id: question._id };
}

async function getAssessmentConfiguration() {
    const doc = await AssessmentConfiguration.findOne({ key: "default" }).lean();
    return doc || {
        key: "default",
        enabled: true,
        defaultPassingPercentage: 70,
        discountTiers: DEFAULT_DISCOUNT_TIERS,
        couponExpiryDays: 30,
        retakeCooldownHours: 24,
        maxAttemptsPerMonth: 3,
        maxActiveCouponsPerCandidate: 1
    };
}

async function updateAssessmentConfiguration(actor, data, requestId = "") {
    const updates = {};
    for (const field of [
        "enabled",
        "defaultPassingPercentage",
        "discountTiers",
        "couponExpiryDays",
        "retakeCooldownHours",
        "maxAttemptsPerMonth",
        "maxActiveCouponsPerCandidate"
    ]) {
        if (data[field] !== undefined) updates[field] = data[field];
    }
    updates.updatedBy = actor._id;

    const updated = await AssessmentConfiguration.findOneAndUpdate(
        { key: "default" },
        { $set: updates, $setOnInsert: { key: "default" } },
        { upsert: true, returnDocument: "after", runValidators: true }
    );

    await recordAuditLog({
        actor,
        action: "assessment.configuration_updated",
        category: "settings",
        targetType: "AssessmentConfiguration",
        targetId: "default",
        requestId,
        severity: "info",
        result: "success",
        summary: "Updated global assessment rules and discount configuration"
    });

    return updated;
}

async function getPlatformAssessmentAnalytics() {
    const [assessments, attempts, questions] = await Promise.all([
        Assessment.find({}).select("scope organizationId subject difficulty status").lean(),
        AssessmentAttempt.find({})
            .select("candidateId assessmentId organizationId status percentage timeTakenSeconds subjectBreakdown createdAt")
            .lean(),
        AssessmentQuestion.find({ scope: { $ne: "organization" } }).select("status subject difficulty usageCount").lean()
    ]);

    const completed = attempts.filter((a) => a.status === "submitted" || a.status === "auto_submitted");
    const avgScore = completed.length > 0
        ? Number((completed.reduce((s, a) => s + (Number(a.percentage) || 0), 0) / completed.length).toFixed(1))
        : 0;
    const avgTimeSeconds = completed.length > 0
        ? Math.round(completed.reduce((s, a) => s + (Number(a.timeTakenSeconds) || 0), 0) / completed.length)
        : 0;

    const activeCandidates = new Set(attempts.map((a) => String(a.candidateId))).size;
    const scoreBuckets = [
        { band: "90-100", count: 0 },
        { band: "80-89", count: 0 },
        { band: "70-79", count: 0 },
        { band: "<70", count: 0 }
    ];
    for (const a of completed) {
        const pct = Number(a.percentage) || 0;
        if (pct >= 90) scoreBuckets[0].count += 1;
        else if (pct >= 80) scoreBuckets[1].count += 1;
        else if (pct >= 70) scoreBuckets[2].count += 1;
        else scoreBuckets[3].count += 1;
    }

    const assessmentMap = new Map(assessments.map((a) => [String(a._id), a]));
    const subjectMap = new Map();
    const diffMap = new Map();
    for (const a of completed) {
        const meta = assessmentMap.get(String(a.assessmentId));
        const subj = meta?.subject || "unknown";
        const diff = meta?.difficulty || "unknown";
        if (!subjectMap.has(subj)) subjectMap.set(subj, { subject: subj, attempts: 0, scoreSum: 0 });
        const sb = subjectMap.get(subj);
        sb.attempts += 1;
        sb.scoreSum += Number(a.percentage) || 0;

        if (!diffMap.has(diff)) diffMap.set(diff, { difficulty: diff, attempts: 0, scoreSum: 0 });
        const db = diffMap.get(diff);
        db.attempts += 1;
        db.scoreSum += Number(a.percentage) || 0;
    }

    const qStats = { total: questions.length, pending_review: 0, approved: 0, rejected: 0, disabled: 0 };
    for (const q of questions) {
        if (qStats[q.status] !== undefined) qStats[q.status] += 1;
    }

    return {
        available: assessments.length > 0 || attempts.length > 0,
        totalAssessments: assessments.length,
        globalAssessments: assessments.filter((a) => (a.scope || "global") === "global").length,
        organizationAssessments: assessments.filter((a) => a.scope === "organization").length,
        totalAttempts: attempts.length,
        completedAttempts: completed.length,
        completionRate: attempts.length > 0 ? Number(((completed.length / attempts.length) * 100).toFixed(1)) : 0,
        averageScore: avgScore,
        averageTimeSeconds: avgTimeSeconds,
        activeCandidates,
        scoreDistribution: completed.length > 0 ? scoreBuckets : [],
        subjectParticipation: [...subjectMap.values()].map((s) => ({
            subject: s.subject,
            attempts: s.attempts,
            averageScore: Number((s.scoreSum / s.attempts).toFixed(1))
        })),
        difficultyPerformance: [...diffMap.values()].map((d) => ({
            difficulty: d.difficulty,
            attempts: d.attempts,
            averageScore: Number((d.scoreSum / d.attempts).toFixed(1))
        })),
        questionBankStats: qStats
    };
}

async function getDiscountsOverview(query = {}) {
    const { page, limit, skip } = parsePagination(query, { defaultLimit: 25, maxLimit: 100 });
    const now = Date.now();
    const [allCoupons, total, config] = await Promise.all([
        DiscountCoupon.find({})
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .populate("candidateId", "fullName email")
            .populate("assessmentId", "title subject")
            .lean(),
        DiscountCoupon.countDocuments({}),
        getAssessmentConfiguration()
    ]);

    const allStats = await DiscountCoupon.find({}).select("status expiresAt discountAmountPaise").lean();
    let activeCount = 0;
    let redeemedCount = 0;
    let expiredCount = 0;
    let reservedCount = 0;
    let totalRedeemedDiscountPaise = 0;
    for (const c of allStats) {
        if (c.status === "redeemed") {
            redeemedCount += 1;
            totalRedeemedDiscountPaise += Number(c.discountAmountPaise) || 0;
        } else if (c.status === "reserved") {
            reservedCount += 1;
        } else if (c.status === "expired" || (c.expiresAt && new Date(c.expiresAt).getTime() <= now)) {
            expiredCount += 1;
        } else {
            activeCount += 1;
        }
    }

    return {
        stats: {
            totalIssued: allStats.length,
            active: activeCount,
            reserved: reservedCount,
            redeemed: redeemedCount,
            expired: expiredCount,
            redemptionRate: allStats.length > 0 ? Number(((redeemedCount / allStats.length) * 100).toFixed(1)) : 0,
            totalRedeemedDiscountInr: Number((totalRedeemedDiscountPaise / 100).toFixed(2))
        },
        configuration: config,
        coupons: allCoupons.map((c) => ({
            ...c,
            effectiveStatus:
                c.status === "active" && c.expiresAt && new Date(c.expiresAt).getTime() <= now
                    ? "expired"
                    : c.status
        })),
        meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
    };
}

module.exports = {
    generateQuestionsWithAi,
    listQuestions,
    createManualQuestion,
    updateQuestion,
    deleteGlobalQuestion,
    listAdminAssessments,
    createAssessment,
    updateAssessment,
    assertQuestionsApprovedForPublish,
    getAssessmentConfiguration,
    updateAssessmentConfiguration,
    getPlatformAssessmentAnalytics,
    getDiscountsOverview
};
