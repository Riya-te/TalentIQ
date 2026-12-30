const { AssessmentQuestion } = require("../models/AssessmentQuestion");
const { Assessment } = require("../models/Assessment");
const { AssessmentAssignment } = require("../models/AssessmentAssignment");
const { AssessmentAttempt } = require("../models/AssessmentAttempt");
const { Application } = require("../models/Application");
const { User, DEFAULT_RECRUITER_PERMISSIONS } = require("../models/User");
const {
    getCategoryForSubject,
    normalizeQuestionHash
} = require("../config/assessmentCatalog");
const { getAssessmentConfiguration } = require("./assessmentQuestion.service");
const { recordAuditLog } = require("./auditLog.service");
const { requireOrganizationId } = require("../utils/tenant");
const { parsePagination } = require("../utils/pagination");
const { toCsv } = require("../utils/csv");
const AppError = require("../utils/AppError");

function escapeRegex(value) {
    return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Browse Super Admin-approved GLOBAL questions only.
 * STRICT SECURITY: correctOptionIndex and explanation are NEVER selected/returned in library previews.
 */
async function listGlobalLibraryQuestions(query = {}, actor = null) {
    // Allow Organization Admin to disable the optional global library for their org
    if (actor && actor.role === "recruiter") {
        const { Organization } = require("../models/Organization");
        const org = await Organization.findById(actor.organizationId).select("policies").lean();
        if (org?.policies?.allowGlobalQuestionLibrary === false) {
            throw AppError.forbidden(
                "Your Organization Admin has disabled browsing the global question library.",
                "GLOBAL_LIBRARY_DISABLED"
            );
        }
    }

    const { page, limit, skip } = parsePagination(query, { defaultLimit: 20, maxLimit: 100 });
    const filter = {
        scope: "global",
        status: "approved"
    };
    if (query.subject) filter.subject = query.subject;
    if (query.category) filter.category = query.category;
    if (query.difficulty) filter.difficulty = query.difficulty;
    if (query.search) {
        const re = new RegExp(escapeRegex(query.search), "i");
        filter.$or = [{ questionText: re }, { topic: re }];
    }

    const [items, total] = await Promise.all([
        AssessmentQuestion.find(filter)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .select("subject category topic difficulty questionText options estimatedSeconds usageCount source scope")
            .lean(),
        AssessmentQuestion.countDocuments(filter)
    ]);

    return { items, page, limit, total };
}

async function listOrgQuestions(actor, query = {}) {
    const organizationId = requireOrganizationId(actor);
    const { page, limit, skip } = parsePagination(query, { defaultLimit: 20, maxLimit: 100 });
    const filter = { scope: "organization", organizationId };
    if (query.subject) filter.subject = query.subject;
    if (query.difficulty) filter.difficulty = query.difficulty;
    if (query.status) filter.status = query.status;
    if (query.search) {
        const re = new RegExp(escapeRegex(query.search), "i");
        filter.$or = [{ questionText: re }, { topic: re }];
    }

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

async function createOrgQuestion(actor, data, requestId = "") {
    const organizationId = requireOrganizationId(actor);
    const category = getCategoryForSubject(data.subject);
    if (!category) {
        throw AppError.badRequest("Unsupported subject.", undefined, "INVALID_SUBJECT");
    }

    const questionHash = normalizeQuestionHash(data.questionText);
    const dup = await AssessmentQuestion.findOne({
        scope: "organization",
        organizationId,
        subject: data.subject,
        questionHash
    }).select("_id").lean();
    if (dup) {
        throw AppError.conflict("Your organization already has this question.", "DUPLICATE_QUESTION");
    }

    const status = data.status === "approved" ? "approved" : "pending_review";
    const doc = await AssessmentQuestion.create({
        scope: "organization",
        organizationId,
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
        status,
        createdBy: actor._id,
        reviewedBy: actor._id,
        reviewedAt: new Date()
    });

    await recordAuditLog({
        actor,
        action: "org_assessment.question_created",
        category: "organization",
        targetType: "AssessmentQuestion",
        targetId: doc._id,
        organizationId,
        requestId,
        severity: "info",
        result: "success",
        summary: `Created custom org ${data.subject} question`
    });

    return { ...doc.toJSON(), correctOptionIndex: data.correctOptionIndex, explanation: data.explanation };
}

async function updateOrgQuestion(actor, questionId, data, requestId = "") {
    const organizationId = requireOrganizationId(actor);
    const question = await AssessmentQuestion.findOne({
        _id: questionId,
        scope: "organization",
        organizationId
    }).select("+correctOptionIndex +explanation");

    if (!question) {
        throw AppError.notFound("Organization question not found.", "QUESTION_NOT_FOUND");
    }

    if (data.questionText !== undefined) {
        const nextHash = normalizeQuestionHash(data.questionText);
        if (nextHash !== question.questionHash) {
            const dup = await AssessmentQuestion.findOne({
                scope: "organization",
                organizationId,
                subject: question.subject,
                questionHash: nextHash,
                _id: { $ne: question._id }
            }).select("_id").lean();
            if (dup) {
                throw AppError.conflict("Your organization already has this question.", "DUPLICATE_QUESTION");
            }
            question.questionText = data.questionText;
            question.questionHash = nextHash;
        }
    }

    for (const field of ["topic", "difficulty", "options", "correctOptionIndex", "explanation", "estimatedSeconds", "status"]) {
        if (data[field] !== undefined) question[field] = data[field];
    }
    await question.save();

    await recordAuditLog({
        actor,
        action: "org_assessment.question_updated",
        category: "organization",
        targetType: "AssessmentQuestion",
        targetId: question._id,
        organizationId,
        requestId,
        severity: "info",
        result: "success",
        summary: `Updated custom org question ${question._id}`
    });

    return { ...question.toJSON(), correctOptionIndex: question.correctOptionIndex, explanation: question.explanation };
}

async function deleteOrgQuestion(actor, questionId, requestId = "") {
    const organizationId = requireOrganizationId(actor);
    const question = await AssessmentQuestion.findOne({
        _id: questionId,
        scope: "organization",
        organizationId
    });
    if (!question) {
        throw AppError.notFound("Organization question not found.", "QUESTION_NOT_FOUND");
    }

    const inUse = await Assessment.findOne({ organizationId, questionIds: question._id }).select("_id").lean();
    if (inUse) {
        throw AppError.conflict("Cannot delete a question used in an assessment. Disable it instead.", "QUESTION_IN_USE");
    }

    await AssessmentQuestion.deleteOne({ _id: question._id });

    await recordAuditLog({
        actor,
        action: "org_assessment.question_deleted",
        category: "organization",
        targetType: "AssessmentQuestion",
        targetId: question._id,
        organizationId,
        requestId,
        severity: "warning",
        result: "success",
        summary: `Deleted unused custom org question ${question._id}`
    });

    return { deleted: true, id: question._id };
}

/**
 * Ensures every question referenced by an org assessment is EITHER:
 * - Approved Global Question Bank item, OR
 * - Approved Custom Question belonging strictly to THIS organization.
 */
async function assertOrgQuestionsAllowed(organizationId, questionIds, requiredCount, isPublishing) {
    const uniqueIds = [...new Set((questionIds || []).map(String))];
    if (isPublishing && uniqueIds.length < requiredCount) {
        throw AppError.badRequest(
            `At least ${requiredCount} approved questions are required to publish (got ${uniqueIds.length}).`,
            undefined,
            "INSUFFICIENT_APPROVED_QUESTIONS"
        );
    }
    if (uniqueIds.length === 0) return uniqueIds;

    const allowed = await AssessmentQuestion.find({
        _id: { $in: uniqueIds },
        status: "approved",
        $or: [
            { scope: "global" },
            { scope: "organization", organizationId }
        ]
    }).select("_id").lean();

    if (allowed.length !== uniqueIds.length) {
        throw AppError.badRequest(
            "Assessments may only include approved global questions or your organization's approved custom questions.",
            undefined,
            "UNAUTHORIZED_OR_UNAPPROVED_QUESTIONS"
        );
    }
    return uniqueIds;
}

async function listOrgAssessments(actor, { publishedOnly = false } = {}) {
    const organizationId = requireOrganizationId(actor);
    const filter = { scope: "organization", organizationId };
    if (publishedOnly) filter.status = "published";
    return Assessment.find(filter).sort({ createdAt: -1 }).lean();
}

async function getOrgAssessment(actor, assessmentId) {
    const organizationId = requireOrganizationId(actor);
    const assessment = await Assessment.findOne({
        _id: assessmentId,
        scope: "organization",
        organizationId
    }).lean();
    if (!assessment) {
        throw AppError.notFound("Organization assessment not found.", "ASSESSMENT_NOT_FOUND");
    }
    return assessment;
}

async function assertRecruiterCanPublish(organizationId, actor, isPublishing) {
    if (!isPublishing || !actor || actor.role !== "recruiter") return;
    const { Organization } = require("../models/Organization");
    const org = await Organization.findById(organizationId).select("policies").lean();
    if (org?.policies?.requireOrgAdminPublishApproval === true) {
        throw AppError.forbidden(
            "Organization Admin approval is required before recruiters can publish assessments.",
            "ORG_ADMIN_APPROVAL_REQUIRED"
        );
    }
}

async function createOrgAssessment(actor, data, requestId = "") {
    const organizationId = requireOrganizationId(actor);
    const category = getCategoryForSubject(data.subject);
    if (!category) {
        throw AppError.badRequest("Unsupported subject.", undefined, "INVALID_SUBJECT");
    }

    const config = await getAssessmentConfiguration();
    const passing = data.passingPercentage ?? config.defaultPassingPercentage ?? 70;
    const isPublishing = data.status === "published";
    await assertRecruiterCanPublish(organizationId, actor, isPublishing);
    const validatedIds = await assertOrgQuestionsAllowed(organizationId, data.questionIds, data.totalQuestions, isPublishing);

    const assessment = await Assessment.create({
        scope: "organization",
        organizationId,
        createdByRole: actor.role === "admin" ? "admin" : "recruiter",
        visibility: data.visibility || "org_assigned",
        jobId: data.jobId || null,
        title: data.title,
        description: data.description || "",
        subject: data.subject,
        category,
        topic: data.topic || "",
        difficulty: data.difficulty,
        durationSeconds: data.durationSeconds,
        totalQuestions: data.totalQuestions,
        totalMarks: data.totalMarks ?? data.totalQuestions,
        passingPercentage: passing,
        questionIds: validatedIds,
        randomizeQuestions: data.randomizeQuestions !== false,
        randomizeOptions: data.randomizeOptions !== false,
        status: data.status || "draft",
        createdBy: actor._id
    });

    await recordAuditLog({
        actor,
        action: "org_assessment.created",
        category: "organization",
        targetType: "Assessment",
        targetId: assessment._id,
        organizationId,
        requestId,
        severity: "info",
        result: "success",
        summary: `Created org assessment "${assessment.title}" (${assessment.status})`
    });

    return assessment;
}

async function updateOrgAssessment(actor, assessmentId, data, requestId = "") {
    const organizationId = requireOrganizationId(actor);
    const assessment = await Assessment.findOne({
        _id: assessmentId,
        scope: "organization",
        organizationId
    });
    if (!assessment) {
        throw AppError.notFound("Organization assessment not found.", "ASSESSMENT_NOT_FOUND");
    }

    const nextStatus = data.status !== undefined ? data.status : assessment.status;
    const nextIds = data.questionIds !== undefined ? data.questionIds : assessment.questionIds;
    const nextTotal = data.totalQuestions !== undefined ? data.totalQuestions : assessment.totalQuestions;

    if (nextStatus === "published" && assessment.status !== "published") {
        await assertRecruiterCanPublish(organizationId, actor, true);
    }

    if (nextStatus === "published" || data.questionIds !== undefined) {
        assessment.questionIds = await assertOrgQuestionsAllowed(
            organizationId,
            nextIds,
            nextTotal,
            nextStatus === "published"
        );
    }

    for (const field of [
        "title",
        "description",
        "topic",
        "difficulty",
        "durationSeconds",
        "totalQuestions",
        "totalMarks",
        "passingPercentage",
        "randomizeQuestions",
        "randomizeOptions",
        "status"
    ]) {
        if (data[field] !== undefined) assessment[field] = data[field];
    }

    await assessment.save();

    await recordAuditLog({
        actor,
        action: "org_assessment.updated",
        category: "organization",
        targetType: "Assessment",
        targetId: assessment._id,
        organizationId,
        requestId,
        severity: "info",
        result: "success",
        summary: `Updated org assessment "${assessment.title}" (${assessment.status})`
    });

    return assessment;
}

/**
 * Assigns a published org assessment ONLY to a candidate who has applied to this organization.
 */
async function assignAssessmentToCandidate(actor, assessmentId, data, requestId = "") {
    const organizationId = requireOrganizationId(actor);
    const assessment = await Assessment.findOne({
        _id: assessmentId,
        scope: "organization",
        organizationId,
        status: "published"
    }).lean();
    if (!assessment) {
        throw AppError.notFound("Published organization assessment not found.", "ASSESSMENT_NOT_FOUND");
    }

    // Strict candidate privacy boundary: candidate must belong to an application in THIS organization
    const hasOrgApplication = await Application.findOne({
        organizationId,
        candidateId: data.candidateId
    }).select("_id").lean();
    if (!hasOrgApplication) {
        throw AppError.forbidden(
            "You can only assign assessments to candidates who have applied to your organization.",
            "CANDIDATE_NOT_IN_ORG"
        );
    }

    const availableFrom = data.availableFrom ? new Date(data.availableFrom) : new Date();
    const deadlineAt = new Date(data.deadlineAt);
    if (Number.isNaN(deadlineAt.getTime()) || deadlineAt.getTime() <= availableFrom.getTime()) {
        throw AppError.badRequest("deadlineAt must be a valid future timestamp after availableFrom.");
    }

    const existing = await AssessmentAssignment.findOne({
        organizationId,
        assessmentId: assessment._id,
        candidateId: data.candidateId,
        status: { $in: ["assigned", "in_progress"] }
    }).lean();
    if (existing) {
        throw AppError.conflict(
            "This candidate already has an active assignment for this assessment.",
            "DUPLICATE_ASSIGNMENT"
        );
    }

    const assignment = await AssessmentAssignment.create({
        organizationId,
        assessmentId: assessment._id,
        candidateId: data.candidateId,
        applicationId: data.applicationId || hasOrgApplication._id,
        assignedBy: actor._id,
        assignedByRole: actor.role === "admin" ? "admin" : "recruiter",
        availableFrom,
        deadlineAt,
        status: "assigned"
    });

    await recordAuditLog({
        actor,
        action: "org_assessment.assigned",
        category: "organization",
        targetType: "AssessmentAssignment",
        targetId: assignment._id,
        organizationId,
        requestId,
        severity: "info",
        result: "success",
        summary: `Assigned assessment "${assessment.title}" to candidate`,
        metadata: { assessmentId: String(assessment._id), candidateId: String(data.candidateId) }
    });

    return assignment;
}

async function listOrgAssignments(actor, query = {}) {
    const organizationId = requireOrganizationId(actor);
    const { page, limit, skip } = parsePagination(query, { defaultLimit: 25, maxLimit: 100 });
    const filter = { organizationId };
    if (query.status) filter.status = query.status;
    if (query.assessmentId) filter.assessmentId = query.assessmentId;

    const now = Date.now();
    const [items, total] = await Promise.all([
        AssessmentAssignment.find(filter)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .populate("assessmentId", "title subject difficulty passingPercentage totalQuestions")
            .populate("candidateId", "fullName email")
            .populate("attemptId", "score percentage grade status submittedAt timeTakenSeconds")
            .lean(),
        AssessmentAssignment.countDocuments(filter)
    ]);

    const normalized = items.map((item) => {
        const isExpired =
            item.status === "assigned" && item.deadlineAt && new Date(item.deadlineAt).getTime() <= now;
        return { ...item, effectiveStatus: isExpired ? "expired" : item.status };
    });

    return { items: normalized, page, limit, total };
}

async function getOrgAttemptResult(actor, attemptId) {
    const organizationId = requireOrganizationId(actor);
    const attempt = await AssessmentAttempt.findOne({
        _id: attemptId,
        organizationId
    })
        .populate("candidateId", "fullName email")
        .populate("assessmentId", "title subject difficulty passingPercentage totalMarks")
        .lean();

    if (!attempt) {
        throw AppError.notFound("Assessment attempt not found.", "ATTEMPT_NOT_FOUND");
    }
    if (attempt.status === "in_progress") {
        throw AppError.badRequest("Attempt is still in progress.");
    }

    // Never expose raw questionSnapshots or answer keys to hiring team unnecessarily
    return {
        _id: attempt._id,
        candidate: attempt.candidateId,
        assessment: attempt.assessmentId,
        status: attempt.status,
        score: attempt.score,
        totalQuestions: attempt.totalQuestions,
        correctCount: attempt.correctCount,
        incorrectCount: attempt.incorrectCount,
        unansweredCount: attempt.unansweredCount,
        percentage: attempt.percentage,
        grade: attempt.grade,
        timeTakenSeconds: attempt.timeTakenSeconds,
        subjectBreakdown: attempt.subjectBreakdown,
        topicBreakdown: attempt.topicBreakdown,
        submittedAt: attempt.submittedAt
    };
}

async function getOrgAssessmentAnalytics(actor) {
    const organizationId = requireOrganizationId(actor);
    const [assessments, attempts, assignments] = await Promise.all([
        Assessment.find({ scope: "organization", organizationId }).select("title subject passingPercentage status").lean(),
        AssessmentAttempt.find({ organizationId })
            .populate("candidateId", "fullName email")
            .populate("assessmentId", "title subject passingPercentage")
            .lean(),
        AssessmentAssignment.find({ organizationId }).select("status deadlineAt").lean()
    ]);

    const completed = attempts.filter((a) => a.status === "submitted" || a.status === "auto_submitted");
    let passedCount = 0;
    const topicStats = new Map();
    for (const a of completed) {
        const passing = a.assessmentId?.passingPercentage ?? 70;
        if ((Number(a.percentage) || 0) >= passing) passedCount += 1;
        for (const tb of a.topicBreakdown || []) {
            if (!topicStats.has(tb.key)) topicStats.set(tb.key, { topic: tb.key, correct: 0, total: 0 });
            const t = topicStats.get(tb.key);
            t.correct += tb.correct || 0;
            t.total += tb.total || 0;
        }
    }

    const avgScore = completed.length > 0
        ? Number((completed.reduce((s, a) => s + (Number(a.percentage) || 0), 0) / completed.length).toFixed(1))
        : 0;

    return {
        totalAssessments: assessments.length,
        publishedAssessments: assessments.filter((a) => a.status === "published").length,
        totalAssignments: assignments.length,
        completedAttempts: completed.length,
        averageScore: avgScore,
        passedCount,
        failedCount: completed.length - passedCount,
        passRate: completed.length > 0 ? Number(((passedCount / completed.length) * 100).toFixed(1)) : 0,
        topicPerformance: [...topicStats.values()].map((t) => ({
            topic: t.topic,
            accuracyPercentage: t.total > 0 ? Number(((t.correct / t.total) * 100).toFixed(1)) : 0,
            totalQuestions: t.total
        })),
        candidateComparison: completed
            .sort((a, b) => (Number(b.percentage) || 0) - (Number(a.percentage) || 0))
            .slice(0, 50)
            .map((a) => ({
                attemptId: a._id,
                candidateName: a.candidateId?.fullName || "Candidate",
                assessmentTitle: a.assessmentId?.title || "Assessment",
                percentage: a.percentage,
                grade: a.grade,
                timeTakenSeconds: a.timeTakenSeconds,
                submittedAt: a.submittedAt
            }))
    };
}

async function exportOrgAssessmentCsv(actor) {
    const analytics = await getOrgAssessmentAnalytics(actor);
    return toCsv(
        [
            { label: "Candidate", key: "candidateName" },
            { label: "Assessment", key: "assessmentTitle" },
            { label: "Score (%)", key: "percentage" },
            { label: "Grade", key: "grade" },
            { label: "Time Taken (s)", key: "timeTakenSeconds" },
            { label: "Submitted At (UTC)", value: (r) => (r.submittedAt ? new Date(r.submittedAt).toISOString() : "") }
        ],
        analytics.candidateComparison
    );
}

async function updateRecruiterPermissions(actor, memberId, permissions, requestId = "") {
    const organizationId = requireOrganizationId(actor);
    const member = await User.findOne({ _id: memberId, organizationId, role: "recruiter" });
    if (!member) {
        throw AppError.notFound("Recruiter not found in your organization.", "MEMBER_NOT_FOUND");
    }

    const current = { ...DEFAULT_RECRUITER_PERMISSIONS, ...(member.permissions || {}) };
    member.permissions = {
        canManageJobs: permissions.canManageJobs ?? current.canManageJobs,
        canCreateQuestions: permissions.canCreateQuestions ?? current.canCreateQuestions,
        canBrowseGlobalLibrary: permissions.canBrowseGlobalLibrary ?? current.canBrowseGlobalLibrary,
        canAssignAssessments: permissions.canAssignAssessments ?? current.canAssignAssessments,
        canViewAssessmentResults: permissions.canViewAssessmentResults ?? current.canViewAssessmentResults,
        canManageOrgAssessments: permissions.canManageOrgAssessments ?? current.canManageOrgAssessments
    };
    await member.save();

    await recordAuditLog({
        actor,
        action: "organization.recruiter_permissions_updated",
        category: "organization",
        targetType: "User",
        targetId: member._id,
        organizationId,
        requestId,
        severity: "info",
        result: "success",
        summary: `Updated assessment permissions for recruiter ${member.email}`,
        metadata: member.permissions
    });

    return member;
}

module.exports = {
    listGlobalLibraryQuestions,
    listOrgQuestions,
    createOrgQuestion,
    updateOrgQuestion,
    deleteOrgQuestion,
    listOrgAssessments,
    getOrgAssessment,
    createOrgAssessment,
    updateOrgAssessment,
    assignAssessmentToCandidate,
    listOrgAssignments,
    getOrgAttemptResult,
    getOrgAssessmentAnalytics,
    exportOrgAssessmentCsv,
    updateRecruiterPermissions
};
