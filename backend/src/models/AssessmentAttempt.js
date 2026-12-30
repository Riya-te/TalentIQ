const mongoose = require("mongoose");

const ATTEMPT_STATUSES = ["in_progress", "submitted", "auto_submitted", "expired"];
const MONITORING_EVENT_TYPES = ["tab_hidden", "window_blur", "fullscreen_exit"];
const GRADE_LABELS = ["Excellent", "Very Good", "Good", "Needs Improvement"];

const questionSnapshotSchema = new mongoose.Schema(
    {
        questionId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AssessmentQuestion",
            required: true
        },
        // Maps displayed index (0..3) back to the canonical option index (0..3) stored on AssessmentQuestion.
        optionOrder: {
            type: [Number],
            required: true,
            validate: {
                validator: (arr) =>
                    Array.isArray(arr) &&
                    arr.length === 4 &&
                    new Set(arr).size === 4 &&
                    arr.every((n) => Number.isInteger(n) && n >= 0 && n <= 3),
                message: "optionOrder must be a valid permutation of [0, 1, 2, 3]."
            }
        }
    },
    { _id: false }
);

const answerEntrySchema = new mongoose.Schema(
    {
        questionId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AssessmentQuestion",
            required: true
        },
        selectedDisplayIndex: {
            type: Number,
            min: 0,
            max: 3,
            default: null
        },
        markedForReview: {
            type: Boolean,
            default: false
        },
        answeredAt: {
            type: Date,
            default: null
        }
    },
    { _id: false }
);

const monitoringEventSchema = new mongoose.Schema(
    {
        type: {
            type: String,
            enum: MONITORING_EVENT_TYPES,
            required: true
        },
        occurredAt: {
            type: Date,
            default: Date.now
        }
    },
    { _id: false }
);

const breakdownItemSchema = new mongoose.Schema(
    {
        key: { type: String, required: true },
        correct: { type: Number, required: true, min: 0 },
        total: { type: Number, required: true, min: 0 },
        percentage: { type: Number, required: true, min: 0, max: 100 }
    },
    { _id: false }
);

const assessmentAttemptSchema = new mongoose.Schema(
    {
        candidateId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true,
            index: true
        },
        assessmentId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Assessment",
            required: true,
            immutable: true,
            index: true
        },
        organizationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Organization",
            default: null,
            index: true
        },
        assignmentId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AssessmentAssignment",
            default: null,
            index: true
        },
        status: {
            type: String,
            enum: ATTEMPT_STATUSES,
            default: "in_progress",
            index: true
        },
        // Server-authoritative timer fields (never accepted from client)
        startedAt: {
            type: Date,
            required: true,
            immutable: true
        },
        expiresAt: {
            type: Date,
            required: true,
            immutable: true
        },
        submittedAt: {
            type: Date,
            default: null
        },
        timeTakenSeconds: {
            type: Number,
            default: null,
            min: 0
        },
        questionSnapshots: {
            type: [questionSnapshotSchema],
            default: []
        },
        answers: {
            type: [answerEntrySchema],
            default: []
        },
        totalQuestions: {
            type: Number,
            required: true,
            min: 1
        },
        score: {
            type: Number,
            default: null,
            min: 0
        },
        correctCount: {
            type: Number,
            default: null,
            min: 0
        },
        incorrectCount: {
            type: Number,
            default: null,
            min: 0
        },
        unansweredCount: {
            type: Number,
            default: null,
            min: 0
        },
        percentage: {
            type: Number,
            default: null,
            min: 0,
            max: 100
        },
        grade: {
            type: String,
            enum: [...GRADE_LABELS, null],
            default: null
        },
        subjectBreakdown: {
            type: [breakdownItemSchema],
            default: []
        },
        topicBreakdown: {
            type: [breakdownItemSchema],
            default: []
        },
        // Optional non-biometric focus monitoring metadata (explicit consent required; never auto-disqualifies)
        proctoringConsent: {
            type: Boolean,
            default: false
        },
        monitoringEvents: {
            type: [monitoringEventSchema],
            default: [],
            validate: {
                validator: (arr) => !Array.isArray(arr) || arr.length <= 100,
                message: "monitoringEvents cannot exceed 100 entries."
            }
        },
        couponId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DiscountCoupon",
            default: null
        }
    },
    {
        timestamps: true,
        toJSON: {
            transform(_doc, ret) {
                delete ret.__v;
                return ret;
            }
        }
    }
);

assessmentAttemptSchema.index({ candidateId: 1, assessmentId: 1, createdAt: -1 });
assessmentAttemptSchema.index({ candidateId: 1, status: 1 });
// Guarantees at most one active in-progress attempt per candidate per assessment
assessmentAttemptSchema.index(
    { candidateId: 1, assessmentId: 1 },
    { unique: true, partialFilterExpression: { status: "in_progress" } }
);

const AssessmentAttempt = mongoose.model("AssessmentAttempt", assessmentAttemptSchema);

module.exports = {
    AssessmentAttempt,
    ATTEMPT_STATUSES,
    MONITORING_EVENT_TYPES,
    GRADE_LABELS
};
