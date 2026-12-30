const { z } = require("zod");
const { CATEGORY_KEYS, SUBJECT_KEYS, DIFFICULTY_LEVELS } = require("../config/assessmentCatalog");

const QUESTION_STATUSES = ["pending_review", "approved", "rejected", "disabled"];
const QUESTION_SOURCES = ["ai_gemini", "manual"];
const ASSESSMENT_STATUSES = ["draft", "published", "archived"];
const objectIdRegex = /^[a-fA-F0-9]{24}$/;

const optionsArraySchema = z
    .array(z.string().trim().min(1, "Option cannot be empty").max(400))
    .length(4, "Exactly 4 answer options are required")
    .refine(
        (opts) => new Set(opts.map((o) => o.toLowerCase())).size === 4,
        "All 4 answer options must be distinct"
    );

// Strict schema for validating every AI-generated MCQ before DB insertion
const aiGeneratedQuestionSchema = z.object({
    questionText: z.string().trim().min(10).max(1200),
    options: optionsArraySchema,
    correctOptionIndex: z.number().int().min(0).max(3),
    explanation: z.string().trim().min(5).max(1200),
    topic: z.string().trim().min(2).max(120),
    estimatedSeconds: z.coerce.number().int().min(15).max(300).optional()
});

const aiGeneratedBatchSchema = z.object({
    questions: z.array(aiGeneratedQuestionSchema).min(1).max(10)
});

// .strict() rejects client-supplied status="approved" on AI generation
const generateQuestionsSchema = z
    .object({
        subject: z.enum(SUBJECT_KEYS),
        topic: z.string().trim().min(2, "Topic is required").max(120),
        difficulty: z.enum(DIFFICULTY_LEVELS),
        count: z.coerce.number().int().min(1).max(10).default(5)
    })
    .strict();

const createQuestionSchema = z
    .object({
        subject: z.enum(SUBJECT_KEYS),
        topic: z.string().trim().min(2).max(120),
        difficulty: z.enum(DIFFICULTY_LEVELS),
        questionText: z.string().trim().min(10).max(1200),
        options: optionsArraySchema,
        correctOptionIndex: z.number().int().min(0).max(3),
        explanation: z.string().trim().min(5).max(1200),
        estimatedSeconds: z.coerce.number().int().min(15).max(300).default(60),
        status: z.enum(["pending_review", "approved"]).default("pending_review")
    })
    .strict();

const updateQuestionSchema = z
    .object({
        topic: z.string().trim().min(2).max(120).optional(),
        difficulty: z.enum(DIFFICULTY_LEVELS).optional(),
        questionText: z.string().trim().min(10).max(1200).optional(),
        options: optionsArraySchema.optional(),
        correctOptionIndex: z.number().int().min(0).max(3).optional(),
        explanation: z.string().trim().min(5).max(1200).optional(),
        estimatedSeconds: z.coerce.number().int().min(15).max(300).optional(),
        status: z.enum(QUESTION_STATUSES).optional()
    })
    .strict()
    .refine((data) => Object.keys(data).length > 0, "At least one field must be provided");

const listQuestionsQuerySchema = z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    subject: z.enum(SUBJECT_KEYS).optional(),
    category: z.enum(CATEGORY_KEYS).optional(),
    difficulty: z.enum(DIFFICULTY_LEVELS).optional(),
    status: z.enum(QUESTION_STATUSES).optional(),
    source: z.enum(QUESTION_SOURCES).optional(),
    search: z.string().trim().max(120).optional()
});

const createAssessmentSchema = z
    .object({
        title: z.string().trim().min(4).max(140),
        description: z.string().trim().max(800).optional(),
        subject: z.enum(SUBJECT_KEYS),
        topic: z.string().trim().max(120).optional(),
        difficulty: z.enum(DIFFICULTY_LEVELS),
        durationSeconds: z.coerce.number().int().min(300).max(7200),
        totalQuestions: z.coerce.number().int().min(5).max(50),
        passingPercentage: z.coerce.number().min(0).max(100).default(70),
        questionIds: z.array(z.string().regex(objectIdRegex, "Invalid question ID")).max(50).default([]),
        randomizeQuestions: z.boolean().default(true),
        randomizeOptions: z.boolean().default(true),
        status: z.enum(ASSESSMENT_STATUSES).default("draft")
    })
    .strict();

