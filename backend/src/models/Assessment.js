const mongoose = require("mongoose");
const {
    CATEGORY_KEYS,
    SUBJECT_KEYS,
    DIFFICULTY_LEVELS,
    getCategoryForSubject
} = require("../config/assessmentCatalog");

const ASSESSMENT_STATUSES = ["draft", "published", "inactive", "archived"];
const ASSESSMENT_SCOPES = ["global", "organization"];
const ASSESSMENT_VISIBILITIES = ["public", "org_assigned", "job_linked"];

const assessmentSchema = new mongoose.Schema(
    {
        scope: {
            type: String,
            enum: ASSESSMENT_SCOPES,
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
        createdByRole: {
            type: String,
            enum: ["super_admin", "admin"],
            default: "super_admin"
        },
        visibility: {
            type: String,
            enum: ASSESSMENT_VISIBILITIES,
            default() {
                return this.scope === "organization" ? "org_assigned" : "public";
            }
        },
        jobId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Job",
            default: null
        },
        title: {
            type: String,
            required: true,
            trim: true,
            minlength: 4,
            maxlength: 140
        },
        description: {
            type: String,
            trim: true,
            maxlength: 800,
            default: ""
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
            trim: true,
            maxlength: 120,
            default: ""
        },
        difficulty: {
            type: String,
            enum: DIFFICULTY_LEVELS,
            required: true,
            index: true
        },
        durationSeconds: {
            type: Number,
            required: true,
            min: 300, // 5 minutes min
            max: 7200 // 2 hours max
        },
        totalQuestions: {
            type: Number,
            required: true,
            min: 5,
            max: 50
        },
        totalMarks: {
            type: Number,
            min: 1,
            max: 500,
            default() {
                return this.totalQuestions || 10;
            }
        },
        passingPercentage: {
            type: Number,
            default: 70,
            min: 0,
            max: 100
        },
        questionIds: {
            type: [{ type: mongoose.Schema.Types.ObjectId, ref: "AssessmentQuestion" }],
            default: []
        },
        randomizeQuestions: {
            type: Boolean,
            default: true
        },
        randomizeOptions: {
            type: Boolean,
            default: true
        },
        status: {
            type: String,
            enum: ASSESSMENT_STATUSES,
            default: "draft",
            index: true
        },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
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

assessmentSchema.pre("validate", function deriveCategory() {
    if (this.subject && !this.category) {
        const derivedCategory = getCategoryForSubject(this.subject);
        if (derivedCategory) this.category = derivedCategory;
    }
});

assessmentSchema.index({ status: 1, category: 1, difficulty: 1 });
assessmentSchema.index({ subject: 1, status: 1 });
assessmentSchema.index({ scope: 1, organizationId: 1, status: 1 });

const Assessment = mongoose.model("Assessment", assessmentSchema);

module.exports = {
    Assessment,
    ASSESSMENT_STATUSES,
    ASSESSMENT_SCOPES,
    ASSESSMENT_VISIBILITIES
};
