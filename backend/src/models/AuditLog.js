const mongoose = require("mongoose");

const AUDIT_CATEGORIES = [
    "auth",
    "user",
    "organization",
    "payment",
    "refund",
    "expense",
    "subscription",
    "settings",
    "security",
    "system"
];
const AUDIT_SEVERITIES = ["info", "warning", "critical"];
const AUDIT_RESULTS = ["success", "failure"];

const auditLogSchema = new mongoose.Schema(
    {
        actorId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
            index: true
        },
        actorRole: {
            type: String,
            enum: ["super_admin", "admin", "recruiter", "candidate", "anonymous"],
            default: "anonymous"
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
            enum: AUDIT_CATEGORIES,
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
            enum: AUDIT_SEVERITIES,
            default: "info"
        },
        result: {
            type: String,
            enum: AUDIT_RESULTS,
            default: "success",
            index: true
        },
        reason: {
            type: String,
            trim: true,
            maxlength: 300,
            default: ""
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
auditLogSchema.index({ severity: 1, createdAt: -1 });
auditLogSchema.index({ result: 1, createdAt: -1 });

const AuditLog = mongoose.model("AuditLog", auditLogSchema);

module.exports = { AuditLog, AUDIT_CATEGORIES, AUDIT_SEVERITIES, AUDIT_RESULTS };