const updateAssessmentSchema = z
    .object({
        title: z.string().trim().min(4).max(140).optional(),
        description: z.string().trim().max(800).optional(),
        topic: z.string().trim().max(120).optional(),
        difficulty: z.enum(DIFFICULTY_LEVELS).optional(),
        durationSeconds: z.coerce.number().int().min(300).max(7200).optional(),
        totalQuestions: z.coerce.number().int().min(5).max(50).optional(),
        totalMarks: z.coerce.number().int().min(1).max(500).optional(),
        passingPercentage: z.coerce.number().min(0).max(100).optional(),
        questionIds: z.array(z.string().regex(objectIdRegex, "Invalid question ID")).max(50).optional(),
        randomizeQuestions: z.boolean().optional(),
        randomizeOptions: z.boolean().optional(),
        status: z.enum(["draft", "published", "inactive", "archived"]).optional()
    })
    .strict()
    .refine((data) => Object.keys(data).length > 0, "At least one field must be provided");

const discountTierSchema = z
    .object({
        minPercentage: z.coerce.number().min(0).max(100),
        maxPercentage: z.coerce.number().min(0).max(100),
        discountPercentage: z.coerce.number().min(0).max(50)
    })
    .strict()
    .refine((t) => t.maxPercentage >= t.minPercentage, "maxPercentage must be >= minPercentage");

const updateAssessmentConfigSchema = z
    .object({
        enabled: z.boolean().optional(),
        defaultPassingPercentage: z.coerce.number().min(0).max(100).optional(),
        discountTiers: z.array(discountTierSchema).max(6).optional(),
        couponExpiryDays: z.coerce.number().int().min(1).max(180).optional(),
        retakeCooldownHours: z.coerce.number().int().min(0).max(720).optional(),
        maxAttemptsPerMonth: z.coerce.number().int().min(1).max(30).optional(),
        maxActiveCouponsPerCandidate: z.coerce.number().int().min(1).max(5).optional()
    })
    .strict()
    .refine((data) => Object.keys(data).length > 0, "At least one setting must be provided");

const orgCreateAssessmentSchema = createAssessmentSchema.extend({
    totalMarks: z.coerce.number().int().min(1).max(500).optional(),
    jobId: z.string().regex(objectIdRegex, "Invalid job ID").nullable().optional(),
    visibility: z.enum(["org_assigned", "job_linked"]).default("org_assigned"),
    status: z.enum(["draft", "published", "inactive", "archived"]).default("draft")
});

const createAssignmentSchema = z
    .object({
        candidateId: z.string().regex(objectIdRegex, "Invalid candidate ID"),
        applicationId: z.string().regex(objectIdRegex, "Invalid application ID").nullable().optional(),
        availableFrom: z.string().datetime({ offset: true }).optional(),
        deadlineAt: z.string().datetime({ offset: true })
    })
    .strict();

const updateRecruiterPermissionsSchema = z
    .object({
        canManageJobs: z.boolean().optional(),
        canCreateQuestions: z.boolean().optional(),
        canBrowseGlobalLibrary: z.boolean().optional(),
        canAssignAssessments: z.boolean().optional(),
        canViewAssessmentResults: z.boolean().optional(),
        canManageOrgAssessments: z.boolean().optional()
    })
    .strict()
    .refine((data) => Object.keys(data).length > 0, "At least one permission flag must be provided");

