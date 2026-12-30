const mongoose = require("mongoose");

const ASSIGNMENT_STATUSES = ["assigned", "in_progress", "completed", "expired", "revoked"];

const assessmentAssignmentSchema = new mongoose.Schema(
    {
        organizationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Organization",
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
        candidateId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true,
            index: true
        },
        applicationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Application",
            default: null
        },
        assignedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        assignedByRole: {
            type: String,
            enum: ["admin", "recruiter"],
            required: true
        },
        availableFrom: {
            type: Date,
            default: Date.now
        },
        deadlineAt: {
            type: Date,
            required: true,
            validate: {
                validator(value) {
                    return !this.availableFrom || new Date(value).getTime() > new Date(this.availableFrom).getTime();
                },
                message: "deadlineAt must be after availableFrom."
            }
        },
        status: {
            type: String,
            enum: ASSIGNMENT_STATUSES,
            default: "assigned",
            index: true
        },
        attemptId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AssessmentAttempt",
            default: null
        },
        completedAt: {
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

assessmentAssignmentSchema.index({ organizationId: 1, status: 1, deadlineAt: 1 });
assessmentAssignmentSchema.index({ candidateId: 1, status: 1, deadlineAt: 1 });
// Prevent duplicate active assignments for the same candidate & org assessment
assessmentAssignmentSchema.index(
    { organizationId: 1, assessmentId: 1, candidateId: 1 },
    { unique: true, partialFilterExpression: { status: { $in: ["assigned", "in_progress"] } } }
);

const AssessmentAssignment = mongoose.model("AssessmentAssignment", assessmentAssignmentSchema);

module.exports = {
    AssessmentAssignment,
    ASSIGNMENT_STATUSES
};
