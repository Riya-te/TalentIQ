const mongoose = require("mongoose");

const USAGE_SERVICES = ["gemini_api", "ml_service", "storage", "youtube_api"];

const usageEventSchema = new mongoose.Schema(
    {
        service: {
            type: String,
            enum: USAGE_SERVICES,
            required: true,
            index: true
        },
        operation: {
            type: String,
            required: true,
            trim: true,
            maxlength: 80
        },
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },
        organizationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Organization",
            default: null
        },
        units: {
            type: Number,
            default: 1,
            min: 0
        },
        unitType: {
            type: String,
            trim: true,
            maxlength: 40,
            default: "request"
        },
        estimatedCostPaise: {
            type: Number,
            default: null,
            min: 0
        },
        status: {
            type: String,
            enum: ["success", "error", "fallback"],
            default: "success"
        },
        periodMonth: {
            type: String,
            match: /^\d{4}-\d{2}$/,
            required: true,
            index: true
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

usageEventSchema.index({ service: 1, periodMonth: -1, createdAt: -1 });

const UsageEvent = mongoose.model("UsageEvent", usageEventSchema);

module.exports = {
    UsageEvent,
    USAGE_SERVICES
};
