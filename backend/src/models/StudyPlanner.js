const mongoose = require("mongoose");

const STUDY_TOPIC_STATUSES = ["not_started", "revising", "completed"];

const studyPlannerSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true
        },
        subject: {
            type: String,
            required: true,
            trim: true,
            minlength: 1,
            maxlength: 80
        },
        topic: {
            type: String,
            required: true,
            trim: true,
            minlength: 1,
            maxlength: 160
        },
        status: {
            type: String,
            enum: STUDY_TOPIC_STATUSES,
            required: true,
            default: "not_started"
        },
        revisionDate: {
            type: Date,
            default: null
        },
        lastRevisedAt: {
            type: Date,
            default: null
        },
        completedAt: {
            type: Date,
            default: null
        },
        notes: {
            type: String,
            trim: true,
            maxlength: 500,
            default: ""
        }
    },
    {
        timestamps: true,
        toJSON: {
            transform(_doc, ret) {
                delete ret.__v;
                return ret;
            }
        },
        toObject: {
            transform(_doc, ret) {
                delete ret.__v;
                return ret;
            }
        }
    }
);

studyPlannerSchema.index({ userId: 1, createdAt: -1 });
studyPlannerSchema.index({ userId: 1, status: 1 });
studyPlannerSchema.index({ userId: 1, subject: 1 });

const StudyPlanner = mongoose.model("StudyPlanner", studyPlannerSchema);

module.exports = {
    StudyPlanner,
    STUDY_TOPIC_STATUSES
};
