const mongoose = require("mongoose");

const USAGE_SERVICES = ["gemini_api", "ml_service", "storage", "youtube_api", "database"];
const USAGE_STATUSES = ["success", "error", "fallback"];

const usageEventSchema = new mongoose.Schema(
    {
        service: {
            type: String,
            enum: USAGE_SERVICES,
            required: true,
            index: true
        },
        provider: {
            type: String,
            trim: true,
            maxlength: 60,
            default: ""
        },
        model: {
            type: String,
            trim: true,
            maxlength: 100,
            default: ""
        },
        feature: {
            type: String,
            trim: true,
            maxlength: 80,
            default: "general",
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
        // Only populated from actual provider usageMetadata; never fabricated.
        inputTokens: {
            type: Number,
            default: null,
            min: 0
        },
        outputTokens: {
            type: Number,
            default: null,
            min: 0
        },
        totalTokens: {
            type: Number,
            default: null,
            min: 0
        },
        durationMs: {
            type: Number,
            default: null,
            min: 0
        },
        bytes: {
            type: Number,
            default: null,
            min: 0
        },
        errorCode: {
            type: String,
            trim: true,
            maxlength: 80,
            default: ""
        },
        estimatedCostPaise: {
            type: Number,
            default: null,
            min: 0
        },
        status: {
            type: String,
            enum: USAGE_STATUSES,
            default: "success",
            index: true
        },
        idempotencyKey: {
            type: String,
            trim: true,
            maxlength: 160
        },
        eventDate: {
            type: String, // YYYY-MM-DD (UTC) for fast daily trend aggregation
            match: /^\d{4}-\d{2}-\d{2}$/,
            required: true,
            index: true
        },
        periodMonth: {
            type: String, // YYYY-MM (UTC)
            match: /^\d{4}-\d{2}$/,
            required: true,
            index: true
        },
        metadata: {
            type: mongoose.Schema.Types.Mixed,
            default: () => ({})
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
usageEventSchema.index({ service: 1, eventDate: -1 });
usageEventSchema.index({ feature: 1, status: 1, createdAt: -1 });
usageEventSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });

const UsageEvent = mongoose.model("UsageEvent", usageEventSchema);

module.exports = {
    UsageEvent,
    USAGE_SERVICES,
    USAGE_STATUSES
};
