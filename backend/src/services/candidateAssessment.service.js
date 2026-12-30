const crypto = require("crypto");
const { Assessment } = require("../models/Assessment");
const { AssessmentQuestion } = require("../models/AssessmentQuestion");
const { AssessmentAttempt } = require("../models/AssessmentAttempt");
const { AssessmentAssignment } = require("../models/AssessmentAssignment");
const { DiscountCoupon } = require("../models/DiscountCoupon");
const { getPlanById } = require("../config/plans");
const {
    computeGrade,
    resolveDiscountPercentage,
    calculateDiscountAmounts
} = require("../config/assessmentCatalog");
const { getAssessmentConfiguration } = require("./assessmentQuestion.service");
const AppError = require("../utils/AppError");

const EXPIRY_GRACE_MS = 15 * 1000; // 15s network grace only; client timer is never trusted

function shuffleArray(items) {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i -= 1) {
        const j = crypto.randomInt(0, i + 1);
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function generateCouponCode() {
    const partA = crypto.randomBytes(2).toString("hex").toUpperCase();
    const partB = crypto.randomBytes(2).toString("hex").toUpperCase();
    return `TIQ-${partA}-${partB}`;
}

function buildSanitizedQuestions(attempt, questionsById) {
    return attempt.questionSnapshots
        .map((snap) => {
            const q = questionsById.get(String(snap.questionId));
            if (!q) return null;
            const existingAns = (attempt.answers || []).find(
                (a) => String(a.questionId) === String(snap.questionId)
            );
            return {
                questionId: String(snap.questionId),
                questionText: q.questionText,
                topic: q.topic,
                difficulty: q.difficulty,
                estimatedSeconds: q.estimatedSeconds,
                // Permute options using server-stored optionOrder; NEVER return correctOptionIndex or explanation!
                options: snap.optionOrder.map((origIdx) => q.options[origIdx]),
                selectedDisplayIndex: existingAns?.selectedDisplayIndex ?? null,
                markedForReview: Boolean(existingAns?.markedForReview)
            };
        })
        .filter(Boolean);
}

async function listAvailableAssessments(actor, query = {}) {
    const config = await getAssessmentConfiguration();
    const globalFilter = { scope: "global", status: "published" };
    if (query.category) globalFilter.category = query.category;
    if (query.subject) globalFilter.subject = query.subject;
    if (query.difficulty) globalFilter.difficulty = query.difficulty;

    const [globalAssessments, assignments, recentAttempts] = await Promise.all([
        Assessment.find(globalFilter)
            .sort({ createdAt: -1 })
            .select("title description subject category topic difficulty durationSeconds totalQuestions totalMarks passingPercentage scope visibility")
            .lean(),
        AssessmentAssignment.find({
            candidateId: actor._id,
            status: { $in: ["assigned", "in_progress"] }
        })
            .populate("assessmentId", "title description subject category topic difficulty durationSeconds totalQuestions totalMarks passingPercentage scope visibility organizationId")
            .populate("organizationId", "name")
            .lean(),
        AssessmentAttempt.find({ candidateId: actor._id })
            .sort({ createdAt: -1 })
            .select("assessmentId status percentage grade submittedAt createdAt")
            .lean()
    ]);

    const nowMs = Date.now();
    const cooldownMs = (config.retakeCooldownHours || 0) * 3600 * 1000;
    const attemptsByAssessment = new Map();
    for (const a of recentAttempts) {
        const key = String(a.assessmentId);
        if (!attemptsByAssessment.has(key)) attemptsByAssessment.set(key, []);
        attemptsByAssessment.get(key).push(a);
    }

    const enrich = (item, extra = {}) => {
        const history = attemptsByAssessment.get(String(item._id)) || [];
        const inProgress = history.find((h) => h.status === "in_progress");
        const lastCompleted = history.find((h) => h.status === "submitted" || h.status === "auto_submitted");
        const nextEligibleAt =
            lastCompleted && cooldownMs > 0
                ? new Date(new Date(lastCompleted.submittedAt || lastCompleted.createdAt).getTime() + cooldownMs)
                : null;
        const onCooldown = Boolean(nextEligibleAt && nextEligibleAt.getTime() > nowMs && !inProgress && !extra.assignmentId);

        return {
            ...item,
            ...extra,
            activeAttemptId: inProgress ? String(inProgress._id) : null,
            lastAttempt: lastCompleted || null,
            onCooldown,
            nextEligibleAt: onCooldown ? nextEligibleAt : null
        };
    };

    const assignedList = assignments
        .filter((asn) => asn.assessmentId && (!asn.deadlineAt || new Date(asn.deadlineAt).getTime() > nowMs))
        .map((asn) =>
            enrich(asn.assessmentId, {
                assignmentId: String(asn._id),
                organizationName: asn.organizationId?.name || "Organization",
                deadlineAt: asn.deadlineAt,
                assignmentStatus: asn.status
            })
        );

    return {
        enabled: config.enabled !== false,
        assessments: globalAssessments.map((a) => enrich(a)),
        assignedAssessments: assignedList,
        discountTiers: config.discountTiers || []
    };
}

async function getAssessmentDetails(actor, assessmentId) {
    const assessment = await Assessment.findOne({ _id: assessmentId, status: "published" })
        .select("title description subject category topic difficulty durationSeconds totalQuestions totalMarks passingPercentage scope organizationId visibility")
        .lean();
    if (!assessment) {
        throw AppError.notFound("Assessment not found.", "ASSESSMENT_NOT_FOUND");
    }

    let assignment = null;
    if (assessment.scope === "organization") {
        assignment = await AssessmentAssignment.findOne({
            assessmentId: assessment._id,
            candidateId: actor._id,
            status: { $in: ["assigned", "in_progress"] }
        }).lean();
        if (!assignment) {
            throw AppError.forbidden("This organization assessment has not been assigned to you.", "NOT_ASSIGNED");
        }
    }

    return {
        assessment,
        assignment,
        rules: [
            "Countdown timer is controlled strictly by the TalentIQ server.",
            "Answers autosave periodically and are preserved if you refresh.",
            "Assessment submits automatically when time expires.",
            "Correct answers and explanations appear only after final submission.",
            "Optional browser tab-focus monitoring requires explicit consent and never auto-disqualifies you.",
            "Internal TalentIQ assessments are not government-recognized or accredited certifications."
        ]
    };
}

async function startOrResumeAttempt(actor, assessmentId, { proctoringConsent = false, assignmentId } = {}) {
    const config = await getAssessmentConfiguration();
    if (config.enabled === false) {
        throw AppError.serviceUnavailable("Assessments are currently paused by the platform administrator.", "ASSESSMENTS_DISABLED");
    }

    const assessment = await Assessment.findOne({ _id: assessmentId, status: "published" }).lean();
    if (!assessment) {
        throw AppError.notFound("Published assessment not found.", "ASSESSMENT_NOT_FOUND");
    }

    let assignment = null;
    if (assessment.scope === "organization") {
        const asnFilter = {
            assessmentId: assessment._id,
            candidateId: actor._id,
            status: { $in: ["assigned", "in_progress"] }
        };
        if (assignmentId) asnFilter._id = assignmentId;
        assignment = await AssessmentAssignment.findOne(asnFilter);
        if (!assignment) {
            throw AppError.forbidden("You are not assigned to this organization assessment.", "NOT_ASSIGNED");
        }
        if (assignment.deadlineAt && new Date(assignment.deadlineAt).getTime() <= Date.now()) {
            assignment.status = "expired";
            await assignment.save();
            throw AppError.gone("The deadline for this assessment assignment has passed.", "ASSIGNMENT_EXPIRED");
        }
    }

    // Resume existing in-progress attempt cleanly (never reset server timer!)
    const existingActive = await AssessmentAttempt.findOne({
        candidateId: actor._id,
        assessmentId: assessment._id,
        status: "in_progress"
    });
    if (existingActive) {
        const qIds = existingActive.questionSnapshots.map((s) => s.questionId);
        const qDocs = await AssessmentQuestion.find({ _id: { $in: qIds } })
            .select("questionText options topic difficulty estimatedSeconds")
            .lean();
        const qMap = new Map(qDocs.map((q) => [String(q._id), q]));
        return {
            resumed: true,
            attemptId: String(existingActive._id),
            assessment: {
                _id: assessment._id,
                title: assessment.title,
                subject: assessment.subject,
                difficulty: assessment.difficulty,
                durationSeconds: assessment.durationSeconds,
                passingPercentage: assessment.passingPercentage
            },
            startedAt: existingActive.startedAt,
            expiresAt: existingActive.expiresAt,
            serverTime: new Date(),
            proctoringConsent: existingActive.proctoringConsent,
            questions: buildSanitizedQuestions(existingActive, qMap)
        };
    }

    // Enforce retake cooldown & monthly limit on global assessments
    if (assessment.scope === "global") {
        const now = Date.now();
        const thirtyDaysAgo = new Date(now - 30 * 24 * 3600 * 1000);
        const [recentCount, lastAttempt] = await Promise.all([
            AssessmentAttempt.countDocuments({
                candidateId: actor._id,
                assessmentId: assessment._id,
                createdAt: { $gte: thirtyDaysAgo }
            }),
            AssessmentAttempt.findOne({
                candidateId: actor._id,
                assessmentId: assessment._id,
                status: { $in: ["submitted", "auto_submitted"] }
            }).sort({ submittedAt: -1 }).lean()
        ]);

        if (recentCount >= (config.maxAttemptsPerMonth || 3)) {
            throw AppError.tooManyRequests(
                `Monthly retake limit (${config.maxAttemptsPerMonth || 3}) reached for this assessment.`,
                "RETAKE_LIMIT_REACHED"
            );
        }

        const cooldownMs = (config.retakeCooldownHours || 0) * 3600 * 1000;
        if (lastAttempt && cooldownMs > 0 && new Date(lastAttempt.submittedAt).getTime() + cooldownMs > now) {
            throw AppError.tooManyRequests(
                `Please wait before retaking this assessment (${config.retakeCooldownHours}h cooldown).`,
                "RETAKE_COOLDOWN"
            );
        }
    }

    const qDocs = await AssessmentQuestion.find({
        _id: { $in: assessment.questionIds },
        status: "approved"
    })
        .select("questionText options topic difficulty estimatedSeconds")
        .lean();

    if (qDocs.length < assessment.totalQuestions) {
        throw AppError.serviceUnavailable("Assessment question bank is temporarily unavailable.", "INSUFFICIENT_QUESTIONS");
    }

    const orderedQuestions = assessment.randomizeQuestions ? shuffleArray(qDocs) : qDocs;
    const selectedQuestions = orderedQuestions.slice(0, assessment.totalQuestions);
    const questionSnapshots = selectedQuestions.map((q) => ({
        questionId: q._id,
        optionOrder: assessment.randomizeOptions ? shuffleArray([0, 1, 2, 3]) : [0, 1, 2, 3]
    }));

    const startedAt = new Date();
    const expiresAt = new Date(startedAt.getTime() + assessment.durationSeconds * 1000);

    const attempt = await AssessmentAttempt.create({
        candidateId: actor._id,
        assessmentId: assessment._id,
        organizationId: assessment.organizationId || null,
        assignmentId: assignment ? assignment._id : null,
        status: "in_progress",
        startedAt,
        expiresAt,
        totalQuestions: selectedQuestions.length,
        questionSnapshots,
        answers: [],
        proctoringConsent: Boolean(proctoringConsent),
        monitoringEvents: []
    });

    if (assignment) {
        assignment.status = "in_progress";
        assignment.attemptId = attempt._id;
        await assignment.save();
    }

    const qMap = new Map(selectedQuestions.map((q) => [String(q._id), q]));
    return {
        resumed: false,
        attemptId: String(attempt._id),
        assessment: {
            _id: assessment._id,
            title: assessment.title,
            subject: assessment.subject,
            difficulty: assessment.difficulty,
            durationSeconds: assessment.durationSeconds,
            passingPercentage: assessment.passingPercentage
        },
        startedAt,
        expiresAt,
        serverTime: new Date(),
        proctoringConsent: attempt.proctoringConsent,
        questions: buildSanitizedQuestions(attempt, qMap)
    };
}

function mergeAttemptAnswers(existingAnswers, incomingAnswers, validQuestionIds) {
    const map = new Map((existingAnswers || []).map((a) => [String(a.questionId), { ...a }]));
    for (const item of incomingAnswers || []) {
        const qId = String(item.questionId);
        if (!validQuestionIds.has(qId)) {
            throw AppError.badRequest("Submitted question ID does not belong to this attempt.", undefined, "INVALID_QUESTION_ID");
        }
        const prev = map.get(qId) || { questionId: item.questionId, selectedDisplayIndex: null, markedForReview: false, answeredAt: null };
        if (item.selectedDisplayIndex !== undefined) {
            prev.selectedDisplayIndex = item.selectedDisplayIndex;
            prev.answeredAt = item.selectedDisplayIndex === null ? null : new Date();
        }
        if (item.markedForReview !== undefined) {
            prev.markedForReview = Boolean(item.markedForReview);
        }
        map.set(qId, prev);
    }
    return [...map.values()];
}

async function saveAttemptAnswers(actor, attemptId, { answers = [], monitoringEvents = [] } = {}) {
    const attempt = await AssessmentAttempt.findOne({ _id: attemptId, candidateId: actor._id });
    if (!attempt) {
        throw AppError.notFound("Assessment attempt not found.", "ATTEMPT_NOT_FOUND");
    }
    if (attempt.status !== "in_progress") {
        throw AppError.conflict("This assessment attempt has already been submitted.", "ATTEMPT_ALREADY_SUBMITTED");
    }
    if (Date.now() > new Date(attempt.expiresAt).getTime() + EXPIRY_GRACE_MS) {
        throw AppError.gone("Assessment time has expired. Submit to finalize your saved answers.", "ATTEMPT_EXPIRED");
    }

    const validIds = new Set(attempt.questionSnapshots.map((s) => String(s.questionId)));
    attempt.answers = mergeAttemptAnswers(attempt.answers, answers, validIds);

    // Only store non-biometric focus metadata when candidate explicitly consented
    if (attempt.proctoringConsent && Array.isArray(monitoringEvents) && monitoringEvents.length > 0) {
        const remainingSlots = Math.max(0, 100 - (attempt.monitoringEvents?.length || 0));
        const toAdd = monitoringEvents.slice(0, remainingSlots).map((ev) => ({
            type: ev.type,
            occurredAt: ev.occurredAt ? new Date(ev.occurredAt) : new Date()
        }));
        attempt.monitoringEvents = [...(attempt.monitoringEvents || []), ...toAdd];
    }

    await attempt.save();

    return {
        saved: true,
        serverTime: new Date(),
        expiresAt: attempt.expiresAt,
        answeredCount: attempt.answers.filter((a) => a.selectedDisplayIndex != null).length
    };
}

async function mintMeritCouponIfEligible({ actor, assessment, attempt, percentage, config }) {
    // Strictly mint platform Premium discount coupons ONLY for global public TalentIQ assessments!
    if ((assessment.scope || "global") !== "global") return null;

    const discountPercentage = resolveDiscountPercentage(percentage, config.discountTiers);
    if (discountPercentage <= 0) return null;

    const now = new Date();
    const activeCount = await DiscountCoupon.countDocuments({
        candidateId: actor._id,
        status: "active",
        expiresAt: { $gt: now }
    });
    if (activeCount >= (config.maxActiveCouponsPerCandidate || 1)) {
        return null;
    }

    const plan = getPlanById("premium_monthly");
    if (!plan) return null;

    const amounts = calculateDiscountAmounts(plan.amountPaise, discountPercentage);
    const expiresAt = new Date(now.getTime() + (config.couponExpiryDays || 30) * 86400000);

    try {
        return await DiscountCoupon.create({
            code: generateCouponCode(),
            candidateId: actor._id,
            assessmentId: assessment._id,
            assessmentAttemptId: attempt._id,
            scorePercentage: percentage,
            planId: plan.id,
            originalAmountPaise: amounts.originalAmountPaise,
            discountPercentage,
            discountAmountPaise: amounts.discountAmountPaise,
            discountedAmountPaise: amounts.discountedAmountPaise,
            status: "active",
            expiresAt
        });
    } catch (err) {
        if (err && err.code === 11000) return null;
        throw err;
    }
}

async function submitAttempt(actor, attemptId, { answers = [], monitoringEvents = [] } = {}) {
    const existing = await AssessmentAttempt.findOne({ _id: attemptId, candidateId: actor._id });
    if (!existing) {
        throw AppError.notFound("Assessment attempt not found.", "ATTEMPT_NOT_FOUND");
    }
    if (existing.status !== "in_progress") {
        throw AppError.conflict("This assessment attempt has already been submitted.", "ATTEMPT_ALREADY_SUBMITTED");
    }

    const now = new Date();
    const isAutoExpired = now.getTime() > new Date(existing.expiresAt).getTime() + EXPIRY_GRACE_MS;
    const finalStatus = isAutoExpired ? "auto_submitted" : "submitted";
    const validIds = new Set(existing.questionSnapshots.map((s) => String(s.questionId)));

    // Never accept late answers past the server deadline grace window
    const mergedAnswers = isAutoExpired
        ? existing.answers
        : mergeAttemptAnswers(existing.answers, answers, validIds);

    const mergedEvents = [...(existing.monitoringEvents || [])];
    if (existing.proctoringConsent && !isAutoExpired && monitoringEvents.length > 0) {
        const remaining = Math.max(0, 100 - mergedEvents.length);
        for (const ev of monitoringEvents.slice(0, remaining)) {
            mergedEvents.push({ type: ev.type, occurredAt: ev.occurredAt ? new Date(ev.occurredAt) : now });
        }
    }

    const qIds = existing.questionSnapshots.map((s) => s.questionId);
    const [assessment, qDocs, config] = await Promise.all([
        Assessment.findById(existing.assessmentId).lean(),
        AssessmentQuestion.find({ _id: { $in: qIds } })
            .select("+correctOptionIndex +explanation")
            .lean(),
        getAssessmentConfiguration()
    ]);

    const qMap = new Map(qDocs.map((q) => [String(q._id), q]));
    const answerMap = new Map(mergedAnswers.map((a) => [String(a.questionId), a]));

    let correctCount = 0;
    let incorrectCount = 0;
    let unansweredCount = 0;
    const subjectAgg = new Map();
    const topicAgg = new Map();

    for (const snap of existing.questionSnapshots) {
        const q = qMap.get(String(snap.questionId));
        if (!q) continue;
        const ans = answerMap.get(String(snap.questionId));
        const selectedDisplay = ans?.selectedDisplayIndex;

        const isCorrect =
            typeof selectedDisplay === "number" &&
            snap.optionOrder[selectedDisplay] === q.correctOptionIndex;

        if (selectedDisplay == null) unansweredCount += 1;
        else if (isCorrect) correctCount += 1;
        else incorrectCount += 1;

        for (const [aggMap, key] of [[subjectAgg, q.subject], [topicAgg, q.topic]]) {
            if (!aggMap.has(key)) aggMap.set(key, { key, correct: 0, total: 0 });
            const bucket = aggMap.get(key);
            bucket.total += 1;
            if (isCorrect) bucket.correct += 1;
        }
    }

    const totalQuestions = existing.questionSnapshots.length;
    const percentage = totalQuestions > 0 ? Number(((correctCount / totalQuestions) * 100).toFixed(1)) : 0;
    const totalMarks = assessment?.totalMarks ?? totalQuestions;
    const score = totalQuestions > 0 ? Number(((correctCount / totalQuestions) * totalMarks).toFixed(2)) : 0;
    const grade = computeGrade(percentage);
    const rawElapsed = Math.max(0, Math.round((now.getTime() - new Date(existing.startedAt).getTime()) / 1000));
    const maxDuration = assessment?.durationSeconds ?? rawElapsed;
    const timeTakenSeconds = Math.min(rawElapsed, maxDuration);

    const formatBreakdown = (m) =>
        [...m.values()].map((b) => ({
            key: b.key,
            correct: b.correct,
            total: b.total,
            percentage: b.total > 0 ? Number(((b.correct / b.total) * 100).toFixed(1)) : 0
        }));

    // Atomic state guard guarantees strictly one-time final submission under concurrent requests
    const finalized = await AssessmentAttempt.findOneAndUpdate(
        { _id: existing._id, candidateId: actor._id, status: "in_progress" },
        {
            $set: {
                status: finalStatus,
                submittedAt: now,
                timeTakenSeconds,
                answers: mergedAnswers,
                monitoringEvents: mergedEvents,
                score,
                totalQuestions,
                correctCount,
                incorrectCount,
                unansweredCount,
                percentage,
                grade,
                subjectBreakdown: formatBreakdown(subjectAgg),
                topicBreakdown: formatBreakdown(topicAgg)
            }
        },
        { returnDocument: "after" }
    );

    if (!finalized) {
        throw AppError.conflict("This assessment attempt has already been submitted.", "ATTEMPT_ALREADY_SUBMITTED");
    }

    if (finalized.assignmentId) {
        await AssessmentAssignment.updateOne(
            { _id: finalized.assignmentId, candidateId: actor._id },
            { $set: { status: "completed", completedAt: now, attemptId: finalized._id } }
        );
    }

    const coupon = assessment
        ? await mintMeritCouponIfEligible({ actor, assessment, attempt: finalized, percentage, config })
        : null;
    if (coupon) {
        finalized.couponId = coupon._id;
        await finalized.save();
    }

    return {
        attemptId: String(finalized._id),
        status: finalized.status,
        score,
        totalMarks,
        totalQuestions,
        correctCount,
        incorrectCount,
        unansweredCount,
        percentage,
        grade,
        timeTakenSeconds,
        coupon: coupon || null
    };
}

async function getCandidateAttempts(actor, query = {}) {
    const { page, limit, skip } = parsePagination(query, { defaultLimit: 20, maxLimit: 100 });
    const [items, total, allCompleted] = await Promise.all([
        AssessmentAttempt.find({ candidateId: actor._id })
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .populate("assessmentId", "title subject category difficulty scope totalMarks")
            .populate("couponId", "code discountPercentage status expiresAt")
            .lean(),
        AssessmentAttempt.countDocuments({ candidateId: actor._id }),
        AssessmentAttempt.find({
            candidateId: actor._id,
            status: { $in: ["submitted", "auto_submitted"] }
        })
            .sort({ submittedAt: 1 })
            .populate("assessmentId", "title subject difficulty")
            .lean()
    ]);

    const avgScore = allCompleted.length > 0
        ? Number((allCompleted.reduce((s, a) => s + (Number(a.percentage) || 0), 0) / allCompleted.length).toFixed(1))
        : 0;
    const bestScore = allCompleted.length > 0
        ? Math.max(...allCompleted.map((a) => Number(a.percentage) || 0))
        : 0;

    const subjectAgg = new Map();
    const diffAgg = new Map();
    for (const a of allCompleted) {
        const subj = a.assessmentId?.subject || "unknown";
        const diff = a.assessmentId?.difficulty || "unknown";
        if (!subjectAgg.has(subj)) subjectAgg.set(subj, { subject: subj, attempts: 0, sum: 0 });
        subjectAgg.get(subj).attempts += 1;
        subjectAgg.get(subj).sum += Number(a.percentage) || 0;

        if (!diffAgg.has(diff)) diffAgg.set(diff, { difficulty: diff, attempts: 0, sum: 0 });
        diffAgg.get(diff).attempts += 1;
        diffAgg.get(diff).sum += Number(a.percentage) || 0;
    }

    return {
        items,
        meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
        performance: {
            totalTaken: allCompleted.length,
            averageScore: avgScore,
            bestScore,
            scoreTrend: allCompleted.slice(-20).map((a) => ({
                date: a.submittedAt ? new Date(a.submittedAt).toISOString().slice(0, 10) : "",
                title: a.assessmentId?.title || "Assessment",
                percentage: a.percentage
            })),
            bySubject: [...subjectAgg.values()].map((s) => ({
                subject: s.subject,
                attempts: s.attempts,
                averageScore: Number((s.sum / s.attempts).toFixed(1))
            })),
            byDifficulty: [...diffAgg.values()].map((d) => ({
                difficulty: d.difficulty,
                attempts: d.attempts,
                averageScore: Number((d.sum / d.attempts).toFixed(1))
            }))
        }
    };
}

async function getAttemptResult(actor, attemptId) {
    const attempt = await AssessmentAttempt.findOne({ _id: attemptId, candidateId: actor._id })
        .populate("assessmentId", "title subject difficulty passingPercentage totalMarks scope")
        .populate("couponId")
        .lean();
    if (!attempt) {
        throw AppError.notFound("Assessment attempt not found.", "ATTEMPT_NOT_FOUND");
    }
    if (attempt.status === "in_progress") {
        throw AppError.badRequest("Results are available only after submitting the assessment.", undefined, "ATTEMPT_IN_PROGRESS");
    }

    const qIds = attempt.questionSnapshots.map((s) => s.questionId);
    const qDocs = await AssessmentQuestion.find({ _id: { $in: qIds } })
        .select("+correctOptionIndex +explanation")
        .lean();
    const qMap = new Map(qDocs.map((q) => [String(q._id), q]));
    const ansMap = new Map((attempt.answers || []).map((a) => [String(a.questionId), a]));

    const review = attempt.questionSnapshots.map((snap) => {
        const q = qMap.get(String(snap.questionId));
        if (!q) return null;
        const ans = ansMap.get(String(snap.questionId));
        const displayedOptions = snap.optionOrder.map((origIdx) => q.options[origIdx]);
        const correctDisplayIndex = snap.optionOrder.indexOf(q.correctOptionIndex);
        const selectedDisplayIndex = ans?.selectedDisplayIndex ?? null;
        return {
            questionId: String(snap.questionId),
            questionText: q.questionText,
            topic: q.topic,
            options: displayedOptions,
            selectedDisplayIndex,
            correctDisplayIndex,
            isCorrect: selectedDisplayIndex === correctDisplayIndex,
            explanation: q.explanation
        };
    }).filter(Boolean);

    return {
        attempt: {
            _id: attempt._id,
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
        },
        assessment: attempt.assessmentId,
        coupon: attempt.couponId || null,
        review,
        certificationNotice: "This is an internal TalentIQ skill assessment, not a government-recognized or accredited certification."
    };
}

async function listCandidateCoupons(actor) {
    const now = Date.now();
    const coupons = await DiscountCoupon.find({ candidateId: actor._id })
        .sort({ createdAt: -1 })
        .populate("assessmentId", "title subject")
        .lean();

    return coupons.map((c) => ({
        ...c,
        effectiveStatus:
            c.status === "active" && c.expiresAt && new Date(c.expiresAt).getTime() <= now
                ? "expired"
                : c.status
    }));
}

module.exports = {
    listAvailableAssessments,
    getAssessmentDetails,
    startOrResumeAttempt,
    saveAttemptAnswers,
    submitAttempt,
    getCandidateAttempts,
    getAttemptResult,
    listCandidateCoupons
};
