const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema(
    {
        actorId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },
        actorRole: {
            type: String,
            enum: ["super_admin", "admin", "recruiter", "candidate"],
            required: true
        },
        action: {
            type: String,
            required: true,
            trim: true,
            maxlength: 120,
            index: true
        },
        category: {
            type: String,
            enum: ["user", "organization", "payment", "refund", "expense", "subscription", "security", "system"],
            default: "system",
            index: true
        },
        targetType: {
            type: String,
            trim: true,
            maxlength: 80,
            default: ""
        },
        targetId: {
            type: String,
            trim: true,
            maxlength: 120,
            default: ""
        },
        organizationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Organization",
            default: null
        },
        requestId: {
            type: String,
            trim: true,
            maxlength: 120,
            default: ""
        },
        severity: {
            type: String,
            enum: ["info", "warning", "critical"],
            default: "info"
        },
        summary: {
            type: String,
            required: true,
            trim: true,
            maxlength: 400
        },
        metadata: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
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

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ category: 1, createdAt: -1 });

const AuditLog = mongoose.model("AuditLog", auditLogSchema);

module.exports = { AuditLog };