const updateOrgPoliciesSchema = z
    .object({
        allowGlobalQuestionLibrary: z.boolean().optional(),
        requireOrgAdminPublishApproval: z.boolean().optional(),
        defaultPassingPercentage: z.coerce.number().min(0).max(100).optional()
    })
    .strict()
    .refine((data) => Object.keys(data).length > 0, "At least one policy field must be provided");

const createInterviewSchema = z
    .object({
        applicationId: z.string().regex(objectIdRegex, "Invalid application ID"),
        roundName: z.string().trim().min(2).max(120),
        scheduledAt: z.string().datetime({ offset: true }),
        durationMinutes: z.coerce.number().int().min(15).max(240).default(45),
        mode: z.enum(["online", "onsite", "phone"]).default("online"),
        meetingLinkOrLocation: z.string().trim().max(500).optional(),
        interviewerIds: z.array(z.string().regex(objectIdRegex, "Invalid interviewer ID")).max(10).optional()
    })
    .strict();

const updateInterviewSchema = z
    .object({
        roundName: z.string().trim().min(2).max(120).optional(),
        scheduledAt: z.string().datetime({ offset: true }).optional(),
        durationMinutes: z.coerce.number().int().min(15).max(240).optional(),
        mode: z.enum(["online", "onsite", "phone"]).optional(),
        meetingLinkOrLocation: z.string().trim().max(500).optional(),
        status: z.enum(["scheduled", "completed", "cancelled", "rescheduled"]).optional()
    })
    .strict()
    .refine((data) => Object.keys(data).length > 0, "At least one field must be provided");

const interviewFeedbackSchema = z
    .object({
        rating: z.coerce.number().int().min(1).max(5),
        strengths: z.string().trim().max(1000).optional(),
        concerns: z.string().trim().max(1000).optional(),
        recommendation: z.enum(["strong_hire", "hire", "hold", "no_hire"]),
        notes: z.string().trim().max(2000).optional()
    })
    .strict();

const listPublicAssessmentsQuerySchema = z.object({
    category: z.enum(CATEGORY_KEYS).optional(),
    subject: z.enum(SUBJECT_KEYS).optional(),
    difficulty: z.enum(DIFFICULTY_LEVELS).optional()
});

const startAttemptSchema = z
    .object({
        proctoringConsent: z.boolean().default(false),
        assignmentId: z.string().regex(objectIdRegex, "Invalid assignment ID").optional()
    })
    .strict();

const answerItemSchema = z
    .object({
        questionId: z.string().regex(objectIdRegex, "Invalid question ID"),
        selectedDisplayIndex: z.number().int().min(0).max(3).nullable().optional(),
        markedForReview: z.boolean().optional()
    })
    .strict();

const monitoringEventSchema = z
    .object({
        type: z.enum(["tab_hidden", "window_blur", "fullscreen_exit"]),
        occurredAt: z.string().datetime({ offset: true }).optional()
    })
    .strict();

const saveAnswersSchema = z
    .object({
        answers: z.array(answerItemSchema).max(50).optional(),
        monitoringEvents: z.array(monitoringEventSchema).max(20).optional()
    })
    .strict();

const submitAttemptSchema = z
    .object({
        answers: z.array(answerItemSchema).max(50).optional(),
        monitoringEvents: z.array(monitoringEventSchema).max(20).optional()
    })
    .strict();

module.exports = {
    aiGeneratedQuestionSchema,
    aiGeneratedBatchSchema,
    generateQuestionsSchema,
    createQuestionSchema,
    updateQuestionSchema,
    listQuestionsQuerySchema,
    createAssessmentSchema,
    updateAssessmentSchema,
    updateAssessmentConfigSchema,
    orgCreateAssessmentSchema,
    createAssignmentSchema,
    updateRecruiterPermissionsSchema,
    updateOrgPoliciesSchema,
    createInterviewSchema,
    updateInterviewSchema,
    interviewFeedbackSchema,
    listPublicAssessmentsQuerySchema,
    startAttemptSchema,
    saveAnswersSchema,
    submitAttemptSchema
};
