const mongoose = require("mongoose");
const {
    CATEGORY_KEYS,
    SUBJECT_KEYS,
    DIFFICULTY_LEVELS,
    getCategoryForSubject,
    normalizeQuestionHash
} = require("../config/assessmentCatalog");

const QUESTION_SOURCES = ["ai_gemini", "manual"];
const QUESTION_STATUSES = ["pending_review", "approved", "rejected", "disabled"];
const QUESTION_SCOPES = ["global", "organization"];

function validateFourDistinctOptions(options) {
    if (!Array.isArray(options) || options.length !== 4) return false;
    const cleaned = options.map((opt) => String(opt || "").trim().toLowerCase());
    if (cleaned.some((opt) => opt.length === 0)) return false;
    return new Set(cleaned).size === 4;
}

const assessmentQuestionSchema = new mongoose.Schema(
    {
        scope: {
            type: String,
            enum: QUESTION_SCOPES,
            default: "global",
            index: true
        },
        organizationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Organization",
            default: null,
            index: true,
            required() {
                return this.scope === "organization";
            }
        },
        subject: {
            type: String,
            enum: SUBJECT_KEYS,
            required: true,
            lowercase: true,
            trim: true,
            index: true
        },
        category: {
            type: String,
            enum: CATEGORY_KEYS,
            required: true,
            index: true
        },
        topic: {
            type: String,
            required: true,
            trim: true,
            minlength: 2,
            maxlength: 120
        },
        difficulty: {
            type: String,
            enum: DIFFICULTY_LEVELS,
            required: true,
            index: true
        },
        questionText: {
            type: String,
            required: true,
            trim: true,
            minlength: 10,
            maxlength: 1200
        },
        questionHash: {
            type: String,
            required: true,
            trim: true
        },
        options: {
            type: [String],
            required: true,
            validate: {
                validator: validateFourDistinctOptions,
                message: "Each MCQ must have exactly 4 non-empty, distinct answer options."
            }
        },
        // Strictly hidden by default so answers can NEVER leak prior to submission.
        correctOptionIndex: {
            type: Number,
            required: true,
            min: 0,
            max: 3,
            select: false,
            validate: {
                validator: Number.isInteger,
                message: "correctOptionIndex must be an integer between 0 and 3."
            }
        },
        explanation: {
            type: String,
            required: true,
            trim: true,
            minlength: 5,
            maxlength: 1200,
            select: false
        },
        estimatedSeconds: {
            type: Number,
            default: 60,
            min: 15,
            max: 300
        },
        source: {
            type: String,
            enum: QUESTION_SOURCES,
            default: "manual"
        },
        status: {
            type: String,
            enum: QUESTION_STATUSES,
            default: "pending_review",
            index: true
        },
        generationModel: {
            type: String,
            trim: true,
            maxlength: 100,
            default: ""
        },
        usageCount: {
            type: Number,
            default: 0,
            min: 0
        },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },
        reviewedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },
        reviewedAt: {
            type: Date,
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

assessmentQuestionSchema.pre("validate", function deriveDefaults() {
    if (this.subject && !this.category) {
        const derivedCategory = getCategoryForSubject(this.subject);
        if (derivedCategory) this.category = derivedCategory;
    }
    if (this.questionText && !this.questionHash) {
        this.questionHash = normalizeQuestionHash(this.questionText);
    }
});

assessmentQuestionSchema.index({ subject: 1, difficulty: 1, status: 1 });
assessmentQuestionSchema.index({ category: 1, status: 1 });
assessmentQuestionSchema.index({ scope: 1, organizationId: 1, status: 1 });
// Scoped unique hash allows Org A custom questions without colliding with Org B or Global Bank
assessmentQuestionSchema.index(
    { scope: 1, organizationId: 1, subject: 1, questionHash: 1 },
    { unique: true }
);

const AssessmentQuestion = mongoose.model("AssessmentQuestion", assessmentQuestionSchema);

module.exports = {
    AssessmentQuestion,
    QUESTION_SOURCES,
    QUESTION_STATUSES,
    QUESTION_SCOPES
};
