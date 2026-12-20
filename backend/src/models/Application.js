const mongoose = require("mongoose");

const APPLICATION_STATUSES = [
    "submitted",
    "under_review",
    "shortlisted",
    "rejected",
    "interview",
    "hired",
    "withdrawn"
];

const ACTIVE_APPLICATION_STATUSES = [
    "submitted",
    "under_review",
    "shortlisted",
    "interview",
    "hired",
    "rejected"
];

const statusHistorySchema = new mongoose.Schema(
    {
        actor: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        actorRole: {
            type: String,
            enum: ["admin", "recruiter", "candidate"],
            required: true
        },
        previousStatus: {
            type: String,
            enum: [...APPLICATION_STATUSES, null],
            default: null
        },
        newStatus: {
            type: String,
            enum: APPLICATION_STATUSES,
            required: true
        },
        note: {
            type: String,
            trim: true,
            maxlength: 500,
            default: ""
        },
        changedAt: {
            type: Date,
            default: Date.now
        }
    },
    { _id: false }
);

const applicationSchema = new mongoose.Schema(
    {
        jobId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Job",
            required: true,
            immutable: true
        },
        candidateId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true
        },
        organizationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Organization",
            required: true,
            immutable: true
        },
        resumeId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Resume",
            default: null
        },
        coverLetter: {
            type: String,
            trim: true,
            maxlength: 4000,
            default: ""
        },
        status: {
            type: String,
            enum: APPLICATION_STATUSES,
            default: "submitted"
        },
        recruiterNotes: {
            type: String,
            trim: true,
            maxlength: 4000,
            default: "",
            select: false
        },
        statusHistory: {
            type: [statusHistorySchema],
            default: []
        },
        appliedAt: {
            type: Date,
            default: Date.now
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

// Prevent duplicate non-withdrawn applications by the same candidate to the same job
applicationSchema.index(
    { jobId: 1, candidateId: 1 },
    {
        unique: true,
        partialFilterExpression: {
            status: { $in: ACTIVE_APPLICATION_STATUSES }
        }
    }
);
applicationSchema.index({ organizationId: 1, jobId: 1, status: 1, appliedAt: -1 });
applicationSchema.index({ candidateId: 1, appliedAt: -1 });

const Application = mongoose.model("Application", applicationSchema);

module.exports = {
    Application,
    APPLICATION_STATUSES,
    ACTIVE_APPLICATION_STATUSES
};
