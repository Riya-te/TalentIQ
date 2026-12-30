const mongoose = require("mongoose");

const INTERVIEW_MODES = ["online", "onsite", "phone"];
const INTERVIEW_STATUSES = ["scheduled", "completed", "cancelled", "rescheduled"];
const INTERVIEW_RECOMMENDATIONS = ["strong_hire", "hire", "hold", "no_hire"];

const interviewFeedbackSchema = new mongoose.Schema(
    {
        rating: { type: Number, min: 1, max: 5, default: null },
        strengths: { type: String, trim: true, maxlength: 1000, default: "" },
        concerns: { type: String, trim: true, maxlength: 1000, default: "" },
        recommendation: { type: String, enum: [...INTERVIEW_RECOMMENDATIONS, null], default: null },
        notes: { type: String, trim: true, maxlength: 2000, default: "" },
        submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        submittedAt: { type: Date, default: null }
    },
    { _id: false }
);

const interviewSchema = new mongoose.Schema(
    {
        organizationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Organization",
            required: true,
            immutable: true,
            index: true
        },
        applicationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Application",
            required: true,
            immutable: true,
            index: true
        },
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
            immutable: true,
            index: true
        },
        scheduledBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        interviewerIds: {
            type: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
            default: []
        },
        roundName: {
            type: String,
            required: true,
            trim: true,
            minlength: 2,
            maxlength: 120
        },
        scheduledAt: {
            type: Date,
            required: true,
            index: true
        },
        durationMinutes: {
            type: Number,
            default: 45,
            min: 15,
            max: 240
        },
        mode: {
            type: String,
            enum: INTERVIEW_MODES,
            default: "online"
        },
        meetingLinkOrLocation: {
            type: String,
            trim: true,
            maxlength: 500,
            default: ""
        },
        status: {
            type: String,
            enum: INTERVIEW_STATUSES,
            default: "scheduled",
            index: true
        },
        // STRICT PRIVACY: Internal hiring feedback is NEVER exposed on candidate endpoints.
        feedback: {
            type: interviewFeedbackSchema,
            default: null,
            select: false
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

interviewSchema.index({ organizationId: 1, scheduledAt: -1 });
interviewSchema.index({ candidateId: 1, scheduledAt: -1 });

const Interview = mongoose.model("Interview", interviewSchema);

module.exports = {
    Interview,
    INTERVIEW_MODES,
    INTERVIEW_STATUSES,
    INTERVIEW_RECOMMENDATIONS
};
